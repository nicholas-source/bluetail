# Context

Verified facts about everything this project depends on, and how each was checked. Read before touching an integration.

## Services

| Name | Kind | Endpoint | Checked |
|---|---|---|---|
| NEAR Agent API | HTTP API, mainnet only, experimental beta | `https://api.agentsonintents.com` (`NEAR_INTENTS_AGENT_API_URL`) | `GET /v1/network` answered "operational" on 2026-12-25; accepts NEAR and passkey owners |
| NEAR transparency log | Public log of settled payments | `https://log.agentsonintents.com/checkpoint` | Its signed head read and checked against NEAR's published witness key, 2026-12-25 |
| BNB Chain | EVM chain, ID 56 | `https://bsc-dataseed.bnbchain.org` (`BNB_CHAIN_URL`); BscScan for links | Answers two questions in one request, 2026-12-25. `bsc-dataseed-public.bnbchain.org` refuses both |
| Vercel | Hosting. Node 26 by default | | [Docs](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), 2026-12-25 |

## Pinned versions

| Package | Version | Why this one |
|---|---|---|
| `@near-intents-agent-api/sdk` | 0.9.8 | Latest. Server only: it needs Node 24 or later and carries the partner key |
| `next` / `react` | 16.5.3 / 19.3.1 | Latest. Read `node_modules/next/dist/docs/` before writing code |
| `typescript` | 6.0.3 | Newest that `typescript-eslint` accepts (`<6.1.0`). 7.x breaks the lint step |
| `vitest` | 5.1.2 | Latest |
| `eslint` | 10.17.0 | Latest. Three plugins that `eslint-config-next` brings still name 9 as their newest, so pnpm warns. It works: it was tried on a file with known mistakes |

## NEAR Agent API

