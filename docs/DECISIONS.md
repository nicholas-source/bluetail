# Decisions

Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build a USDT wallet that limits what a thief can take from your phone · 2026-12-25 · accepted

**Context:** People keep savings in wallets on phones that can be taken by force. The phone shows the whole balance and can send all of it.
**Decision:** Build a wallet for USDT on BNB Chain where the phone can send a small amount a day, and the rest is hidden and out of its reach. It is built on NEAR confidential intents.
**Alternatives:** The same product on a testnet with encrypted contracts: it could also delay a raised limit, but no real money would move. Kept as the fallback.
**Consequences:** Everything depends on NEAR's Agent API, which is an experimental mainnet beta behind a partner key. If there is no key by 30 December, or the live test fails by 31 December, the fallback takes over.

## D-002 · The name is Bluetail, and the claim is one sentence · 2026-12-25 · accepted

**Context:** The claim has to survive a sceptic and be the same everywhere.
**Decision:** "Whoever takes your phone gets today’s limit, and can’t see what’s left." The name comes from blue-tailed skinks: the bright tail draws the attack, comes off, and the body gets away.
**Alternatives:** Stayput and Shishi were also free. Neither carries the mechanism.
**Consequences:** The claim is about money, never safety. Copy may say a tail "grows back", never "grows back blue": regrown tails are often duller. Name and claim live only in `src/lib/site.json`.
**Evidence:** Bateman, Fleming and Rolek (2014), ["Bite me: Blue tails as a 'risky-decoy' defense tactic for lizards"](https://espace.curtin.edu.au/handle/20.500.11937/36855)

## D-003 · One Next.js app, no wallet connection · 2026-12-25 · accepted

**Context:** The product needs a home screen, a phone screen, a public page and a small server that holds NEAR's partner key.
**Decision:** One Next.js app on Vercel. The browser's own key features do the signing: a passkey at home, a key made on the phone. No browser wallet, no seed phrase, no contract of our own.
**Alternatives:** A native app would protect the phone key better, but nobody can open one from a link, and an app store review is outside our control.
**Consequences:** The phone key lives in the browser's storage. It can't be exported, but clearing the site's data deletes it, so the home key must always be able to set up a new phone.

## D-004 · The daily limit is counted in USDT, not dollars · 2026-12-25 · accepted

**Context:** NEAR offers two daily limits: a dollar budget and a limit per asset.
**Decision:** Use the limit per asset (`limits.daily`).
**Alternatives:** The dollar budget resets at a fixed time, so a thief who waits for the reset can take two days' money within minutes. It also needs a live price. It is checked by one layer; the per-asset limit is checked by two.
**Consequences:** The API doesn't report how much of the limit is left, so the app works it out from the payment history. Each payment counts for 24 hours after it completes.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"

## D-005 · The home key never lives on the phone, and synced passkeys are refused · 2026-12-25 · accepted

**Context:** One signature from the home key can change the rules at once. If that key is on the phone, the limit means nothing. A passkey made on a laptop can also appear on the phone when it syncs through iCloud or Google.
**Decision:** At set-up, read the passkey's "backup eligible" flag and refuse any passkey that can sync. Say why, and what to use instead.
**Alternatives:** A warning only. Rejected: the claim would be false for anyone who ignored it.
**Consequences:** Some people will need a security key or a computer that keeps passkeys on the device. A visitor without one gets a trial wallet, clearly labelled as not protected.

## D-006 · The phone is told one plain refusal, and never the total · 2026-12-25 · accepted

**Context:** NEAR's refusals say why, and some include the exact balance: `insufficient_balance` carries the amount available, and so does a preview.
**Decision:** The server answers a failed payment in one of six plain words (`src/lib/refusal.ts`). "Over the limit" and "not enough money" get the same word, so asking for more never measures the balance. No amount, no wording from NEAR and no list of deposits is ever passed on.
**Alternatives:** Passing on NEAR's errors, which are clearer for debugging. They go to the server's log instead, without amounts.
**Consequences:** Tests must fail if a balance field ever reaches a phone response.

## D-007 · The demo phone's key is public on purpose · 2026-12-25 · accepted

**Context:** A visitor should be able to test the claim, not just read it.
**Decision:** The public page hands every visitor the demo phone's real key. Payments are signed in the visitor's browser, exactly as on a real phone. NEAR refuses anything over the limit.
**Alternatives:** Signing on our server. Rejected: a refusal could then be ours, not NEAR's.
**Consequences:** The most the demo can ever cost is its own daily limit. The key is served by the app, never committed. The home key for the demo wallet stays offline.

## D-008 · USDT on BNB Chain, one phone, nothing else · 2026-12-25 · accepted

**Context:** The first version should do one thing completely.
**Decision:** One asset, one chain, one phone per wallet. Send, receive, set the limit, cancel the phone.
**Alternatives:** More tokens would mean a limit in dollars, which D-004 rejects. Several phones would share one limit, which makes "today's limit" harder to explain.
**Consequences:** Anything else needs a new decision.

## D-009 · Raising the limit raises it for the phone too, so the home screen says so · 2026-12-25 · accepted

**Context:** NEAR gives a wallet one policy, shared by every key, and allows one change every 10 minutes. A large payment from home needs the limit raised, and while it is raised the phone could send that much as well.
**Decision:** For a large payment or to move everything out, the home screen cancels the phone's permission first, raises the limit, pays, then sets both back. Each step says what it does.
**Alternatives:** A second wallet for savings. Rejected: it brings back the two-wallet trail this product removes.
**Consequences:** A large payment takes several signatures at home. That is slower on purpose, and the screen shows which step comes next.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"

## D-010 · A free Vercel address, chosen before the first wallet · 2026-12-25 · accepted

**Context:** A home key is tied to one web address for good. The first version won't use a bought domain.
**Decision:** The site lives at a free address on Vercel. First choice: `bluetail-wallet.vercel.app`, which nobody was using on 2026-12-25. It counts as ours only once the project exists and answers there.
**Alternatives:** A bought domain. It would outlive a change of host, but costs money every year from the first day.
**Consequences:** Moving to another address later means new home keys and new wallets. `vercel.app` is on the Public Suffix List, so a passkey made on our address can't be used by another site on Vercel.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"
