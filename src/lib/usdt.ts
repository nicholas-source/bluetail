// USDT on BNB Chain. It has 18 decimals here, not the 6 it has elsewhere, so every amount in the
// app is a bigint of the smallest unit and only becomes text to be read or typed.

/** NEAR's name for it, from https://api.agentsonintents.com/v1/tokens */
export const USDT = "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near";
/** NEAR's name for BNB Chain. */
export const BNB_CHAIN = "bsc";

const DECIMALS = 18;
const ONE = 10n ** 18n;
const CENT = ONE / 100n;

/** Reads what someone typed, such as "0.10". Null if it isn't plainly an amount. */
export function parseUsdt(text: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,18}))?$/.exec(text.trim());
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  return BigInt(whole) * ONE + BigInt(fraction.padEnd(DECIMALS, "0"));
}

/** To the cent, rounded down: it never shows more than there is. */
export function showUsdt(units: bigint): string {
  const cents = units / CENT;
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

/** To the nearest cent, for what a payment came to after its fee. Never for what's left: that rounds down. */
export const nearestCent = (units: bigint): bigint => ((units + CENT / 2n) / CENT) * CENT;
