import type { Policy, StatusResponse } from "@near-intents-agent-api/sdk";
import { onlyPayment } from "./limit.ts";
import { near } from "./near.ts";
import { neverRan } from "./payment.ts";
import { USDT, showUsdt } from "./usdt.ts";

// "Left today". NEAR enforces the limit but doesn't say how much of it is left, so we work it out
// the way NEAR counts: a payment counts from when it's sent until 24 hours after it ends, unless NEAR
// has proved that it never ran.
// https://docs.near-intents.org/integration/agent-api/policies-and-limits

/** What a phone, or anyone, may know. There is no field here for a balance, and there must never be. */
export type Today = {
  left: string;
  limit: string;
  /** The most one payment can be. */
  each: string;
  /** When some of the limit comes back. Only given once it's used up. */
  moreAt: string | null;
  /** Only the public wallet has a limit for the hour too. Full: the next payment has to wait, until then if NEAR's record says when. */
  hour: { limit: string; full: boolean; moreAt: string | null } | null;
  readAt: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FINISHED = ["SUCCESS", "REFUNDED", "FAILED"];

/** The payments that count now, and when each stops counting. */
function counted(history: StatusResponse[], now: number, period: number) {
  return history.flatMap((item) => {
    if (item.type !== "withdraw" || neverRan(item) || item.details.request?.asset !== USDT) return [];
    const ends = FINISHED.includes(item.status) ? Date.parse(item.updated_at) + period : Infinity;
    if (ends <= now) return [];
    const amount = item.details.request.amount ?? item.details.amount_in;
    if (!amount) throw new Error("NEAR listed a payment without an amount.");
    return [{ amount: BigInt(amount), ends }];
  });
}

export const spentToday = (history: StatusResponse[], now: number): bigint =>
  total(counted(history, now, DAY));

const total = (payments: { amount: bigint }[]) => payments.reduce((sum, { amount }) => sum + amount, 0n);

/** The first moment what still counts is no more than `most`, or Infinity while NEAR hasn't said how a payment ended. */
function downTo(most: bigint, payments: { amount: bigint; ends: number }[]): number {
  let still = total(payments);
  return payments.toSorted((a, b) => a.ends - b.ends).find(({ amount }) => (still -= amount) <= most)?.ends ?? Infinity;
}

const when = (time: number) => (Number.isFinite(time) ? new Date(time).toISOString() : null);

export function today(policy: Policy, history: StatusResponse[], now: number): Today {
  const daily = policy.limits.daily?.[USDT];
  const each = policy.limits.per_transaction?.[USDT];
  if (!daily || !each) throw new Error("This wallet has no daily limit in USDT.");
  const hourly = policy.limits.hourly?.[USDT];
  const payments = counted(history, now, DAY);
  const spent = total(payments);
  const left = !policy.frozen && BigInt(daily) > spent ? BigInt(daily) - spent : 0n;
  const lately = hourly ? counted(history, now, HOUR) : [];
  // A whole payment has to fit in what's left of the hour.
  const room = BigInt(hourly ?? 0) - BigInt(each);
  const full = Boolean(hourly) && total(lately) > room;
  const hourEnds = full ? downTo(room, lately) : 0;
  return {
    left: showUsdt(left),
    limit: showUsdt(BigInt(daily)),
    each: showUsdt(BigInt(each)),
    moreAt: left < BigInt(each) ? when(Math.max(downTo(BigInt(daily) - 1n, payments), hourEnds)) : null,
    hour: hourly ? { limit: showUsdt(BigInt(hourly)), full, moreAt: full ? when(hourEnds) : null } : null,
    readAt: new Date(now).toISOString(),
  };
}

/** Home is changing the rules, so the phone can't pay for now. It says nothing about what they'll be. */
export class Paused extends Error {}

/** Throws Paused while there's nothing a phone may send, so that a payment from home never shows as a phone's limit. */
export async function readToday(walletId: string): Promise<Today> {
  const [{ policy, status, provider_policy_synced }, history] = await Promise.all([near().getPolicy(walletId), recent(walletId)]);
  if (!policy || status !== "APPLIED" || !provider_policy_synced || onlyPayment(policy)) throw new Paused("Home is changing this wallet's rules.");
  return today(policy, history, Date.now());
}

/** Two days back: long enough for a slow payment that finished within the last one. */
export async function recent(walletId: string): Promise<StatusResponse[]> {
  const items: StatusResponse[] = [];
  let cursor: string | undefined;
  do {
    const page = await near().getHistory(walletId, { limit: 100, cursor });
    items.push(...page.data);
    cursor = page.next_cursor ?? undefined;
    const oldest = page.data.at(-1);
    if (oldest && Date.parse(oldest.created_at) < Date.now() - 2 * DAY) break;
  } while (cursor);
  return items;
}
