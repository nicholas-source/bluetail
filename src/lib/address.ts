import { keccak_256 } from "@noble/hashes/sha3.js";
import { USDT } from "./usdt.ts";

// A BNB Chain address can carry its own spelling check: which letters are capitals (EIP-55).
// https://eips.ethereum.org/EIPS/eip-55

export type AddressProblem =
  /** Not an address at all, or not all of one. */
  | "shape"
  /** It has capitals, and they don't fit the rest: something was mistyped. */
  | "typo"
  /** Nobody can spend from here: the zero address, or USDT's own contract. */
  | "nobody";

const USDT_CONTRACT = /0x[0-9a-f]{40}/.exec(USDT)![0];
const NOBODY = [`0x${"0".repeat(40)}`, USDT_CONTRACT];

/** The same address with its capitals in the right places. */
export function withCapitals(address: string): string {
  const letters = address.slice(2).toLowerCase();
  const hash = keccak_256(new TextEncoder().encode(letters));
  const high = (index: number) => ((hash[index >> 1]! >> (index % 2 ? 0 : 4)) & 0xf) > 7;
  return `0x${Array.from(letters, (letter, index) => (high(index) ? letter.toUpperCase() : letter)).join("")}`;
}

/** Null when it can be paid. One written without any capitals has no check in it, so it passes. */
export function addressProblem(address: string): AddressProblem | null {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return "shape";
  if (NOBODY.includes(address.toLowerCase())) return "nobody";
  const letters = address.slice(2);
  const plain = letters === letters.toLowerCase() || letters === letters.toUpperCase();
  return plain || withCapitals(address) === address ? null : "typo";
}
