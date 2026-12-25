import type { PublicJwk } from "./phone-key.ts";

// The wallet anyone may try to rob. Its phone key is public on purpose (D-007): the visitor's own
// browser signs with it, so a refusal is NEAR's and not ours. Its home key isn't here, or on any server.

export type DemoWallet = { walletId: string; grantId: string; phoneKey: PublicJwk & { d: string }; recipient: string };

/** Null until the wallet exists. The page then says it isn't open. */
export function demoWallet(env: Record<string, string | undefined> = process.env): DemoWallet | null {
  const { DEMO_WALLET_ID, DEMO_GRANT_ID, DEMO_PHONE_KEY, DEMO_RECIPIENT } = env;
  if (!DEMO_WALLET_ID && !DEMO_GRANT_ID && !DEMO_PHONE_KEY && !DEMO_RECIPIENT) return null;
  if (!DEMO_WALLET_ID || !DEMO_GRANT_ID || !DEMO_PHONE_KEY || !DEMO_RECIPIENT) {
    throw new Error("The demo wallet is only half set up. See .env.example.");
  }
  const { x, y, d } = JSON.parse(DEMO_PHONE_KEY);
  if (!x || !y || !d) throw new Error("DEMO_PHONE_KEY isn't a phone key.");
  return { walletId: DEMO_WALLET_ID, grantId: DEMO_GRANT_ID, phoneKey: { kty: "EC", crv: "P-256", x, y, d }, recipient: DEMO_RECIPIENT };
}
