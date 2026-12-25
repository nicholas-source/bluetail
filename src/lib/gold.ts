import { parseUsdt } from "./usdt.ts";

/** As many stacks as the room holds. */
export const ROOM = 48;

export type Gold = ReturnType<typeof gold>;

/** Money at home, drawn: ten 10¢ coins to a stack, the rest loose. What's drawn always adds up to what's written. */
export function gold(units: bigint) {
  const coins = units / parseUsdt("0.10")!;
  const stacks = Number(coins / 10n);
  const full = stacks > ROOM;
  return { stacks: Math.min(stacks, ROOM), loose: full ? 0 : Number(coins % 10n), full, exact: units % parseUsdt("0.10")! === 0n };
}
