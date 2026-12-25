import type { StatusResponse } from "@near-intents-agent-api/sdk";
import { describe, expect, it } from "vitest";
import { paymentState } from "./payment.ts";

const tx = `0x${"ab".repeat(32)}`;
// $0.10 sent. What arrived is from a real quote for that amount: the fee comes out of it.
const SENT = "100000000000000000";
const ARRIVED = "89995447927095715";
// NEAR's answer with everything in it that a phone must not see.
const from = (status: string, details = {}, rest = {}) =>
  ({
    type: "withdraw",
    status,
    dispatch_committed_at: "2027-01-05T12:00:00Z",
    details: { request: { amount: SENT }, available_amount: "41200000000000000000", failure_reason: "balance 41.2", quote: { amount_in: "1" }, ...details },
    ...rest,
  }) as unknown as StatusResponse;

describe("where a payment has got to", () => {
  it.each(["QUEUED", "PROCESSING", "UNCERTAIN", "PENDING_APPROVAL"])("%s is only sent, never arrived", (status) => {
    expect(paymentState(from(status, { destination_tx_hash: tx, amount_out: ARRIVED }))).toEqual({ state: "sent" });
  });

  it("is unclear once NEAR has stopped following it, never safe and never arrived", () => {
    expect(paymentState(from("NEEDS_REVIEW", { destination_tx_hash: tx, amount_out: ARRIVED }))).toEqual({ state: "unclear" });
  });

  it("arrives with its transaction on BNB Chain and what really got there", () => {
    expect(paymentState(from("SUCCESS", { destination_tx_hash: tx, amount_out: ARRIVED }))).toEqual({ state: "arrived", tx, got: ARRIVED });
    expect(paymentState(from("SUCCESS", { destination_tx_hash: "javascript:alert(1)", amount_out: ARRIVED }))).toMatchObject({ tx: null });
  });

  it("doesn't guess what got there when NEAR hasn't said", () => {
    expect(paymentState(from("SUCCESS", { amount_out: null }))).toMatchObject({ got: null });
    expect(paymentState(from("SUCCESS"))).toMatchObject({ got: null });
  });

  it.each(["0", "100000000000000001", "41200000000000000000", "a lot"])("won't pass on %s as what got there: more than was sent could be the balance", (amount_out) => {
    expect(paymentState(from("SUCCESS", { amount_out }))).toMatchObject({ got: null });
  });

  it("says where the money is after a failure, and only that nothing moved when NEAR has proved it", () => {
    expect(paymentState(from("REFUNDED"))).toEqual({ state: "failed", money: "back" });
    expect(paymentState(from("FAILED", { never_executed: true }))).toEqual({ state: "failed", money: "unmoved" });
    expect(paymentState(from("FAILED", { never_submitted: true }))).toEqual({ state: "failed", money: "unmoved" });
    expect(paymentState(from("FAILED", {}, { dispatch_committed_at: null }))).toEqual({ state: "failed", money: "unmoved" });
    expect(paymentState(from("FAILED"))).toEqual({ state: "failed", money: "unproven" });
  });

  it.each(["PROCESSING", "SUCCESS", "FAILED", "REFUNDED"])("never lets NEAR's details through: %s", (status) => {
    expect(JSON.stringify(paymentState(from(status)))).not.toMatch(/41|amount|balance|quote/);
  });
});
