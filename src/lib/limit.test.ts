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

  it("refuses a limit that can't work", () => {
    expect(() => limitPolicy({ daily: 0n, each: 0n })).toThrow();
    expect(() => limitPolicy({ daily: usdt("1"), each: usdt("1.01") })).toThrow();
  });
});
