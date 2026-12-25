import { AgentApiError } from "@near-intents-agent-api/sdk";

// What a phone is told when a payment doesn't go through.
//
// NEAR's own refusals say why, and some carry the balance ("insufficient_balance" does). A thief
// holding the phone would read them. So "over the limit" and "not enough money" are the same
// answer here, and no amount or wording from NEAR is ever passed on.
//
// Meanings are from NEAR's error reference: https://docs.near-intents.org/integration/agent-api/status-and-errors
//
// An answer is about the request just made. If an earlier attempt at the same payment came back
// "unknown", a "not_sent" for the repeat doesn't settle it: only the payment's status does.

export type PhoneAnswer =
  /** Nothing was sent. The phone asked for more than it may send. */
  | { result: "refused" }
  /** Nothing was sent. Something got in the way, such as another payment going through. */
  | { result: "not_sent" }
  /** Nothing was sent. This phone was cancelled, or the wallet is locked. */
  | { result: "cancelled" }
  /** Nothing was sent. The address isn't one that can receive. */
  | { result: "bad_address" }
  /** Nothing was sent. The amount is below what the network can carry. */
  | { result: "too_small" }
  /** It may have been sent. Keep checking, and never pay again until it's settled. */
  | { result: "unknown" };

const BY_CODE: Record<string, PhoneAnswer["result"]> = {
  policy_limit_exceeded: "refused",
  policy_transaction_limit_exceeded: "refused",
  policy_action_limit_exceeded: "refused",
  policy_action_denied: "refused",
  policy_asset_denied: "refused",
  policy_destination_denied: "refused",
  policy_usage_unavailable: "refused",
  policy_denied: "refused",
  insufficient_balance: "refused",
  wallet_busy: "not_sent",
  authorization_stale: "not_sent",
  policy_not_ready: "not_sent",
  provider_limit_reached: "not_sent",
  provider_rate_limited: "not_sent",
  provider_refused: "not_sent",
  rate_limited: "not_sent",
  route_unavailable: "not_sent",
  grant_proof_invalid: "not_sent",
  key_verification_unavailable: "not_sent",
  agent_grant_required: "cancelled",
  wallet_frozen: "cancelled",
  agent_archived: "cancelled",
  agent_deleted: "cancelled",
  invalid_address: "bad_address",
  amount_too_low: "too_small",
};

/** Anything NEAR doesn't document as "nothing was sent" is "unknown": never call money safe when it may have gone. */
export function answerForPhone(error: unknown): PhoneAnswer {
  if (!(error instanceof AgentApiError)) return { result: "unknown" };
  return { result: BY_CODE[error.code] ?? "unknown" };
}
