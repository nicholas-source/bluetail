import type { Policy, PolicyView } from "@near-intents-agent-api/sdk";
import { everydayRules, inForce, phonesIn } from "./changes.ts";
import type { HomeAnswer } from "./home-key.ts";
import { questionIn, signedByHome } from "./home-proof.ts";
import { onlyPayment } from "./limit.ts";
import { near } from "./near.ts";
import { nameFor } from "./set-up.ts";
import { readToday, type Today } from "./today.ts";
import { USDT, showUsdt } from "./usdt.ts";

/** What only home may see. */
export type Home = {
  /** In the smallest unit. */
  units: string;
  readAt: string;
  /** What the phone can still send. Null when it can't send now, or it can't be read. */
  today: Today | null;
  rules: Rules;
  /** When NEAR takes another change of rules. Null means now. */
  changeAt: string | null;
  /** Null if no phone can send. */
  phone: { until: string } | null;
};

export type Rules =
  /** The phone may send up to its limit. */
  | { at: "everyday" }
  /** Only one payment may leave, from here or from the phone. `limit` is what to put back. */
  | { at: "one_payment"; amount: string; to: string; limit: string | null }
  /** Signed, and NEAR is putting them in force. */
  | { at: "changing" }
  /** NEAR couldn't put the last change in force. */
  | { at: "failed"; limit: string | null };

const limitIn = (policy: Policy | null): string | null => {
  const daily = policy?.limits.daily?.[USDT];
  return daily ? showUsdt(BigInt(daily)) : null;
};

async function rulesOf(walletId: string, now: PolicyView): Promise<Rules> {
  if (now.status === "FAILED") return { at: "failed", limit: limitIn(await everydayRules(walletId, now)) };
  if (!now.policy || !inForce(now)) return { at: "changing" };
  const only = onlyPayment(now.policy);
  return only ? { at: "one_payment", amount: showUsdt(only.amount), to: only.to, limit: limitIn(await everydayRules(walletId, now)) } : { at: "everyday" };
}

export async function readHome(walletId: string): Promise<Home> {
  const [{ balances }, today, grants, [rules, changeAt]] = await Promise.all([
    near().getBalances(walletId, { asset: USDT }),
    readToday(walletId).catch(() => null),
    near().listGrants(walletId),
    near().getPolicy(walletId).then(async (now) => [await rulesOf(walletId, now), now.cooldowns.policy_change_available_at] as const),
  ]);
  const [phone] = phonesIn(grants);
  return {
    units: balances[0]?.balance_raw ?? "0",
    readAt: new Date().toISOString(),
    today,
    rules,
    changeAt: changeAt && Date.parse(changeAt) > Date.now() ? changeAt : null,
    phone: phone ? { until: phone.expires_at } : null,
  };
}

/** The wallet this home key opens, once it has answered a question of ours. Newest first, if it has made several. */
export async function findHome(answer: HomeAnswer): Promise<string | null> {
  const challenge = questionIn(answer);
  if (!challenge) return null;
  const { data } = await near().listAgents({ external_user_id: nameFor(answer.id) });
  const mine = data
    .filter(({ status, owner }) => status === "ACTIVE" && owner?.type === "passkey" && owner.credential_id === answer.id && signedByHome(answer, { publicKey: owner.public_key, challenge }))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return mine[0]?.id ?? null;
}
