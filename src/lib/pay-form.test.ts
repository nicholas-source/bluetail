import { describe, expect, it } from "vitest";
import { checkedAmount, problemsIn } from "./pay-form.ts";

const GOOD = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

describe("what an owner typed", () => {
  it.each([
    ["2", "2.00"],
    ["2.5", "2.50"],
    ["2,50", "2.50"],
    [" $0.10 ", "0.10"],
    [".5", "0.50"],
    ["2.", "2.00"],
    ["007", "7.00"],
  ])("reads %j as $%s", (typed, sum) => {
    expect(checkedAmount(typed)).toBe(sum);
    expect(problemsIn({ amount: typed, address: GOOD }, "10.00")).toEqual({});
  });

  it.each(["", "0", "0.00", "two", "1.005", "1,000.00", "-1", "1e3", "2.5.0"])("won't guess at %j", (typed) => {
    expect(checkedAmount(typed)).toBeNull();
    expect(problemsIn({ amount: typed, address: GOOD }, "10.00").amount).toBeTruthy();
  });

  it("says what's left when it's too much, and lets NEAR decide when we don't know", () => {
    expect(problemsIn({ amount: "4.21", address: GOOD }, "4.20").amount).toContain("$4.20 left");
    expect(problemsIn({ amount: "4.20", address: GOOD }, "4.20")).toEqual({});
    expect(problemsIn({ amount: "4.21", address: GOOD }, null)).toEqual({});
  });

  it("tells apart a missing address, a cut one, a mistyped one and a dead end", () => {
    const say = (address: string) => problemsIn({ amount: "1", address }, null).address;
    const answers = ["", GOOD.slice(0, 30), GOOD.replace("b9A09", "b9A08"), `0x${"0".repeat(40)}`].map(say);
    expect(answers.every(Boolean)).toBe(true);
    expect(new Set(answers).size).toBe(4);
    expect(say(` ${GOOD} `)).toBeUndefined();
  });
});
