import { AgentApiError, DEFAULT_BASE_URL, createAgentApi, type StatusResponse } from "@near-intents-agent-api/sdk";
import { addressProblem } from "./address.ts";
import { answerForPhone, type PhoneAnswer } from "./refusal.ts";
import { BNB_CHAIN, USDT } from "./usdt.ts";

// Our side of NEAR's Agent API. Server only: it holds the partner key, which identifies us and
// can't spend anything by itself. Only a phone key can sign a payment, and only a home key can
// change the rules.

/** Without a slash at the end: the phone signs this address, so it has to match NEAR's exactly. */
const baseUrl = () => (process.env.NEAR_INTENTS_AGENT_API_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");

function partnerKey(): string {
  const key = process.env.NEAR_INTENTS_AGENT_API_KEY;
  if (!key) throw new Error("NEAR_INTENTS_AGENT_API_KEY is missing. See .env.example.");
  return key;
}

export const near = () => createAgentApi({ apiKey: partnerKey(), baseUrl: baseUrl() });

/** Where a payment goes. The phone signs this address into every request. */
export const paymentUrl = (walletId: string) => `${baseUrl()}/v1/agents/${walletId}/withdraw`;

export type SignedPayment = { walletId: string; body: string; idempotencyKey: string; proof: string };

const FIELDS: Record<string, (value: unknown) => boolean> = {
  asset: (value) => value === USDT,
  amount: (value) => typeof value === "string" && /^[1-9]\d{0,38}$/.test(value),
  chain: (value) => value === BNB_CHAIN,
  recipient: (value) => typeof value === "string" && addressProblem(value) === null,
  async: (value) => value === true,
};

/**
 * A plain payment of USDT on BNB Chain and nothing else. The demo phone's key is public, and a signed
 * preview moves no money but uses up the wallet's daily operations. How much is NEAR's to refuse, not ours.
 */
export function isPayment(body: string): boolean {
  let read: unknown;
  try {
    read = JSON.parse(body);
  } catch {
    return false;
  }
  if (typeof read !== "object" || read === null || Array.isArray(read)) return false;
  const fields = Object.entries(read);
  return fields.length === Object.keys(FIELDS).length && fields.every(([name, value]) => Object.hasOwn(FIELDS, name) && FIELDS[name]!(value));
}

/**
 * Passes on a payment the phone signed, byte for byte. The signature covers the exact body, so we
 * can drop a payment but can't change one. NEAR may take over a minute to answer.
 */
export async function passOn({ walletId, body, idempotencyKey, proof }: SignedPayment): Promise<StatusResponse> {
  const response = await fetch(paymentUrl(walletId), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
      "X-API-Key": partnerKey(),
      "X-Grant-Proof": proof,
    },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(150_000),
  });
  const answer = await response.json().catch(() => undefined);
  if (!response.ok || !answer) {
    throw new AgentApiError(response.status, answer, idempotencyKey, response.headers.get("retry-after"));
  }
  return answer;
}

/** The one plain answer. NEAR gives a cancelled phone the same code as a bad signature, so we ask which it was. */
export async function whyNot(error: unknown, walletId: string, grantId: string): Promise<PhoneAnswer> {
  if (error instanceof AgentApiError && error.code === "grant_proof_invalid") {
    const grants = await near().listGrants(walletId).catch(() => []);
    const mine = grants.find(({ grant_id }) => grant_id === grantId);
    if (mine && (mine.revoked_at || Date.parse(mine.expires_at) <= Date.now())) return { result: "cancelled" };
  }
  return answerForPhone(error);
}