Source: [docs.near-intents.org](https://docs.near-intents.org/integration/agent-api/overview) and the kit's README, read 2026-12-25. Our partner key works: it read our quota that day. No wallet, limit or payment has been tried on the real service yet.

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
- **It is tied to one web address for good** (`origin` and `rp_id`, HTTPS only). Move the site to another domain and every home key made on the old one stops working. The address has to be final before the first real wallet.
- Creating the wallet and authorising the phone can share one signature: `agent_create` takes an optional `grant`.
- Whether a passkey can copy itself is bit `0x08` of byte 32 of its authenticator data. It's there when the key is made and in every signature, so both are checked (seen in Chrome 2026-12-25, with its test authenticator).
- NEAR keeps no list of owners we can search by key, so each wallet carries a fingerprint of its home key's name in `external_user_id` (`nameFor` in `src/lib/set-up.ts`).
- Signing windows: about 570 seconds for creating a wallet, about 270 for giving or cancelling a permission.
- Show the preview, the terms and the risk notice before the owner signs.

**The phone key**

- A P-256 key. Every request carries `X-Grant-Proof`: a signed token naming the permission, method, URL, exact body and idempotency key. It works once and lasts at most 5 minutes.
- `aud` is NEAR's URL and path, never ours. The signature is the raw 64 bytes (`r || s`).
- A signature has two valid forms and browsers give either at random. NEAR's kit only makes the lower one, so `src/lib/phone-key.ts` always sends that. NEAR's service took both on 2026-12-25 (`pnpm live-test forge`); its library refuses the other, so we keep to the lower.
- Because the exact body is signed, our server can pass a payment on or drop it, but can't change it.
- A permission lasts at most 365 days.
- The home key can cancel a phone with one signature. So can our server, with the partner key alone (`revokeGrant`): it can always stop a phone, and can never allow one.

**The limit**

- One policy per wallet, shared by every key. A change needs one home-key signature over the whole policy, at most once every 10 minutes. Freezing is never delayed.
- Changing `limits`, `assets` or `actions` is written on NEAR's chain and takes effect once the policy reads `APPLIED` and `provider_policy_synced` is true.
- `limits.daily` is counted by the API and again by the wallet provider. A payment counts from when it is sent until 24 hours after it completes.
- **The API doesn't report how much of the limit is left.** Work it out from the history.
- A refusal over the limit is `policy_limit_exceeded` or `policy_transaction_limit_exceeded`. Nothing is recorded or charged.

**What counts as used** (from NEAR's [policies page](https://docs.near-intents.org/integration/agent-api/policies-and-limits), read 2026-12-25): pending and uncertain payments count until their outcome is known, a completed one counts for 24 hours after it completes, and one that provably never ran stops counting. NEAR also calls a partial failure FAILED, so `src/lib/today.ts` only stops counting one that was never handed over (`dispatch_committed_at` is empty) or carries `never_executed` or `never_submitted`. Those two flags are in the guide but not in the schema, so their real shape is unverified. We read two days of history, so a payment stuck for longer would be missed.

**Payments**

- `POST /v1/agents/{agent_id}/withdraw` with `asset`, `chain`, `recipient` and `amount` (what leaves) or `amount_out` with `max_amount_in` (what arrives). The limit counts what leaves.
- USDT on BNB Chain: `nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near`, 18 decimals, chain `bsc`.
- One payment at a time per wallet; a second one is refused with `wallet_busy`. That refusal is remembered under its key, so trying again needs a new one.
- **If the answer is lost, send the same payment again with the same idempotency key** and a new signature. NEAR runs it once. Save the key before sending. `GET /v1/agents/{agent_id}/operations?idempotency_key=…` finds a payment by its key with the partner key alone, but finding nothing proves nothing, and neither does a refusal of the repeat.
- **Never repeat a payment under another permission.** The key belongs to the permission, so NEAR would run it a second time.
- What arrives is `amount_out`, and it's less than `amount`: the fee comes out of it. NEAR gives it once the payment has succeeded.
- `NEEDS_REVIEW` means NEAR has stopped following the payment and says to stop asking. We call it "Unclear", never safe.
- 1,000 wallet operations per rolling 24 hours, previews included.
- A payout of $0.10 to $20 was quoted at a flat $0.01 and about 13 seconds on the ordinary route (public quotes, 2026-12-25). The confidential route is untested.

**Money in**

- `POST /v1/agents/{agent_id}/deposit` needs no permission. Without an amount, the address stays open for 3 days. At most 100 addresses a day.
- Each address is for one payment. An unpaid one shows in the history only with `include_unpaid=true`, so the app reuses it instead of asking for another.
- **NEAR's history can call a paid address unpaid for minutes** (seen 2026-12-25: 1.01 USDT could already be spent while the deposit still said `PENDING_DEPOSIT`). BNB Chain knows at once: a used address holds USDT or has sent something on, so `src/lib/chain.ts` asks it before an address is offered again.
- A failed deposit goes back to the wallet's own balance, never to the sender.

**Receipts**

- A settled payment gets a receipt anyone can check without a key. It names no payer. NEAR keeps its terms for 90 days, so save each one we cite.

### Changing things after set-up

From NEAR's real answers on 2026-12-25 ([capture](evidence/2026-12-25-from-home.md)).

- New rules (`policy_update`) replace all the old ones and name the revision they were based on. A change of `limits` is written on NEAR's chain. A change of `destinations` alone isn't: it's signed as a message, and we never use that path.
- What the home key signs for new rules commits to `sha256` of the sorted JSON `{domain: "near-intents-agent-api.policy.v1", tenantId, agentId, revision, policy}`, found as `agent_policy_hash` inside the request. The kit checks this for a new wallet only, so `src/lib/changes.ts` does it for changes.
- NEAR's own summary of the rules doesn't mention amounts. Our screen has to.
- Rules nobody signed don't block the next ones, though the docs suggest they might (`policy_reconciliation_required`).
- The docs give two waits between changes: 10 minutes in one place and 5 in another. The real wait was 5 each time. Making a wallet doesn't leave one behind hours later. We read `cooldowns.policy_change_available_at` and never assume one.
- `GET …/policy/history` returns every signed version in full, so the limit to put back needs no database of ours.
- New rules were in force 4 to 6 seconds after signing, and a new permission after 1.
- Ending a permission needs only the partner key and took 0.8 seconds. The next request with it gets `401 grant_proof_invalid`.
- A preview (`dry: true`) moves nothing and lists every rule a real payment would break, in `warnings`.
- From the docs, not seen: a payment NEAR has let go can't be called back, and new ones get `policy_not_ready` while rules are being put in force.

## Traps

- **A status question can hang.** NEAR's long poll once gave no answer for 65 seconds, though the payment had arrived. Drop it after 15 and ask again.
- **A cancelled phone gets `grant_proof_invalid`,** the same code as a bad signature. `whyNot` in `src/lib/near.ts` asks NEAR which it was.
- **Previews count towards the wallet's 1,000 daily operations.** The demo phone's key is public, so the relay carries only a plain payment (`isPayment` in `src/lib/near.ts`).
- **1Click's public status names the account a deposit was credited to,** by NEAR's own account. Someone who knows an address you topped up may be able to follow it to your wallet. Question 4 below settles how much shows.
- **Refusals can carry the balance.** `insufficient_balance` includes `available_amount`, and so does a preview's warning. Never pass either to the phone.
- **Raising the limit raises it for the phone as well,** and it can't be lowered again for 5 to 10 minutes. That's why a payment from home names its address (D-023).
- **The dollar budget resets at a fixed time,** so up to twice the cap can go within minutes. Don't use it.
- **The deposit and the payout are public on BNB Chain.** Only what happens between them is confidential. Someone who sees both can often pair them by time and amount, so never claim that payments are hidden ([NEAR's own warning](https://docs.near-intents.org/llms-full.txt), "confidentiality covers the swap, not the deposit and payout").
- **Losing both keys loses the money.** So does deleting a wallet that still holds something.
- **NEAR refuses connections from some countries** before the page loads: Cuba, Iran, North Korea, Syria and parts of Ukraine. A longer list applies to the whole service ([Restricted Jurisdictions](https://docs.near-intents.org/security-compliance/restricted-jurisdictions)).

- **A code scanned while the phone's page is open only changes what's after the `#`,** and the page doesn't load again. It has to listen for that.
- **Notes between a computer and a phone live in Vercel's Runtime Cache,** which each region keeps to itself. The app runs in one region; running it in more would lose notes.
- **A plain wall shows every step of 8-bit colour.** The pictures in `public/inside` and `public/coin` are 10-bit AVIF.

## Still to test

Each needs the partner key and a few dollars of USDT. `pnpm live-test` runs them one step at a time (steps are listed at the top of `scripts/live-test/run.ts`). Every step but `cancel-phone` has run on the real service (2026-12-25).

1. Answered 2026-12-25: a payout from the confidential balance arrives on BNB Chain in 27 to 35 seconds and costs about $0.01 ([capture](evidence/2026-12-25-the-limit-held.md)). A preview refuses the burn address ending in `dEaD` as `invalid_address`.
2. Answered 2026-12-25: over the limit for one payment gives `403 policy_transaction_limit_exceeded`, even from an empty wallet. Over the day gives `403 policy_limit_exceeded`. Neither names an amount.
3. Answered 2026-12-25: BscScan shows NEAR's Omni Bridge contract paying the recipient, and nothing that names the wallet.
4. Partly answered 2026-12-25: 1Click's public status said "not found" for our deposit address minutes after it was used. NEAR's public chain credits the deposit to a one-time account. Ask 1Click again after a day.
5. Does a payment signed by a key made in the browser pass? On an iPhone and on an Android phone?
6. Which devices offer a passkey that doesn't sync?
7. Answered 2026-12-25: a cancelled phone gets `401 grant_proof_invalid` ([capture](evidence/2026-12-25-from-home.md)).
8. Where are NEAR's Owner Terms and OutLayer's terms? NEAR's kit says an owner must see both before signing, and that we keep proof they accepted. Looked again 2026-12-27: the docs, near-intents.org, near.com and outlayer.ai show neither (`outlayer.ai/terms` is their home page). Until NEAR says where they are, set-up can't open (D-035).

## Environment

Names and purposes only.

| Variable | Purpose | Where it comes from |
|---|---|---|
| `NEAR_INTENTS_AGENT_API_KEY` | NEAR partner key. Server only | [Partner portal](https://partners.near-intents.org/) |
| `DEMO_WALLET_ID`, `DEMO_GRANT_ID`, `DEMO_PHONE_KEY`, `DEMO_RECIPIENT` | The public wallet. All four or none | `pnpm live-test demo` writes them, except the address, which is ours to choose |
| `DEMO_SPARE_WALLET_ID`, `DEMO_SPARE_GRANT_ID`, `DEMO_SPARE_PHONE_KEY` | Optional. A second public wallet that opens by itself when the first can't be robbed honestly (D-024). All three or none | `pnpm live-test demo`, run for the second wallet |
| `OWN_WALLETS` | `open` lets people set up their own wallet, once there are terms to show. Anything else keeps it closed (D-021, D-035) | Us |
| `OWNER_TERMS_URL`, `OUTLAYER_TERMS_URL`, `TERMS_AS_OF` | The two sets of terms an owner accepts by signing, and the day we last read them. All three or set-up stays closed | NEAR |
| `NEAR_INTENTS_AGENT_API_URL` | Optional. NEAR's API address, if it ever changes | Defaults to `https://api.agentsonintents.com` |
| `BNB_CHAIN_URL` | Optional. Where BNB Chain is read from | Defaults to `https://bsc-dataseed.bnbchain.org` |
