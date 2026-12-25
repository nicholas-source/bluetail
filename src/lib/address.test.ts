import { describe, expect, it } from "vitest";
import { addressProblem, withCapitals } from "./address.ts";

// The examples in EIP-55 itself.
const EXAMPLES = [
  "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
  "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359",
  "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB",
  "0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb",
];

describe("an address to pay", () => {
  it.each(EXAMPLES)("puts the capitals where the standard does: %s", (address) => {
    expect(withCapitals(address.toLowerCase())).toBe(address);
    expect(addressProblem(address)).toBeNull();
  });

  it("catches one wrong letter, and two that swapped places", () => {
    expect(addressProblem(EXAMPLES[0]!.replace("b9A09", "b9A08"))).toBe("typo");
    expect(addressProblem(EXAMPLES[0]!.replace("F3E", "3FE"))).toBe("typo");
  });

  it("takes one written without capitals, which has no check in it", () => {
    expect(addressProblem(EXAMPLES[0]!.toLowerCase())).toBeNull();
  });

  it("refuses the places nobody can spend from, however they're written", () => {
    expect(addressProblem(`0x${"0".repeat(40)}`)).toBe("nobody");
    expect(addressProblem("0x55d398326f99059ff775485246999027b3197955")).toBe("nobody");
    expect(addressProblem("0x55d398326f99059fF775485246999027B3197955")).toBe("nobody");
  });

  it.each(["", "0x", "0x123", `${EXAMPLES[0]}0`, "vitalik.eth", "T".repeat(34)])("refuses what isn't an address: %j", (text) => {
    expect(addressProblem(text)).toBe("shape");
  });
});
