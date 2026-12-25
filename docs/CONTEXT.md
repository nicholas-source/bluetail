# Context

Verified facts about everything this project depends on, and how each was checked. Read before touching an integration.

## Services

| Name | Kind | Endpoint | Checked |
|---|---|---|---|
| NEAR Agent API | HTTP API, mainnet only, experimental beta | `https://api.agentsonintents.com` (`NEAR_INTENTS_AGENT_API_URL`) | `GET /v1/network` answered "operational" on 2026-12-25; accepts NEAR and passkey owners |
| NEAR transparency log | Public log of settled payments | `https://log.agentsonintents.com/` | Documented; not yet read by us |
| BNB Chain | EVM chain, ID 56 | BscScan for links | Public |
| Vercel | Hosting. Node 26 by default | | [Docs](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), 2026-12-25 |

## Pinned versions

| Package | Version | Why this one |
|---|---|---|
| `@near-intents-agent-api/sdk` | 0.9.8 | Latest. Server only: it needs Node 24 or later and carries the partner key |
| `next` / `react` | 16.5.3 / 19.3.1 | Latest. Read `node_modules/next/dist/docs/` before writing code |
| `typescript` | 6.0.3 | Newest that `typescript-eslint` accepts (`<6.1.0`). 7.x breaks the lint step |
| `vitest` | 5.1.2 | Latest |

## NEAR Agent API

Source: [docs.near-intents.org](https://docs.near-intents.org/integration/agent-api/overview) and the kit's README, read 2026-12-25. Nothing here has been exercised with a key yet.

**The parts, in our words**

| We say | NEAR says |
|---|---|
| Wallet | Agent |
| Home key | Owner (a passkey) |
| Phone key | Grant with a `public_key` credential |
| Limit | Policy, `limits.daily` and `limits.per_transaction` |
| Cancel the phone | `grant_revoke` |
| Lock everything | `agent_freeze` |

**The home key**

- A passkey must be ES256, verify the user, and be passed as an SPKI public key with its credential ID, `rp_id` and `origin`.
- It can never be changed or recovered. A lost home key means the rules can't be changed again.
- Creating the wallet and authorising the phone can share one signature: `agent_create` takes an optional `grant`.
- Signing windows: about 570 seconds for creating a wallet, about 270 for giving or cancelling a permission.
- Show the preview, the terms and the risk notice before the owner signs.

**The phone key**

- A P-256 key. Every request carries `X-Grant-Proof`: a signed token naming the permission, method, URL, exact body and idempotency key. It works once and lasts at most 5 minutes.
- `aud` is NEAR's URL and path, never ours. The signature is the raw 64 bytes (`r || s`).
- Because the exact body is signed, our server can pass a payment on or drop it, but can't change it.
- A permission lasts at most 365 days.

**The limit**

- One policy per wallet, shared by every key. A change needs one home-key signature over the whole policy, at most once every 10 minutes. Freezing is never delayed.
- Changing `limits`, `assets` or `actions` is written on NEAR's chain and takes effect once the policy reads `APPLIED` and `provider_policy_synced` is true.
- `limits.daily` is counted by the API and again by the wallet provider. A payment counts from when it is sent until 24 hours after it completes.
- **The API doesn't report how much of the limit is left.** Work it out from the history.
- A refusal over the limit is `policy_limit_exceeded` or `policy_transaction_limit_exceeded`. Nothing is recorded or charged.

**Payments**

- `POST /v1/agents/{agent_id}/withdraw` with `asset`, `chain`, `recipient` and `amount` (what leaves) or `amount_out` with `max_amount_in` (what arrives). The limit counts what leaves.
- USDT on BNB Chain: `nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near`, 18 decimals, chain `bsc`.
- One payment at a time per wallet; a second one is refused with `wallet_busy`.
- 1,000 wallet operations per rolling 24 hours, previews included.
- A payout of $0.10 to $20 was quoted at a flat $0.01 and about 13 seconds on the ordinary route (public quotes, 2026-12-25). The confidential route is untested.

**Money in**

- `POST /v1/agents/{agent_id}/deposit` needs no permission. Without an amount, the address stays open for 3 days. At most 100 addresses a day.
- A failed deposit goes back to the wallet's own balance, never to the sender.

**Receipts**

- A settled payment gets a receipt anyone can check without a key. It names no payer. NEAR keeps its terms for 90 days, so save each one we cite.

## Traps

- **Refusals can carry the balance.** `insufficient_balance` includes `available_amount`, and so does a preview's warning. Never pass either to the phone.
- **Raising the limit raises it for the phone as well,** and it can't be lowered again for 10 minutes.
- **The dollar budget resets at a fixed time,** so up to twice the cap can go within minutes. Don't use it.
- **Losing both keys loses the money.** So does deleting a wallet that still holds something.
- **NEAR refuses connections from some countries** before the page loads: Cuba, Iran, North Korea, Syria and parts of Ukraine. A longer list applies to the whole service ([Restricted Jurisdictions](https://docs.near-intents.org/security-compliance/restricted-jurisdictions)).

## Still to test

Each needs the partner key and a few dollars of USDT.

1. Does a payout from the confidential balance reach a new BNB Chain address, how long does it take, and what does it cost?
2. Is a request over the daily limit refused, and what exactly comes back?
3. What does BscScan show for the payout? Does anything lead back to the wallet?
4. Does a deposit's public status name the wallet it was credited to? If so, can someone add up the deposits?
5. Does a payment signed by a key made in the browser pass? On an iPhone and on an Android phone?
6. Which devices offer a passkey that doesn't sync?

## Environment

Names and purposes only.

| Variable | Purpose | Where it comes from |
|---|---|---|
| `NEAR_INTENTS_AGENT_API_KEY` | NEAR partner key. Server only | [Partner portal](https://partners.near-intents.org/) |
| `NEAR_INTENTS_AGENT_API_URL` | Optional. NEAR's API address, if it ever changes | Defaults to `https://api.agentsonintents.com` |
