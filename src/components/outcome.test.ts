import { describe, expect, it } from "vitest";
import type { TakeState } from "@/lib/take";
import { outcome } from "./outcome";

const say = (state: TakeState) => {
  const { word, text } = outcome(state)!;
  return `${word}. ${text}`.replaceAll("\u00a0", " ");
};
const arrived = (got: string | null, own = false): TakeState => ({ at: "arrived", amount: "0.10", tx: null, got, own });

describe("what the panel says", () => {
  it("says what really arrived, not what was sent", () => {
    // A real quote for $0.10: it isn't a whole number of cents, so the panel says "about".
    expect(say(arrived("89995447927095715"))).toBe("Arrived. About $0.09 of USDT landed at our test address, after a $0.01 fee.");
    expect(say(arrived("90000000000000000"))).toBe("Arrived. $0.09 of USDT landed at our test address, after a $0.01 fee.");
    expect(say(arrived("100000000000000000"))).toBe("Arrived. $0.10 of USDT landed at our test address.");
  });

  it("names no figure when NEAR didn't report one", () => {
    expect(say(arrived(null))).toBe("Arrived. The USDT landed at our test address.");
  });

  it("says whose address it went to", () => {
    expect(say(arrived("90000000000000000", true))).toContain("landed at your address");
    expect(say(arrived(null, true))).toBe("Arrived. The USDT landed at your address.");
  });

  it("talks to an owner about their own payment, not about robbing one", () => {
    const own = (state: TakeState) => outcome(state, "owner")!.text;
    expect(own(arrived("90000000000000000", true))).toContain("landed at that address");
    expect(own({ at: "not_sent", amount: "2" })).not.toMatch(/someone else|taking/i);
  });

  it("never calls an unclear payment safe, or invites another", () => {
    expect(say({ at: "unclear", amount: "0.10" })).not.toMatch(/nothing moved|try again|arrived|landed/i);
  });

  it("only says nothing moved when that's proved", () => {
    expect(say({ at: "failed", amount: "0.10", money: "unmoved" })).toContain("Nothing moved");
    expect(say({ at: "failed", amount: "0.10", money: "back" })).toContain("came back to the wallet");
    expect(say({ at: "failed", amount: "0.10", money: "unproven" })).toContain("still counts");
    expect(say({ at: "failed", amount: "0.10", money: "unproven" })).not.toMatch(/nothing/i);
  });

  it("gives a refusal one reason and no hint of what's in the wallet", () => {
    expect(say({ at: "refused", amount: "50" })).toBe("Refused. NEAR won’t let this phone send $50 today. Nothing moved.");
  });

  it("doesn't blame today when it's the hour that's used up", () => {
    expect(outcome({ at: "refused", amount: "0.10" }, "visitor", true)!.text).toBe("NEAR won’t let this phone send $0.10 again this hour. Nothing moved.");
  });

  it("never says a payment is there before it is", () => {
    for (const at of ["sent", "checking"] as const) expect(say({ at, amount: "0.10" })).not.toMatch(/arrived|landed/i);
    expect(outcome({ at: "asking", amount: "0.10" })).toBeNull();
  });
});
