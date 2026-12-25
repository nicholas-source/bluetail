import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AgentApiError, verifyPasskeyChallenge, type GenerateIntentResponse, type GrantView, type Intent, type Policy, type PolicyView } from "@near-intents-agent-api/sdk";
import type { HomeAnswer, WhatToSign } from "./home-key.ts";
import { read, signedByHome, write } from "./home-proof.ts";
import { limitPolicy, onePaymentPolicy, onlyPayment } from "./limit.ts";
import { near } from "./near.ts";
import type { PublicJwk } from "./phone-key.ts";
import { recent, spentToday } from "./today.ts";
import { USDT } from "./usdt.ts";

// Changing things from home once the wallet exists. NEAR writes down the change, the home key signs
// it, NEAR puts it in force. Cancelling is the exception: our server can do that alone, at once,
// because it only ever takes a permission away.
// https://docs.near-intents.org/integration/agent-api/policies-and-limits

type WebauthnIntent = Extract<Intent, { standard: "webauthn" }>;
type Ticket = {
  walletId: string;
  publicKey: string;
  intentId: string;
  intent: WebauthnIntent;
  /** New rules have a number. A new permission doesn't. */
  revision?: number;
  /** Permissions that end as this one starts. */
  replaces?: string[];
};

/** What the owner reads and signs. `ticket` is ours, and comes back with the signature. */
export type Change = { ticket: string; toSign: WhatToSign; summary: string; signBefore: string };

export type Changed =
  | { result: "ready"; grant?: { walletId: string; grantId: string } }
  /** NEAR has the signature. Send the same one again to ask. */
  | { result: "working" }
  /** It can't be signed any more: too late, or something else changed first. Nothing changed. */
  | { result: "late" }
  /** NEAR takes one change of rules every few minutes. */
  | { result: "wait"; until: string | null }
  | { result: "wrong_key" }
  | { result: "failed" };

const COMPUTER = "Computer at home";
const PHONE = "Phone";
/** Long enough for one payment, and gone soon if this computer is left alone. */
const COMPUTER_HOURS = 1;
const PHONE_DAYS = 364;

export const inForce = ({ status, provider_policy_synced }: Pick<PolicyView, "status" | "provider_policy_synced">): boolean => status === "APPLIED" && provider_policy_synced;

const live = ({ revoked_at, expires_at }: GrantView) => !revoked_at && Date.parse(expires_at) > Date.now();
export const phonesIn = (grants: GrantView[]): GrantView[] => grants.filter((grant) => live(grant) && grant.label !== COMPUTER);
const computersIn = (grants: GrantView[]) => grants.filter((grant) => live(grant) && grant.label === COMPUTER);

