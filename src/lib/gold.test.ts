import { describe, expect, it } from "vitest";
import { gold, goldInWords } from "./gold.ts";
import { parseUsdt } from "./usdt.ts";

const drawn = (amount: string) => gold(parseUsdt(amount)!);
const words = (amount: string) => goldInWords(drawn(amount));

describe("the gold in the room", () => {
  it("counts in 10¢ coins under $10: $2.70 is 2 stacks and 7 coins", () => {
    expect(drawn("2.70")).toEqual({ coin: "10¢", stacks: 2, loose: 7, full: false, exact: true });
    expect(drawn("9.90")).toMatchObject({ coin: "10¢", stacks: 9, loose: 9 });
  });
  it("counts in $1 coins from $10: $41 is 4 stacks and 1 coin", () => {
    expect(drawn("41")).toEqual({ coin: "$1", stacks: 4, loose: 1, full: false, exact: true });
    expect(drawn("10")).toMatchObject({ coin: "$1", stacks: 1, loose: 0 });
    expect(drawn("9.99")).toMatchObject({ coin: "10¢", stacks: 9, loose: 9, exact: false });
  });
  it("draws a small balance as loose coins", () => expect(drawn("0.50")).toMatchObject({ stacks: 0, loose: 5 }));
  it("draws nothing for nothing", () => expect(drawn("0")).toMatchObject({ stacks: 0, loose: 0 }));
  it("stops at a full room", () => {
    expect(drawn("99.99")).toMatchObject({ stacks: 9, loose: 9, full: false });
    expect(drawn("100")).toMatchObject({ stacks: 9, loose: 0, full: true });
    expect(drawn("1200")).toMatchObject({ coin: "$1", stacks: 9, loose: 0, full: true });
  });
  it("never draws more than there is, and says so when it draws less", () => {
    for (let cents = 0; cents <= 12000; cents += 7) {
      const { coin, stacks, loose, full, exact } = gold(BigInt(cents) * 10n ** 16n);
      const total = (stacks * 10 + loose) * (coin === "$1" ? 100 : 10);
      expect(total).toBeLessThanOrEqual(cents);
      expect(total === cents).toBe(exact && !full);
    }
  });
  it("says what a coin is worth", () => {
    expect(words("0.50")).toBe("Each coin is 10¢.");
    expect(words("40")).toBe("Each stack is $10.");
    expect(words("0")).toBe("");
    expect(words("1.11")).toBe("Each stack is $1 and each loose coin is 10¢. Less than 10¢ isn’t drawn.");
    expect(words("41.20")).toBe("Each stack is $10 and each loose coin is $1. Less than $1 isn’t drawn.");
    expect(words("250")).toBe("The room holds 9 stacks of $10. The rest isn’t drawn.");
  });
});
