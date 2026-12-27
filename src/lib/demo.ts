import { ALLOWED, TOO_MUCH } from "./amounts.ts";
import { near } from "./near.ts";
import type { PublicJwk } from "./phone-key.ts";
import { USDT, parseUsdt } from "./usdt.ts";

// The wallets anyone may try to rob: one, and a spare that takes over if the first can't be robbed
// honestly (D-024). Their phone keys are public on purpose (D-007): the visitor's own browser signs
// with them, so a refusal is NEAR's and not ours. Their home keys aren't here, or on any server.

export type DemoWallet = { walletId: string; grantId: string; phoneKey: PublicJwk & { d: string }; recipient: string };
/** Marks what /home last read, so a payment that lands can have it read again. */
export const AT_HOME = "at-home";
type Env = Record<string, string | undefined>;

function wallet(walletId?: string, grantId?: string, phoneKey?: string, recipient?: string): DemoWallet {
  if (!walletId || !grantId || !phoneKey || !recipient) throw new Error("A demo wallet is only half set up. See .env.example.");
  const { x, y, d } = JSON.parse(phoneKey);
  if (!x || !y || !d) throw new Error("A demo wallet's phone key isn't a phone key.");
  return { walletId, grantId, phoneKey: { kty: "EC", crv: "P-256", x, y, d }, recipient };
}

/** Empty until the first wallet exists. The page then says it isn't open. */
export function demoWallets(env: Env = process.env): DemoWallet[] {
  const { DEMO_WALLET_ID, DEMO_GRANT_ID, DEMO_PHONE_KEY, DEMO_RECIPIENT, DEMO_SPARE_WALLET_ID, DEMO_SPARE_GRANT_ID, DEMO_SPARE_PHONE_KEY } = env;
  const hasSpare = Boolean(DEMO_SPARE_WALLET_ID || DEMO_SPARE_GRANT_ID || DEMO_SPARE_PHONE_KEY);
  if (!DEMO_WALLET_ID && !DEMO_GRANT_ID && !DEMO_PHONE_KEY && !DEMO_RECIPIENT && !hasSpare) return [];
  const first = wallet(DEMO_WALLET_ID, DEMO_GRANT_ID, DEMO_PHONE_KEY, DEMO_RECIPIENT);
  if (!hasSpare) return [first];
  const spare = wallet(DEMO_SPARE_WALLET_ID, DEMO_SPARE_GRANT_ID, DEMO_SPARE_PHONE_KEY, DEMO_RECIPIENT);
  if (spare.walletId === first.walletId) throw new Error("The spare demo wallet is the same as the first.");
  return [first, spare];
}

/** With less than this at home, a refusal could just mean there wasn't enough money (D-034). */
const ENOUGH = parseUsdt(TOO_MUCH.at(-1)!)!;
/** With less than this, the phone can't take anything at all. */
const SOMETHING = parseUsdt(ALLOWED)!;
const KEEP = 60_000;

/**
 * How well can it be robbed? 2: a refusal shows the limit. 1: it works, but holds too little for that. 0: it doesn't work.
 * A used-up limit counts as working: that's the claim at work. Null when NEAR won't say.
 */
async function fit({ walletId, grantId }: DemoWallet): Promise<0 | 1 | 2 | null> {
  try {
    const [{ balances }, grants, rules] = await Promise.all([near().getBalances(walletId, { asset: USDT }), near().listGrants(walletId), near().getPolicy(walletId)]);
    const phone = grants.find(({ grant_id }) => grant_id === grantId);
    const works =
      Boolean(phone && !phone.revoked_at && Date.parse(phone.expires_at) > Date.now()) && rules.status === "APPLIED" && rules.provider_policy_synced && !rules.policy?.frozen;
    const units = BigInt(balances[0]?.balance_raw ?? 0);
    if (!works || units < SOMETHING) return 0;
    return units >= ENOUGH ? 2 : 1;
  } catch {
    return null;
  }
}

let chosen: { until: number; wallet: Promise<DemoWallet> } | null = null;

/** The wallet to show now, looked at once a minute at most. The first, unless NEAR says the spare is the better one. */
export async function openWallet(): Promise<DemoWallet | null> {
  const [first, spare] = demoWallets();
  if (!first || !spare) return first ?? null;
  if (!chosen || chosen.until <= Date.now()) {
    const choose = async () => {
      const main = await fit(first);
      if (main === null || main === 2 || ((await fit(spare)) ?? 0) <= main) return first;
      // For our own log: never why, because that could name the balance.
      console.warn("The first demo wallet needs looking at. The spare is open.");
      return spare;
    };
    chosen = { until: Date.now() + KEEP, wallet: choose() };
  }
  return chosen.wallet;
}
