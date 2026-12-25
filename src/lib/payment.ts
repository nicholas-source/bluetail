import type { StatusResponse } from "@near-intents-agent-api/sdk";

/** Where the money is after a failure: put back, never moved, or not proved either way. */
export type FailedMoney = "back" | "unmoved" | "unproven";

/** Sent, arrived and failed are different things. Nothing is "arrived" until NEAR says the payment settled. */
export type PaymentState =
  | { state: "sent" }
  /** `got` is what reached the other end, in the smallest unit. It's less than was sent: the fee comes out of it. */
  | { state: "arrived"; tx: string | null; got: string | null }
  | { state: "failed"; money: FailedMoney }
  /** NEAR stopped following it, and says to stop asking. It may have gone. */
  | { state: "unclear" };

type Payout = Extract<StatusResponse, { type: "withdraw" }>;

/**
 * NEAR calls a partial failure FAILED too. A payment only counts as never having run when it was never
 * handed over, or when one of these flags says so.
 * https://docs.near-intents.org/integration/agent-api/status-and-errors
 */
export const neverRan = ({ status, dispatch_committed_at, details }: Payout): boolean =>
  status === "FAILED" && (dispatch_committed_at === null || details.never_executed === true || details.never_submitted === true);

/** Picks out what a phone may know. NEAR's details are never passed on: they can carry a balance. */
export function paymentState(status: StatusResponse): PaymentState {
  if (status.type !== "withdraw") return { state: "sent" };
  if (status.status === "SUCCESS") {
    const tx = status.details.destination_tx_hash;
    return { state: "arrived", tx: tx && /^0x[0-9a-f]{64}$/i.test(tx) ? tx : null, got: reached(status) };
  }
  if (status.status === "REFUNDED") return { state: "failed", money: "back" };
  if (status.status === "FAILED") return { state: "failed", money: neverRan(status) ? "unmoved" : "unproven" };
  return { state: status.status === "NEEDS_REVIEW" ? "unclear" : "sent" };
}

/** Never more than was sent: anything bigger isn't what arrived, and could be what's left at home. */
function reached({ details }: Payout): string | null {
  const [out, sent] = [details.amount_out, details.request?.amount];
  if (!out || !sent || !/^\d{1,78}$/.test(out)) return null;
  return BigInt(out) > 0n && BigInt(out) <= BigInt(sent) ? out : null;
}
