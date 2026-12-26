# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

A claim is `verified`, `qualified` (true only with the words shown), `false` or `unverified`. Until the live test has run, the main claim describes what we're building, and its status here says so. No other unverified claim may appear anywhere public.

## Claims

| # | Claim (word for word) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | Whoever takes your phone gets today’s limit, and can’t see the rest. | Site, README, form, film | E-002, E-005, E-013, E-014, E-019. Still to do: a refusal by NEAR of a key made on a real phone | qualified: a real iPhone paid within its limit; the refusals are of keys made in software | 2026-12-25 |
| C-2 | Only the home key can raise the limit, and it isn't on the phone. | Site, README | E-029: NEAR refuses the phone's key in its place. E-025: the home key's own signature works. A key that copies itself is refused: `src/lib/home-proof.test.ts`, `src/lib/set-up.test.ts` | verified: keys made in software | 2026-12-26 |
| C-3 | Our server can pass a payment on or drop it, but can't change it. | Site ("passes the payment on exactly as signed"), README | E-012: NEAR refuses a payment whose amount or address changed after signing | verified | 2026-12-25 |
| C-4 | The payout on BscScan doesn't lead back to your savings. | Site, README, film | E-014: two real payouts | qualified: say "on BscScan", and keep the README's limit about pairing by time and amount | 2026-12-25 |
| C-5 | Our server and NEAR's operators can see your balance. | Site, README limits | NEAR's documentation. We don't say "the public can't": NEAR's docs say a deposit's public status names the account it was credited to, and the live test has to show how much that gives away | verified from NEAR's documentation | 2026-12-25 |
| C-6 | NEAR refuses the payment. The page only asks, and so does the phone. | Site | E-011, E-013, E-028 | verified | 2026-12-26 |
| C-7 | An owner has made a wallet on a Mac, an iPhone has paid from it, and the owner has sent everything out from home. | Site, README | E-019, E-026 | verified | 2026-12-26 |
| C-8 | Cancelling the phone and changing its limit have worked on NEAR's real service, so far with test keys. | Site, README | E-025 | verified: keys made in software | 2026-12-26 |
| C-9 | The public wallet gives up $0.10 an hour and $0.50 a day at most. | Site | E-027, E-028 | verified: the hourly limit was hit for real, the daily one only on the test wallet (E-013) | 2026-12-26 |
| C-10 | “I initially negotiated N100,000, but when they checked my phone and saw money in my [wallet] apps, they demanded more.” A 21-year-old in Lagos. Three police officers were detained over it. | Site, README, film | [Freedom Online, 24 March 2025](https://freedomonline.com.ng/alleged-extortion-three-police-officers-detained/): his own words, from his post on X, and the police spokesperson's confirmation. "[wallet]" stands for the two apps he named | verified: it's what he said, and he's quoted as saying it | 2026-12-26 |
| C-11 | In May 2026 Nigeria's police announced the arrest of three officers who had “reportedly abducted victims during unlawful stop-and-search operations, forcefully gained access to their banking and cryptocurrency applications, and extorted millions of naira from them”. | README | [ThisDay, 16 May 2026](https://www.thisdaylive.com/2026/05/16/police-dismiss-prosecute-five-officers-over-alleged-armed-robbery-kidnapping-other-professional-misconduct/), quoting the police statement | verified: the police's words | 2026-12-26 |
| C-12 | Some wallets hide the rest behind a second PIN. You know that PIN, so they can make you use it. | Site, README | [Ledger](https://www.ledger.com/academy/passphrase-an-advanced-security-feature): one PIN opens the normal accounts, the other the hidden ones. In a robbery, it says, that “could offer a limited amount of protection” | verified | 2026-12-26 |
| C-13 | An ordinary wallet shows everything, and can send everything. | Site | How they work once unlocked. Some can hide the balance, and whoever holds the phone can bring it back: “tap any hidden amount to show them again” ([MyTonWallet](https://help.mytonwallet.io/intro/key-features/balance-hiding)) | qualified: true of an unlocked phone | 2026-12-26 |
| C-14 | A Bluetail phone can’t show the rest, even for its owner. That takes the home key, and it stays at home. | Site, README | E-005: no answer to a phone carries the balance. E-018: home opens only for the wallet's home key. E-016: a home key that can copy itself to other devices is refused | verified: the README's limits say what other apps can show | 2026-12-26 |

**The strongest true objections to C-1**

- "You can do this with two wallets." On BNB Chain, every top-up points from the small wallet back to the savings. C-4 has to show that ours doesn't.
- "They'll keep the phone." Then they get the limit again each day until you cancel it from home. The claim is about money, not safety, and the README says both.
- "You can see the rest." Yes, and so can NEAR's operator. C-5 says it.

## Proofs

| # | Date | What it shows | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-12-25 | A key made with the Web Crypto code the phone uses can't be exported, and signs in the format NEAR documents, always in the form NEAR's own kit makes. Tested in Node, not yet on a phone | `pnpm test` (see `src/lib/phone-key.test.ts`) | `11fa699` |
| E-002 | 2026-12-25 | "Over the limit" and "not enough money" get the same answer, and no amount from NEAR reaches the phone | `pnpm test` (see `src/lib/refusal.test.ts`) | `11fa699` |
| E-003 | 2026-12-25 | Our server passes on the phone's exact bytes and adds only the partner key; a lost answer is called "unknown", never "not sent" | `pnpm test` (see `src/lib/near.test.ts`) | `11fa699` |
| E-004 | 2026-12-25 | The rules a home key signs allow USDT only, sending only, with a cap on the day and on each payment | `pnpm test` (see `src/lib/limit.test.ts`) | `11fa699` |
| E-005 | 2026-12-25 | No answer to a phone or to the public page carries the balance, even when every answer NEAR gives does | `pnpm test` (see `src/app/api/no-balance.test.ts`) | `d508e6a` |
| E-006 | 2026-12-25 | "Left today" counts the way NEAR documents: a payment counts until 24 hours after it completes, and one stops counting only when NEAR proves it never ran | `pnpm test` (see `src/lib/today.test.ts`) | `11fa699` |
| E-007 | 2026-12-25 | After a lost answer the page repeats the same payment, never a second one, stops asking after about three minutes, and never says nothing moved unless NEAR has proved it | `pnpm test` (see `src/lib/take.test.ts`) | `11fa699` |
| E-008 | 2026-12-25 | What the page says arrived is NEAR's own figure, after the fee, and never more than was sent | `pnpm test` (see `src/lib/payment.test.ts`, `src/components/outcome.test.ts`) | `146077d` |
| E-009 | 2026-12-25 | Our server carries only a plain USDT payment on BNB Chain: no previews, no extras | `pnpm test` (see `src/lib/near.test.ts`) | `11fa699` |
| E-010 | 2026-12-25 | A phone cancelled at home is told so, though NEAR gives it the same code as a bad signature. NEAR's answers are stand-ins | `pnpm test` (see `src/lib/near.test.ts`) | `11fa699` |
| E-011 | 2026-12-25 | NEAR's real service refused $50 ten times out of ten for being over the limit on one payment, from an empty wallet, and named no balance. The keys were made in software, not on a phone | [Capture](evidence/2026-12-25-refusals.md) | `045c7e4` |
| E-012 | 2026-12-25 | NEAR's real service refuses a payment signed by another key, or whose amount or address changed after signing | `pnpm live-test forge`, [capture](evidence/2026-12-25-refusals.md) | `045c7e4` |
| E-013 | 2026-12-25 | With 0.51 USDT in the wallet and a limit of $0.20 a day, NEAR's real service refused $50 and $0.30, paid $0.10 twice, and refused a third $0.10. Our "left today" then read $0.00 | `pnpm live-test rob`, [capture](evidence/2026-12-25-the-limit-held.md) | `23cf8eb` |
| E-014 | 2026-12-25 | Neither payout on BNB Chain names the wallet, its account or its deposit address. Both come from a contract that pays many people | `pnpm live-test look`, [capture](evidence/2026-12-25-the-limit-held.md) | `23cf8eb` |
| E-015 | 2026-12-25 | NEAR's signed public log holds receipts for the deposit and both payments, and they check out | `pnpm live-test receipts`, [capture](evidence/2026-12-25-the-limit-held.md) | `23cf8eb` |
| E-016 | 2026-12-25 | A home key that can copy itself is refused, both when it signs the rules and when it opens home. NEAR's answers are stand-ins | `pnpm test` (see `src/lib/set-up.test.ts`, `src/lib/home-proof.test.ts`) | `bc82815` |
| E-017 | 2026-12-25 | Notes between the computer and the phone can't be read or swapped without the code's secret, and both screens get the same check number | `pnpm test` (see `src/lib/pair.test.ts`) | `bc82815` |
| E-018 | 2026-12-25 | Home opens only for a key NEAR has on record as the wallet's owner, never for a wallet's ID | `pnpm test` (see `src/lib/home.test.ts`, `src/lib/home-proof.test.ts`) | `bc82815` |
| E-019 | 2026-12-25 | Through the live site, a Mac's home key made a wallet on NEAR's real service, an iPhone's own key paid $0.20 from it in 27 seconds, and "left today" went from $0.50 to $0.30 | [Capture](evidence/2026-12-25-a-real-phone.md) | `9ebe277` |
| E-020 | 2026-12-25 | A payment is sent once when Send is pressed again, when another tab is open, and after a reload | `pnpm test` (see `src/lib/take.test.ts`) | `0ab8293` |
| E-021 | 2026-12-25 | An address that BNB Chain shows was already paid is never offered again, even while NEAR's history calls it unpaid | `pnpm test` (see `src/lib/receive.test.ts`) | `0ab8293` |
| E-022 | 2026-12-25 | A payment from home signs rules for one amount to one address, the home key's signature is checked against the rules on screen, and the exact old limit is put back. NEAR's answers are stand-ins | `pnpm test` (see `src/lib/changes.test.ts`) | `4defe3d` |
| E-023 | 2026-12-25 | While home sends a payment, the phone is told only that it's paused, never the amount. NEAR's answers are stand-ins | `pnpm test` (see `src/app/api/no-balance.test.ts`) | `4defe3d` |
| E-024 | 2026-12-25 | A new phone's permission starts only after the old phone's has ended. NEAR's answers are stand-ins | `pnpm test` (see `src/lib/changes.test.ts`) | `4defe3d` |
| E-025 | 2026-12-25 | On NEAR's real service, with keys made in software: the limit was changed and put back, $0.25 left from home past a $0.22 limit, a second phone took the first one's place, and both were cancelled. NEAR's preview says the phone couldn't have sent to any other address meanwhile | [Capture](evidence/2026-12-25-from-home.md) | `ae99f73` and the steps added after it |
| E-026 | 2026-12-25 | On the live site and NEAR's real service, a Mac's home key sent a wallet's last $0.81 out in one payment, past its $0.50 daily limit. $0.80 arrived 27 seconds later and the wallet read 0 | [Capture](evidence/2026-12-25-everything-out.md) | `d75a9b8` |
| E-027 | 2026-12-25 | The public wallet's page knows an hourly limit and says when the next payment can go. A spare wallet opens only when the first can't be robbed honestly, never because its limit is used up. NEAR's answers are stand-ins | `pnpm test` (see `src/lib/today.test.ts`, `src/lib/demo.test.ts`) | `6d7614c` |
| E-028 | 2026-12-25 | On NEAR's real service, the public page took $0.10 from a wallet limited to $0.10 an hour, and a second $0.10 was refused with $0.40 of the day left and $0.91 in the wallet. $50 and $0.30 were refused too, no answer carried the balance, and the spare took over from a wallet holding $0.06. The page ran on our own computer | [Capture](evidence/2026-12-25-the-public-wallet.md) | `6d7614c` |
| E-029 | 2026-12-26 | NEAR's real service refused a higher limit signed by the phone's key, under the home key's name and under its own, and the rules stayed as they were | `pnpm live-test phone-limit`, [capture](evidence/2026-12-26-only-the-home-key.md) | `de7a305` |
| E-030 | 2026-12-26 | A visitor to the live site asked for $50 with $0.40 of the day left, and NEAR refused it | [The page, 06:51 UTC](images/refused.jpg) | `5af4102` |
