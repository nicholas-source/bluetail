# Bluetail

**Whoever takes your phone gets today’s limit, and can’t see the rest.**

A USDT wallet for BNB Chain, built on NEAR confidential intents. It's for people who keep their savings on the phone they carry. The phone can send a small amount each day. The key that changes that stays at home, and the phone is never told how much is there.

**Status:** in development. [The public page](https://bluetail-wallet.vercel.app) is open, with a real wallet behind it. Before it opened we robbed that wallet once: the page took $0.10, and NEAR refused the next $0.10 for the hour ([what happened](docs/evidence/2026-12-25-the-public-wallet.md)). On NEAR's real service, a test wallet holding 0.51 USDT with a $0.20 daily limit paid out $0.10 twice and refused the third, with money still in it ([what happened](docs/evidence/2026-12-25-the-limit-held.md)). It also refuses any payment changed after signing ([what came back](docs/evidence/2026-12-25-refusals.md)). Those keys were made in software. Since then a Mac's home key has set up a wallet through the live site, and an iPhone has paid from it ([the first payment](docs/evidence/2026-12-25-a-real-phone.md)). No Android phone has tried it, and set-up isn't open to the public. From home you can now cancel a phone, change the limit, let in a new phone and send any amount out; all four have worked on NEAR's real service with keys made in software, including a $0.25 payment while the limit was $0.22 ([what happened](docs/evidence/2026-12-25-from-home.md)). On the live site, a wallet’s owner has used Send at home to move out the last $0.81, past a $0.50 limit ([what happened](docs/evidence/2026-12-25-everything-out.md)). The other three have buttons that have only been tried against a stand-in for NEAR. Nothing has been audited.

[Every claim, and whether it's proven yet](docs/EVIDENCE.md)

## Try to rob it

The public page hands you someone's unlocked phone. You ask for $50, $0.30 or $0.10 and see what NEAR allows, then open the page the phone never showed you. The demo phone's key is public on purpose: your own browser signs with it, so a refusal comes from NEAR and not from us.

That wallet can lose at most $0.10 an hour and $0.50 a day. If it runs low, a spare opens in its place.

## How a payment travels

```
phone signs  >  our server adds its partner key  >  NEAR checks the signature and the limit  >  BNB Chain
```

1. The home key signs the rules: USDT only, sending only, a cap on the day and on each payment. [`limit.ts`](src/lib/limit.ts)
2. The phone signs every payment with a key that can't be exported. The signature covers the exact amount and address, works once and lasts a minute. [`phone-key.ts`](src/lib/phone-key.ts)
3. Our server passes on the same bytes and adds only its partner key. It holds nothing that can spend. [`near.ts`](src/lib/near.ts)
4. NEAR checks the limit and pays out on BNB Chain. We say "Arrived" only when NEAR says it did. [`payment.ts`](src/lib/payment.ts)

## Why not two wallets?

With two ordinary wallets, every top-up on BNB Chain points from the small one back to the savings. Bluetail has no second wallet: the phone pays from the same confidential balance the savings sit in. On BscScan, [our two test payments](docs/evidence/2026-12-25-the-limit-held.md) come out of a bridge contract many people are paid from, and neither names the wallet or the address its money came in through.

The other usual answers fail too. Anyone can read what a contract holds, and a limit kept only in our app would mean trusting our server.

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
