import { describe, expect, it } from "vitest";
import { nearestCent, parseUsdt, showUsdt } from "./usdt.ts";

describe("reading an amount someone typed", () => {
  it("turns it into atomic units without rounding", () => {
    expect(parseUsdt("0.10")).toBe(100_000_000_000_000_000n);
    expect(parseUsdt("50")).toBe(50_000_000_000_000_000_000n);
    expect(parseUsdt(" 1.000000000000000001 ")).toBe(1_000_000_000_000_000_001n);
  });

  it("refuses anything that isn't plainly an amount", () => {
    for (const text of ["", ".", "1.", ".5", "-1", "+1", "1e3", "1,000", "0x10", "1 0", "0.0000000000000000001"]) {
      expect(parseUsdt(text), text).toBeNull();
    }
  });
});

describe("showing an amount", () => {
  it("shows cents", () => {
    expect(showUsdt(800_000_000_000_000_000n)).toBe("0.80");
    expect(showUsdt(41_200_000_000_000_000_000n)).toBe("41.20");
    expect(showUsdt(0n)).toBe("0.00");
  });

  it("rounds down, so it never promises more than there is", () => {
    expect(showUsdt(799_999_999_999_999_999n)).toBe("0.79");
  });

  it("goes to the nearest cent only when asked to", () => {
    expect(showUsdt(nearestCent(89_995_447_927_095_715n))).toBe("0.09");
    expect(showUsdt(nearestCent(4_999_999_999_999_999n))).toBe("0.00");
  });
});