/** JSON with its keys in order, which is what NEAR hashes. */
const sorted = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(sorted).join(",")}]`
    : value && typeof value === "object"
      ? `{${Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => `${JSON.stringify(key)}:${sorted(inner)}`).join(",")}}`
      : JSON.stringify(value);

/** What the home key's signature commits to when rules change. The kit only checks this for a new wallet; worked out against real answers, 2026-12-25. */
export const rulesHash = (rules: { tenantId: string; agentId: string; revision: number; policy: Policy }): string =>
  createHash("sha256").update(sorted({ domain: "near-intents-agent-api.policy.v1", ...rules })).digest("hex");

/** The hash inside the request that the key signs, or null if there isn't exactly one. */
function signedHash({ preview }: GenerateIntentResponse): string | null {
  const request = "wallet_request" in preview ? preview.wallet_request : undefined;
  const calls = request?.request.external.flatMap(({ actions }) => actions) ?? [];
  const [call] = calls;
  if (calls.length !== 1 || call?.action !== "function_call" || call.payload.function_name !== "store_wallet_policy" || !call.payload.args) return null;
  return JSON.parse(Buffer.from(call.payload.args, "base64").toString()).agent_policy_hash ?? null;
}

async function ownerKey(walletId: string): Promise<string> {
  const { owner } = await near().getAgent(walletId);
  if (owner?.type !== "passkey") throw new Error("This wallet isn't opened by a home key.");
  return owner.public_key;
}

function toSign(generated: GenerateIntentResponse, ticket: Omit<Ticket, "intentId" | "intent">): Change {
  const { intent, preview, expires_at, correlation_id } = generated;
  if (intent.standard !== "webauthn" || !verifyPasskeyChallenge(generated)) throw new Error("NEAR's request doesn't match its own preview.");
  const seconds = Math.floor((Date.parse(expires_at) - Date.now()) / 1000);
  return {
    ticket: write("change", { ...ticket, intentId: correlation_id, intent } satisfies Ticket, seconds),
    toSign: { challenge: intent.payload.challenge, allowCredentials: intent.payload.allowCredentials.map(({ id }) => ({ id })) },
    summary: preview.summary,
    signBefore: expires_at,
  };
}

/** Has NEAR write down new rules, and checks that they're these before anyone signs. */
async function writeRules(walletId: string, now: PolicyView, policy: Policy): Promise<Change> {
  if (now.revision === null) throw new Error("This wallet has no rules yet.");
  const [publicKey, grants] = await Promise.all([ownerKey(walletId), near().listGrants(walletId)]);
  const tenantId = grants[0]?.owner_message.tenant_id;
  if (!tenantId) throw new Error("NEAR didn't say who we are.");
  const generated = await near().generateIntent({ type: "policy_update", agent_id: walletId, policy, expected_revision: now.revision });
  const { preview } = generated;
  const revision = now.revision + 1;
  if (!isDeepStrictEqual(preview.policy, policy) || preview.revision !== revision) throw new Error("NEAR wrote down other rules.");
  if (signedHash(generated) !== rulesHash({ tenantId, agentId: walletId, revision, policy })) throw new Error("The signature would stand for other rules.");
  return toSign(generated, { walletId, publicKey, revision });
}

/** The phone's everyday rules: those in force, or the last ones before a payment from home. NEAR keeps every version. */
export async function everydayRules(walletId: string, now: PolicyView): Promise<Policy | null> {
  if (now.policy && now.status !== "FAILED" && !onlyPayment(now.policy)) return now.policy;
  let cursor: number | undefined;
  do {
    const page = await near().getPolicyHistory(walletId, { limit: 50, cursor });
    const found = page.data.find(({ policy, status }) => policy && status !== "FAILED" && !onlyPayment(policy));
    if (found?.policy) return found.policy;
    cursor = page.next_cursor ?? undefined;
  } while (cursor !== undefined);
  return null;
}

/** That's the limit already, so there's nothing to sign. */
export class Same extends Error {}

/** A new limit, or, with none given, the everyday one again after a payment from home. */
export async function changeLimit(walletId: string, daily: bigint | null): Promise<Change> {
  const now = await near().getPolicy(walletId);
  const policy = daily === null ? await everydayRules(walletId, now) : limitPolicy({ daily, each: daily });
  if (!policy) throw new Error("There's no limit to put back.");
  if (inForce(now) && isDeepStrictEqual(policy, now.policy)) throw new Same();
  return writeRules(walletId, now, policy);
}

/** Lets one payment leave from home: this amount, to this address, and nothing else until the limit is put back. */
export async function openForPayment(walletId: string, { amount, to }: { amount: bigint; to: string }): Promise<Change> {
  const [now, history] = await Promise.all([near().getPolicy(walletId), recent(walletId)]);
  const everyday = BigInt((await everydayRules(walletId, now))?.limits.daily?.[USDT] ?? 0);
  // NEAR counts what the phone sends too, and it may send more before this is signed.
  const spent = spentToday(history, Date.now());
  let daily = (spent > everyday ? spent : everyday) + amount;
  // Rules that differ only in the address take another path at NEAR, one we haven't tried.
  if (String(daily) === now.policy?.limits.daily?.[USDT]) daily += 1n;
  return writeRules(walletId, now, onePaymentPolicy({ amount, to, daily }));
}

/** Lets a new phone in, in place of the last one, or this computer, for an hour. */
export async function letIn(walletId: string, who: "phone" | "computer", jwk: PublicJwk): Promise<Change & { until: string }> {
  const [publicKey, grants] = await Promise.all([ownerKey(walletId), near().listGrants(walletId)]);
  const until = new Date(Date.now() + (who === "phone" ? PHONE_DAYS * 24 : COMPUTER_HOURS) * 3_600_000).toISOString();
  const label = who === "phone" ? PHONE : COMPUTER;
  const generated = await near().generateIntent({ type: "grant_issue", agent_id: walletId, label, credential: { type: "public_key", jwk }, expires_at: until });
  const message = "offchain_message" in generated.preview ? generated.preview.offchain_message : undefined;
  const said = JSON.parse(message?.payload ?? "{}");
  const right = said.agent_id === walletId && said.label === label && said.expires_at_ms === Date.parse(until) && isDeepStrictEqual(said.credential, { type: "public_key", jwk });
  if (!right) throw new Error("NEAR wrote down another permission.");
  const replaces = (who === "phone" ? phonesIn(grants) : computersIn(grants)).map(({ grant_id }) => grant_id);
  return { ...toSign(generated, { walletId, publicKey, replaces }), until };
}

/** Hands NEAR the signature. Safe to repeat: NEAR makes the change once however often it's sent. */
export async function makeChange(walletId: string, written: string, answer: HomeAnswer): Promise<Changed> {
  const ticket = read<Ticket>("change", written);
  if (!ticket || ticket.walletId !== walletId) return { result: "late" };
  const { publicKey, intentId, intent, revision, replaces = [] } = ticket;
  if (!signedByHome(answer, { publicKey, challenge: intent.payload.challenge })) return { result: "wrong_key" };
  const type = revision === undefined ? "grant_issue" : "policy_update";
  try {
    // The old phone goes first. If the rest fails, no phone can send, which is the safe way round.
    await Promise.all(replaces.map((grantId) => near().revokeGrant(walletId, grantId)));
    await near().submitIntent({ type, correlation_id: intentId, signed_data: { ...intent, credential: answer } });
  } catch (error) {
    if (!(error instanceof AgentApiError)) return { result: "working" };
    console.warn("Change not made:", error.code);
    if (error.code === "policy_change_throttled") return { result: "wait", until: error.availableAt ?? null };
    if (["intent_expired", "owner_nonce_invalid", "owner_command_stale", "policy_delegate_expired", "wallet_request_expired", "policy_revision_conflict", "policy_reconciliation_required"].includes(error.code)) return { result: "late" };
    return { result: error.retryable ? "working" : "failed" };
  }
  try {
    const status = await near().getStatus(intentId, { waitMs: 15_000, signal: AbortSignal.timeout(20_000) });
    if (status.type !== type || status.status === "FAILED") return { result: "failed" };
    if (status.status !== "SUCCESS") return { result: "working" };
    if (status.type === "grant_issue") return status.details.grant ? { result: "ready", grant: { walletId, grantId: status.details.grant.grant_id } } : { result: "working" };
    // Signed isn't enough: it's done once NEAR says these rules are the ones in force.
    const policy = await near().getPolicy(walletId);
    return inForce(policy) && (policy.revision ?? 0) >= revision! ? { result: "ready" } : { result: "working" };
  } catch {
    return { result: "working" };
  }
}

/** Ends a permission at once. A payment NEAR has already let go can't be called back. */
async function end(walletId: string, which: (grants: GrantView[]) => GrantView[]): Promise<void> {
  await Promise.all(which(await near().listGrants(walletId)).map(({ grant_id }) => near().revokeGrant(walletId, grant_id)));
}

export const cancelPhone = (walletId: string) => end(walletId, phonesIn);
export const forgetComputer = (walletId: string) => end(walletId, computersIn);
