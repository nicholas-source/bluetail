import { describe, expect, it } from "vitest";
import { gold } from "./gold.ts";
import { parseUsdt } from "./usdt.ts";

const drawn = (amount: string) => gold(parseUsdt(amount)!);

describe("the gold in the room", () => {
  it("adds up: $41.20 is 41 stacks of ten and 2 coins", () => {
    expect(drawn("41.20")).toEqual({ stacks: 41, loose: 2, full: false, exact: true });
  });
  it("draws a small balance as loose coins", () => expect(drawn("0.50")).toMatchObject({ stacks: 0, loose: 5 }));
  it("draws nothing for nothing", () => expect(drawn("0")).toMatchObject({ stacks: 0, loose: 0 }));
  it("says when some cents aren't drawn", () => expect(drawn("41.27")).toMatchObject({ stacks: 41, loose: 2, exact: false }));
  it("stops at a full room, and says so", () => {
    expect(drawn("48.90")).toMatchObject({ stacks: 48, loose: 9, full: false });
    expect(drawn("1200")).toMatchObject({ stacks: 48, loose: 0, full: true });
  });
});
