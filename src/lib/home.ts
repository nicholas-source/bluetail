import type { HomeAnswer } from "./home-key.ts";
import { questionIn, signedByHome } from "./home-proof.ts";
import { near } from "./near.ts";
import { nameFor } from "./set-up.ts";
import { readToday, type Today } from "./today.ts";
import { USDT } from "./usdt.ts";

/** What only home may see. */
export type Home = {
  /** In the smallest unit. */
  units: string;
  readAt: string;
  /** Null when it can't be read. */
  today: Today | null;
  /** The phone's permission, or null if no phone can send. */
  phoneUntil: string | null;
};

export async function readHome(walletId: string): Promise<Home> {
  const [{ balances }, today, grants] = await Promise.all([
    near().getBalances(walletId, { asset: USDT }),
    readToday(walletId).catch(() => null),
    near().listGrants(walletId),
  ]);
  const phone = grants.find(({ revoked_at, expires_at }) => !revoked_at && Date.parse(expires_at) > Date.now());
  return { units: balances[0]?.balance_raw ?? "0", readAt: new Date().toISOString(), today, phoneUntil: phone?.expires_at ?? null };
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
