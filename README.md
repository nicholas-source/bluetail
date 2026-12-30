# Bluetail

**Whoever takes your phone gets today’s limit, and can’t see the rest.**

A USDT wallet for BNB Chain, built on NEAR confidential intents. The phone can send a small amount each day. The key that changes that stays at home, and the phone is never told how much is there.

**[Try to rob it](https://bluetail-wallet.vercel.app).** You're holding someone's unlocked phone, with real USDT behind it. Ask for $5 and NEAR refuses, though the $5 is there. Then open the page the phone never showed you.

**[Watch the film](https://youtu.be/WHBbL6ihaRs)** (2:57). Every payment in it was made with real USDT.

[![The page after asking for $5. Left today: $0.50 of a $0.50 limit. "Refused. NEAR won’t let this phone send $5 today. Nothing moved." In the picture, a gold coin has stopped inside a doorway.](docs/images/refused.jpg)](https://bluetail-wallet.vercel.app)

_The live site on 27 December 2026, just after NEAR refused $5. The wallet held $9.91._

## The track's three criteria, answered

Built for the BNB Privacy Hackathon, NEAR Intents track (Confidential Intents), as an entry in confidential payments. The criteria are quoted from [the event page](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).

**Originality:** _"Use confidential intents in a distinctly new way and explain what the design adds."_
Confidential balances usually hide money from strangers online. This one hides it from the phone in your own hand, and NEAR holds that phone to a daily limit it can't raise. Proof: [we signed a $50 limit with the phone's key, and NEAR refused it](docs/evidence/2026-12-26-only-the-home-key.md). More: [what's new about it](#whats-new-about-it).

**Real-world applicability:** _"Identify the target user and show how confidentiality solves a real problem."_
It's for people who keep their savings in USDT, on the phone they carry. An unlocked wallet shows everything and can send everything. Here the phone never learns the balance, so it can't show a thief what else is there. Proof: [NEAR refused $5 that was in the wallet, and the refusal didn't say it was there](docs/evidence/2026-12-27-five-dollars-that-were-there.md). More: [who it's for](#who-its-for).

**Production readiness:** _"Show a working flow and explain what is ready to use today."_
The flow runs on mainnet with real USDT: a home key made a wallet, an iPhone paid from it, and the owner cancelled that phone from home. Anyone can try the public wallet now, with nothing to install. You can't make your own wallet yet, and nobody has audited it. Proof: [the first payment from a real phone](docs/evidence/2026-12-25-a-real-phone.md). More: [what works today, and what doesn't yet](#what-works-today).

## Check it yourself

| What we say | How to check |
|---|---|
| Whoever has the phone gets today's limit, and no more | Ask [the live page](https://bluetail-wallet.vercel.app) for $5, and NEAR refuses. The page at home then shows that the money was there. Ask for $0.10, and it arrives on BNB Chain. [What happened when we did](docs/evidence/2026-12-27-five-dollars-that-were-there.md) |
| They can't see the rest | Run `pnpm test`, which needs no key. [One test](src/app/api/no-balance.test.ts) puts the balance in every answer NEAR gives, and fails if any of it reaches a phone |
| They can't raise the limit | [We signed a $50 limit with the phone's key](docs/evidence/2026-12-26-only-the-home-key.md), and NEAR refused it |
| A payment doesn't lead back to the savings | [Two real payments on BNB Chain](docs/evidence/2026-12-25-the-limit-held.md), and what they show |

The demo phone's key is public on purpose. Your own browser signs with it, so a refusal comes from NEAR and not from us. That wallet gives up $0.10 an hour and $0.50 a day at most, and a spare opens if it runs low.

[Every claim and its proof](docs/EVIDENCE.md), including what isn't proven yet.

## Who it's for

People who keep their savings in USDT, on the phone they carry.

Keeping money off that phone is already a habit. An estimated three in ten Brazilians keep a cheap second phone, known as the robber's phone, _celular do ladrão_ ([AFP, September 2026](https://www.taipeitimes.com/News/world/archives/2026/09/30/2003865144)). [A Datafolha survey](https://www.bandab.com.br/nacional/3-em-cada-10-brasileiros-deixam-em-casa-o-celular-com-aplicativo-de-banco-aponta-datafolha/) found in 2024 that three in ten people with bank apps leave that phone at home, or somewhere else safe. A software developer in Rio told AFP he does both, since robbers drained his bank apps.

It happens with crypto too. In London, a mugger made someone unlock their phone with a fingerprint and took £28,700, some of it in crypto ([The Block, May 2022](https://www.theblock.co/news/regulation/2022-05-08-crypto-muggers-in-london-target-digital-investors-by-taking-phones-report-145696)).

Banks give the same advice. The head of South Africa's banking risk centre tells people to keep less in the account they use every day, keep larger sums where withdrawals are restricted, and set daily limits on transfers ([SABRIC, 2026](https://www.sabric.co.za/hijackers-force-banking-app-transfers-in-rising-crime-trend/)). A wallet on BNB Chain has no bank to do that for it. It shows everything, and can send everything. With Bluetail the owner sets the limit at home, and NEAR holds the phone to it.

Hiding the rest behind [a second PIN](https://www.ledger.com/academy/passphrase-an-advanced-security-feature) isn't enough: the owner knows the PIN, and can be made to use it. A Bluetail phone can't show the rest, even for its owner. That takes the home key, and it stays at home.

## What's new about it

Confidential balances usually hide money from strangers online. This one hides it from the phone in your own hand. It takes three things from NEAR, and falls apart without any one of them:

1. **The balance is confidential.** Anyone can look up what a wallet or a contract on BNB Chain holds, so keeping it off the phone wouldn't be enough.
2. **NEAR checks the limit, against the phone's own key.** The "no" comes from NEAR, not from our app or our server.
3. **Payments come out of a bridge that pays many people.** So a payment doesn't lead back to the savings.

### Why not two wallets?

With two ordinary wallets, every top-up on BNB Chain points from the small one back to the savings. Bluetail has no second wallet: the phone pays from the same confidential balance the savings sit in. On BscScan, [our two test payments](docs/evidence/2026-12-25-the-limit-held.md) come out of the bridge, and neither names the wallet or the address its money came in through.

## What works today

On the live site, with real USDT:

- Anyone can try to rob [the public wallet](https://bluetail-wallet.vercel.app).
- A Mac's home key made a wallet, and an iPhone paid from it ([the first payment](docs/evidence/2026-12-25-a-real-phone.md)).
- From home, the owner sent out the last $0.81, past a $0.50 limit ([what happened](docs/evidence/2026-12-25-everything-out.md)).
- From home, the owner cancelled an iPhone, and its Send button went away by itself ([both screens](docs/evidence/2026-12-27-cancelled-from-home.md)).

On NEAR's real service, so far with test keys made in software:

- From home: change a phone's limit, or let a new phone take its place ([what happened](docs/evidence/2026-12-25-from-home.md)).
- NEAR refuses a payment that was changed after signing, or signed by another key ([what came back](docs/evidence/2026-12-25-refusals.md)).

Not yet:

- You can't make your own wallet. Set-up works, and it stays closed until we can show owners the terms they'd be signing ([why](docs/DECISIONS.md)).
- No Android phone has tried it.
- Nobody has audited it.

## How a payment travels

```
phone signs  >  our server adds its partner key  >  NEAR checks the signature and the limit  >  BNB Chain
```

1. The home key signs the rules: USDT only, sending only, a cap on the day and on each payment. [`limit.ts`](src/lib/limit.ts)
2. The phone signs every payment with a key that can't be exported. The signature covers the exact amount and address, works once and lasts a minute. [`phone-key.ts`](src/lib/phone-key.ts)
3. Our server passes on the same bytes and adds only its partner key. It holds nothing that can spend. [`near.ts`](src/lib/near.ts)
4. NEAR checks the limit and pays out on BNB Chain. We say "Arrived" only when NEAR says it did. [`payment.ts`](src/lib/payment.ts)

## What the phone never learns

The balance, the deposits, and why a payment was refused. "Over the limit" and "not enough money" get [the same answer](src/lib/refusal.ts), so a refusal never gives an amount away. [`no-balance.test.ts`](src/app/api/no-balance.test.ts) feeds the app answers from NEAR with the balance in every one, and fails if any of it reaches a phone.

Break the code yourself, run `pnpm test`, and see what fails:

| Change this | This fails |
|---|---|
| Give "not enough money" its own answer in `src/lib/refusal.ts` | `refusal.test.ts`, `near.test.ts`, `no-balance.test.ts` |
| Reformat a payment before passing it on in `src/lib/near.ts` | `near.test.ts` |
| Let the phone's key be exported in `src/lib/phone-key.ts` | `phone-key.test.ts` |
| Allow a second way to move money in `src/lib/limit.ts` | `limit.test.ts` |

## Limits

- **It limits money, not danger.** Someone who keeps the phone gets the limit again each day until you cancel it from home. If they can take you to the home key, it doesn't help.
- **Our server and NEAR's operators can see your balance.**
- **Deposits and payouts are public on BNB Chain.** Someone who sees both can often pair them by time and amount, and someone who knows an address you topped up may be able to find the account it paid into.
- **Another app can give you away.** An exchange app on the same phone may still list what you sent to Bluetail.
- **A lost home key can't be recovered,** and the rules can't change again. Lose the phone's key too, and the money is gone.
- **NEAR's Agent API is an experimental beta.** Its documentation says you may lose what you put in it.

## Run it

You need Node 26 and pnpm.

```bash
pnpm install
pnpm test    # needs no key: NEAR's answers are stand-ins
pnpm dev     # http://localhost:3000
```

It starts without any keys and says "Not open yet". To connect a wallet, copy `.env.example` to `.env.local` and fill in a [NEAR partner key](https://partners.near-intents.org/) and the four `DEMO_` values. The steps that make a wallet are at the top of [`run.ts`](scripts/live-test/run.ts), and they spend real USDT.

`pnpm gate` runs the linter, the type checker, the tests and the build.

More: [why it's built this way](docs/DECISIONS.md) · [facts about the services it depends on](docs/CONTEXT.md)
