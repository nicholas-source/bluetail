import type { Receive } from "./receive.ts";
import type { SavedPhone } from "./phone-store.ts";
import type { Drawer, Pending, Picked } from "./take.ts";
import type { Today } from "./today.ts";

// An owner's phone talking to our server: what's left today, where to be paid, and nothing else.

export type Wallet = NonNullable<SavedPhone["wallet"]>;
/** "paused" while home is changing the rules. */
export type Read = { today: Today; payTo: string; now: number } | "paused" | "cancelled";

async function ask(wallet: Wallet, what: "today" | "address", method: "GET" | "POST") {
  const response = await fetch(`/api/wallets/${wallet.walletId}/${what}?phone=${encodeURIComponent(wallet.grantId)}`, { method, cache: "no-store" });
  if (!response.ok) throw new Error("Can't be read right now.");
  const answer = await response.json();
  return answer.cancelled ? ("cancelled" as const) : answer.paused ? ("paused" as const) : answer;
}

export const readLeft = (wallet: Wallet): Promise<Read> => ask(wallet, "today", "GET");
export const readAddress = (wallet: Wallet): Promise<Receive | "cancelled"> => ask(wallet, "address", "POST");

/** The key and what NEAR needs around it, read fresh for each payment: the clock matters. */
export const pickUp = (wallet: Wallet) => async (): Promise<Picked> => {
  const read = await readLeft(wallet);
  if (read === "cancelled" || read === "paused") throw new Error("This phone can't pay right now.");
  return { phone: { walletId: wallet.walletId, grantId: wallet.grantId, payTo: read.payTo }, key: wallet.key, clockError: read.now - Date.now() };
};

/** Outlives a closed tab, so a payment is always followed to its end. */
export const drawerFor = (name: string): Drawer => ({
  load: () => JSON.parse(localStorage.getItem(name) ?? "null") as Pending | null,
  save: (pending) => (pending ? localStorage.setItem(name, JSON.stringify(pending)) : localStorage.removeItem(name)),
});
export const drawer = drawerFor("paying");
