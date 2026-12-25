import { describe, expect, it } from "vitest";
import { limitPolicy } from "./limit.ts";
import { USDT, parseUsdt } from "./usdt.ts";

const usdt = (text: string) => parseUsdt(text)!;

describe("the rules the home key signs", () => {
  const policy = limitPolicy({ daily: usdt("1"), each: usdt("0.10") });

  it("caps the day and each payment, in USDT", () => {
    expect(policy.limits).toEqual({
      daily: { [USDT]: "1000000000000000000" },
      per_transaction: { [USDT]: "100000000000000000" },
    });
  });

  // The claim is "today's limit", so there must be no second way out that the limit doesn't count.
  it("leaves no other way out", () => {
    expect(policy.actions).toEqual(["withdraw"]);
    expect(policy.assets).toEqual([USDT]);
    expect(policy).not.toHaveProperty("native");
  });

  it("keeps the money on the confidential balance", () => {
    expect(policy.confidential).toBe(true);
  });

  it("has a limit for the hour only when asked for one", () => {
    expect(limitPolicy({ daily: usdt("0.50"), hourly: usdt("0.10"), each: usdt("0.10") }).limits).toEqual({
      hourly: { [USDT]: "100000000000000000" },
      daily: { [USDT]: "500000000000000000" },
      per_transaction: { [USDT]: "100000000000000000" },
    });
  });

  it("refuses a limit that can't work", () => {
    expect(() => limitPolicy({ daily: 0n, each: 0n })).toThrow();
    expect(() => limitPolicy({ daily: usdt("1"), each: usdt("1.01") })).toThrow();
    // An hour that lets out less than one payment lets out nothing, and one above the day's limit does nothing.
    expect(() => limitPolicy({ daily: usdt("1"), hourly: usdt("0.09"), each: usdt("0.10") })).toThrow();
    expect(() => limitPolicy({ daily: usdt("1"), hourly: usdt("1.01"), each: usdt("0.10") })).toThrow();
  });
});
