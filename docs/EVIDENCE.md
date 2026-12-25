# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

A claim is `verified`, `qualified` (true only with the words shown), `false` or `unverified`. An unverified claim can't appear anywhere public.

## Claims

| # | Claim (word for word) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | Whoever takes your phone gets today’s limit, and can’t see what’s left. | Site, README, form, film | Needs the live test: a refusal over the limit, and a payout that leads nowhere | unverified | 2026-12-25 |
| C-2 | Only the home key can raise the limit, and it isn't on the phone. | Site, README | Needs the live test, plus a test that a synced passkey is refused | unverified | 2026-12-25 |
| C-3 | Our server can pass a payment on or drop it, but can't change it. | README | Needs a test that an altered payment is refused by NEAR | unverified | 2026-12-25 |
| C-4 | The payout on BscScan doesn't lead back to your savings. | Site, README, film | Needs a real payout, looked up on BscScan and on 1Click's public status | unverified | 2026-12-25 |
| C-5 | Our server and NEAR's operator can see your balance. The public can't. | README limits | NEAR's documentation; the second half needs the live test | qualified: say both halves together | 2026-12-25 |

**The strongest true objections to C-1**

- "You can do this with two wallets." On BNB Chain, every top-up points from the small wallet back to the savings. C-4 has to show that ours doesn't.
- "They'll hold you until tomorrow." Then they get one more day's limit. The claim is about money, not safety, and the README says so.
- "You can see what's left." Yes, and so can NEAR's operator. C-5 says it.

## Proofs

| # | Date | What it shows | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-12-25 | A key made in the browser's own crypto can't be exported and signs in the format NEAR documents | `pnpm test` (see `src/lib/phone-key.test.ts`) | |
| E-002 | 2026-12-25 | "Over the limit" and "not enough money" get the same answer, and no amount from NEAR reaches the phone | `pnpm test` (see `src/lib/refusal.test.ts`) | |
| E-003 | 2026-12-25 | Our server passes on the phone's exact bytes and adds only the partner key; a lost answer is called "unknown", never "not sent" | `pnpm test` (see `src/lib/near.test.ts`) | |
| E-004 | 2026-12-25 | The rules a home key signs allow USDT only, sending only, with a cap on the day and on each payment | `pnpm test` (see `src/lib/limit.test.ts`) | |
