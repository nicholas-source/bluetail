import { AgentApiError, DEFAULT_BASE_URL, createAgentApi, type StatusResponse } from "@near-intents-agent-api/sdk";

// Our side of NEAR's Agent API. Server only: it holds the partner key, which identifies us and
// can't spend anything by itself. Only a phone key can sign a payment, and only a home key can
// change the rules.

const baseUrl = () => process.env.NEAR_INTENTS_AGENT_API_URL || DEFAULT_BASE_URL;

function partnerKey(): string {
  const key = process.env.NEAR_INTENTS_AGENT_API_KEY;
  if (!key) throw new Error("NEAR_INTENTS_AGENT_API_KEY is missing. See .env.example.");
  return key;
}

export const near = () => createAgentApi({ apiKey: partnerKey(), baseUrl: baseUrl() });

/** Where a payment goes. The phone signs this address into every request. */
export const paymentUrl = (walletId: string) => `${baseUrl()}/v1/agents/${walletId}/withdraw`;

export type SignedPayment = { walletId: string; body: string; idempotencyKey: string; proof: string };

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
