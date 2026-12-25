import { AgentApiError } from "@near-intents-agent-api/sdk";
import { describe, expect, it } from "vitest";
import { answerForPhone } from "./refusal";

const SECRET = "41203700000000000000"; // a balance that must never reach the phone

const nearError = (status: number, code: string, meta: Record<string, unknown> = {}) =>
  new AgentApiError(status, {
    errors: [{ status: String(status), code, title: code, detail: `Balance is ${SECRET}`, meta }],
  } as unknown as ConstructorParameters<typeof AgentApiError>[1]);

describe("what the phone is told when a payment doesn't go through", () => {
  it("gives the same answer for over the limit and for not enough money", () => {
    const overDaily = answerForPhone(nearError(403, "policy_limit_exceeded"));
    const overOnce = answerForPhone(nearError(403, "policy_transaction_limit_exceeded"));
    const short = answerForPhone(nearError(400, "insufficient_balance", { available_amount: SECRET }));
    expect(overDaily).toEqual({ result: "refused" });
    expect(overOnce).toEqual(overDaily);
    expect(short).toEqual(overDaily);
  });

  it("never repeats an amount or NEAR's own words", () => {
    for (const code of ["insufficient_balance", "policy_denied", "amount_too_low", "something_new", "provider_refused"]) {
      expect(JSON.stringify(answerForPhone(nearError(409, code, { available_amount: SECRET, min_amount: SECRET })))).not.toContain(SECRET);
    }
  });

  it("says nothing was sent only when NEAR's docs say so", () => {
    for (const [status, code] of [
      [409, "wallet_busy"],
      [409, "authorization_stale"],
      [409, "policy_not_ready"],
      [429, "provider_limit_reached"],
      [429, "rate_limited"],
      [409, "route_unavailable"],
      [401, "grant_proof_invalid"],
      [409, "request_failed"],
      [409, "policy_not_found"],
      [401, "invalid_api_key"],
      [400, "validation_failed"],
      [503, "provider_unavailable"],
    ] as const) {
      expect(answerForPhone(nearError(status, code))).toEqual({ result: "not_sent" });
    }
  });

  it("says when this phone has been cancelled or the wallet locked", () => {
    expect(answerForPhone(nearError(403, "agent_grant_required"))).toEqual({ result: "cancelled" });
    expect(answerForPhone(nearError(409, "wallet_frozen"))).toEqual({ result: "cancelled" });
  });

  it("says when the address is wrong, because the person can fix that", () => {
    expect(answerForPhone(nearError(400, "invalid_address"))).toEqual({ result: "bad_address" });
  });

  it("never calls a payment refused when it might have been sent", () => {
    for (const [status, code] of [[503, "transaction_unconfirmed"], [502, "provider_response_invalid"], [500, "internal_error"]] as const) {
      expect(answerForPhone(nearError(status, code))).toEqual({ result: "unknown" });
    }
    expect(answerForPhone(new Error("socket hang up"))).toEqual({ result: "unknown" });
    expect(answerForPhone(nearError(503, "provider_unavailable", { retryable: true }))).toEqual({ result: "unknown" });
  });
});
