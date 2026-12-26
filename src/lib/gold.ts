import { parseUsdt } from "./usdt.ts";

/** As many stacks as the room holds. */
export const ROOM = 9;

export type Gold = ReturnType<typeof gold>;

/** From here on a coin is worth $1, so ninety-nine of them still fit. */
const DOLLARS = parseUsdt("10")!;

/** Money at home, drawn: ten coins to a stack, the rest loose. What's drawn adds up to what's written, or says what's missing. */
export function gold(units: bigint) {
  const dollars = units >= DOLLARS;
  const coin = parseUsdt(dollars ? "1" : "0.10")!;
  const coins = units / coin;
  const full = coins >= BigInt((ROOM + 1) * 10);
  return { coin: dollars ? ("$1" as const) : ("10¢" as const), stacks: full ? ROOM : Number(coins / 10n), loose: full ? 0 : Number(coins % 10n), full, exact: units % coin === 0n };
}

/** What the drawing means, in words. */
export function goldInWords({ coin, stacks, loose, full, exact }: Gold): string {
  const stack = coin === "$1" ? "$10" : "$1";
  if (full) return `The room holds ${ROOM} stacks of ${stack}. The rest isn’t drawn.`;
  const each = [stacks && `each stack is ${stack}`, loose && `each ${stacks ? "loose " : ""}coin is ${coin}`].filter(Boolean).join(" and ");
  return [each && `E${each.slice(1)}.`, !exact && `Less than ${coin} isn’t drawn.`].filter(Boolean).join(" ");
}
