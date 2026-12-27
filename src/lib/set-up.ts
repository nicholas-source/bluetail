import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AgentApiError, verifyAgentCreateIntent, verifyPasskeyChallenge, type Intent } from "@near-intents-agent-api/sdk";
import { LARGEST_LIMIT, SMALLEST_LIMIT } from "./amounts.ts";
import type { HomeAnswer, HomeKey, WhatToSign } from "./home-key.ts";
import { read, signedByHome, write } from "./home-proof.ts";
import { limitPolicy } from "./limit.ts";
import { near } from "./near.ts";
import type { PublicJwk } from "./phone-key.ts";
import site from "./site.json" with { type: "json" };
import { terms, type Terms } from "./terms.ts";
import { parseUsdt, showUsdt } from "./usdt.ts";

// Making a wallet: NEAR writes down the rules, the home key signs them, NEAR puts them in force.
// One signature makes the wallet and lets the phone send. We hold neither key and keep nothing.

/** Whoever has a wallet can always get back to it. Closing set-up must never lock anyone's money in (D-035). */
export const homeOpen = (): boolean => Boolean(process.env.NEAR_INTENTS_AGENT_API_KEY);

/** Closed until it's switched on, and until there are terms to show: an open door here lets anyone put real money in. */
export const setUpOpen = (): boolean => process.env.OWN_WALLETS === "open" && homeOpen() && terms() !== null;

/** NEAR allows 365 days at most. */
const PHONE_DAYS = 364;
export const isDailyLimit = (daily: bigint): boolean => daily >= parseUsdt(SMALLEST_LIMIT)! && daily <= parseUsdt(LARGEST_LIMIT)!;

/** NEAR makes a number of wallets a day for us. After that, nobody can make one until tomorrow. */
export const isFull = (error: unknown): boolean => error instanceof AgentApiError && error.code === "agent_creation_quota_exceeded";

type WebauthnIntent = Extract<Intent, { standard: "webauthn" }>;
type Ticket = { walletId: string; grantId: string; intentId: string; publicKey: string; intent: WebauthnIntent };

/** What the owner sees and signs. `ticket` is ours: it comes back with the signature, so we needn't remember. */
export type Rules = { ticket: string; toSign: WhatToSign; summary: string; daily: string; phoneUntil: string; signBefore: string; terms: Terms };

/** How home finds its wallet again with only the key. A fingerprint, because a key's own name can be too long. */
export const nameFor = (credentialId: string): string => `home-${createHash("sha256").update(credentialId).digest("hex")}`;

export async function writeRules({ home, daily, phone }: { home: HomeKey; daily: bigint; phone: PublicJwk }): Promise<Rules> {
  const agreed = terms();
  if (!agreed) throw new Error("There are no terms to show, so nobody can be asked to sign.");
  const phoneUntil = new Date(Date.now() + PHONE_DAYS * 86_400_000).toISOString();
  const grant = { label: "Phone", credential: { type: "public_key" as const, jwk: phone }, expires_at: phoneUntil };
  const policy = limitPolicy({ daily, each: daily });
  const generated = await near().generateIntent({
    type: "agent_create",
    // Signing makes the wallet, so a wallet with this name is the proof that its owner accepted these terms.
    name: `${site.name}, terms of ${agreed.asOf} accepted`,
    external_user_id: nameFor(home.credentialId),
    owner: { type: "passkey", credential_id: home.credentialId, public_key: home.publicKey, rp_id: new URL(site.origin).hostname, origin: site.origin },
    policy,
    grant,
  });
  // The key signs a hash nobody can read. These two check it stands for the rules we're about to show.
  const { grant: written } = verifyAgentCreateIntent(generated, { grant });
  if (!written || generated.intent.standard !== "webauthn" || !verifyPasskeyChallenge(generated)) throw new Error("NEAR's request doesn't match its own preview.");
  // NEAR lists the same rules in another order, so they're compared by what they say.
  if (!isDeepStrictEqual(generated.preview.policy, policy)) throw new Error("NEAR wrote down other rules.");

  const seconds = Math.floor((Date.parse(generated.expires_at) - Date.now()) / 1000);
  const { intent } = generated;
  const ticket: Ticket = { walletId: generated.agent_id, grantId: written.grant_id, intentId: generated.correlation_id, publicKey: home.publicKey, intent };
  return {
    ticket: write("ticket", ticket, seconds),
    toSign: { challenge: intent.payload.challenge, allowCredentials: intent.payload.allowCredentials.map(({ id }) => ({ id })) },
    summary: generated.preview.summary,
    daily: showUsdt(daily),
    phoneUntil,
    signBefore: generated.expires_at,
    terms: agreed,
  };
}

export type Made =
  | { result: "ready"; walletId: string; grantId: string }
  /** NEAR has the signature and is working on it. Send the same one again to ask. */
  | { result: "working" }
  /** The time to sign ran out. Nothing was made. */
  | { result: "late" }
  /** The signature isn't from this home key, or the key can copy itself. */
  | { result: "wrong_key" }
  /** No more wallets today. Nothing was made. */
  | { result: "full" }
  | { result: "failed" };

/** Hands NEAR the signature. Safe to repeat: NEAR makes one wallet however often it's sent. */
export async function makeWallet(written: string, answer: HomeAnswer): Promise<Made> {
  const ticket = read<Ticket>("ticket", written);
  if (!ticket) return { result: "late" };
  const { walletId, grantId, intentId, publicKey, intent } = ticket;
  if (!signedByHome(answer, { publicKey, challenge: intent.payload.challenge })) return { result: "wrong_key" };
  try {
    await near().submitIntent({ type: "agent_create", correlation_id: intentId, signed_data: { ...intent, credential: answer } });
  } catch (error) {
    if (!(error instanceof AgentApiError)) return { result: "working" };
    console.warn("Wallet not made:", error.code);
    if (isFull(error)) return { result: "full" };
    if (["intent_expired", "owner_nonce_invalid", "policy_delegate_expired"].includes(error.code)) return { result: "late" };
    return { result: error.retryable ? "working" : "failed" };
  }
  try {
    const status = await near().getStatus(intentId, { waitMs: 15_000, signal: AbortSignal.timeout(20_000) });
    if (status.type !== "agent_create" || status.status === "FAILED") return { result: "failed" };
    if (status.status !== "SUCCESS") return { result: "working" };
    if (status.details.grant_install !== "installed") return { result: "failed" };
    // Made isn't enough: until the limit is in force, the wallet isn't ready for money.
    const policy = await near().getPolicy(walletId);
    return policy.status === "APPLIED" && policy.provider_policy_synced ? { result: "ready", walletId, grantId } : { result: "working" };
  } catch {
    return { result: "working" };
  }
}
