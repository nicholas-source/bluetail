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
  readAt: string;
};

const DAY = 86_400_000;
const FINISHED = ["SUCCESS", "REFUNDED", "FAILED"];

function counted(history: StatusResponse[], now: number) {
  return history.flatMap((item) => {
    if (item.type !== "withdraw" || neverRan(item) || item.details.request?.asset !== USDT) return [];
    const ends = FINISHED.includes(item.status) ? Date.parse(item.updated_at) + DAY : Infinity;
    if (ends <= now) return [];
    const amount = item.details.request.amount ?? item.details.amount_in;
    if (!amount) throw new Error("NEAR listed a payment without an amount.");
    return [{ amount: BigInt(amount), ends }];
  });
}

export const spentToday = (history: StatusResponse[], now: number): bigint =>
  counted(history, now).reduce((sum, { amount }) => sum + amount, 0n);

export function today(policy: Policy, history: StatusResponse[], now: number): Today {
  const daily = policy.limits.daily?.[USDT];
  const each = policy.limits.per_transaction?.[USDT];
  if (!daily || !each) throw new Error("This wallet has no daily limit in USDT.");
  const payments = counted(history, now);
  const spent = payments.reduce((sum, { amount }) => sum + amount, 0n);
  const left = !policy.frozen && BigInt(daily) > spent ? BigInt(daily) - spent : 0n;
  let still = spent;
  const next = payments.toSorted((a, b) => a.ends - b.ends).find(({ amount }) => (still -= amount) < BigInt(daily))?.ends ?? Infinity;
  return {
    left: showUsdt(left),
    limit: showUsdt(BigInt(daily)),
    each: showUsdt(BigInt(each)),
    moreAt: left < BigInt(each) && Number.isFinite(next) ? new Date(next).toISOString() : null,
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
