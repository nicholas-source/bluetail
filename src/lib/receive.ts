import type { StatusResponse } from "@near-intents-agent-api/sdk";
import { isUnused } from "./chain.ts";
import { near } from "./near.ts";
import { USDT } from "./usdt.ts";

/** Somewhere to send USDT on BNB Chain. It takes one payment, then a new one is made. */
export type Receive = { address: string; until: string };

const SPARE = 6 * 60 * 60_000;

function usable(item: StatusResponse): Receive | null {
  if (item.type !== "deposit" || item.status !== "PENDING_DEPOSIT") return null;
  const { deposit_address: address, expires_at: until, deposit_seen_at: seen, memo } = item.details;
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address) || !until || seen || memo) return null;
  return { address, until };
}

/**
 * An address nobody has paid yet, or a new one: NEAR gives a wallet 100 a day, so they aren't wasted.
 * NEAR's history can go on calling a paid address unpaid for minutes, so BNB Chain has the last word.
 */
export async function addressFor(walletId: string): Promise<Receive> {
  const { data } = await near().getHistory(walletId, { limit: 100, include_unpaid: true });
  const open = data.map(usable).find((found) => found && Date.parse(found.until) > Date.now() + SPARE);
  if (open && (await isUnused(open.address))) return open;
  const made = usable(await near().deposit(walletId, { origin_asset: USDT }));
  if (!made) throw new Error("NEAR gave no address.");
  return made;
}
