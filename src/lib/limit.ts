import type { Policy } from "@near-intents-agent-api/sdk";
import { BNB_CHAIN, USDT } from "./usdt.ts";

/**
 * The rules the home key signs: the phone may send USDT, up to `daily` in any 24 hours and `each`
 * at a time. NEAR enforces them, not us. Its name for this is a policy:
 * https://docs.near-intents.org/integration/agent-api/policies-and-limits
 */
export function limitPolicy({ daily, each }: { daily: bigint; each: bigint }): Policy {
  if (each <= 0n || each > daily) throw new RangeError("One payment must be more than zero and no more than the day's limit.");
  return {
    frozen: false,
    // Sending is the only way out. A swap or a transfer would be a second one.
    actions: ["withdraw"],
    assets: [USDT],
    limits: { daily: { [USDT]: String(daily) }, per_transaction: { [USDT]: String(each) } },
    destinations: { mode: "any", list: [] },
    confidential: true,
    owner_approval: false,
    max_actions_per_hour: null,
    // NEAR's dollar budget resets at a fixed time, so twice the cap can go within minutes. The limits above don't.
    budget: { daily_usd: null, weekly_usd: null, monthly_usd: null },
    timelock_ms: 0,
  };
}

/**
 * The rules for one payment from home that's bigger than the phone may send: this amount, to this one
 * address, and nowhere else (D-023). NEAR applies rules to everyone who can send, so a door opened for
 * home opens for the phone too, and this one leads only where the owner chose.
 */
export function onePaymentPolicy({ amount, to, daily }: { amount: bigint; to: string; daily: bigint }): Policy {
  return {
    ...limitPolicy({ daily, each: amount }),
    destinations: { mode: "only", list: [{ action: "withdraw", chain: BNB_CHAIN, address: to.toLowerCase(), memo: null }] },
  };
}

/** The one payment these rules let through, or null if they're a phone's everyday ones. */
export function onlyPayment(policy: Policy): { amount: bigint; to: string } | null {
  if (policy.destinations.mode === "any") return null;
  const [only] = policy.destinations.list;
  return { amount: BigInt(policy.limits.per_transaction?.[USDT] ?? 0), to: only && "address" in only ? String(only.address) : "" };
}
