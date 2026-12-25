# The limit held with real money, 2026-12-25

The same test wallet as [the refusals](2026-12-25-refusals.md), now holding 0.51 USDT on NEAR's real service. Its rules: $0.20 a day, $0.10 a payment. The home key and the phone key were made in software on a laptop, not on a phone.

`pnpm live-test rob 0x…`, then `pay`, `receipts` and `look`. Times are UTC.

| Sent | Asked for | In the wallet | NEAR's answer |
|---|---|---|---|
| 17:39:54 | $50 | $0.51 | Refused: `policy_transaction_limit_exceeded` |
| 17:39:55 | $0.30 | $0.51 | Refused: `policy_transaction_limit_exceeded` |
| 17:39:56 | $0.10 | $0.51 | [Paid](https://bscscan.com/tx/0x4f512eb15918bac7223dc2873b357ffde9cc7c215efe5397f3bacd45001c34cb), about 35 seconds. $0.08999 arrived |
| 17:43:47 | $0.10 | $0.41 | [Paid](https://bscscan.com/tx/0xdc42c0e3825e7b9f167df915d8fdca06819f686e047dbda06b7d34fe594b1ec5), 27 seconds. $0.08999 arrived |
| 17:44:15 | $0.10 | $0.31 | Refused: `policy_limit_exceeded` |

The $0.30 and the last $0.10 were there to send. Only the limit stopped them. No refusal named a balance.

Afterwards the app's own "left today" read $0.00 of $0.20 from the same wallet.

NEAR's signed public log holds a receipt for the deposit and both payments (entries 21093, 21100 and 21107), and all three check out.

## What a stranger can see

- **On BNB Chain,** both payments come out of [one contract](https://bscscan.com/address/0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720), NEAR's Omni Bridge. In the 9,000 blocks we looked at, it made 123 USDT payments to 114 addresses. Neither of our transactions names the wallet, its account or the address its money came in through. The only readable text in them is `omni-relayer.bridge.near`.
- **The deposit** went into that same contract. On NEAR's public chain it was credited to a one-time account, not to the wallet's.
- **The wallet's account** shows a public balance of 0 on NEAR Intents, while it held 0.31 USDT.
- **1Click's public status** answered "not found" for the deposit address, within a quarter of an hour of the deposit.

## What this doesn't show

- Deposits and payments are public, each on its own. Someone can pair them by time and amount.
- In this test one address paid the money in and got the payments out, so here the two ends are easy to match. The payments still don't say where they came from.
- NEAR's public chain does record that the wallet's account exists and when its rules changed. The rules themselves are encrypted there.
- NEAR's operators, and our server, see everything.

## What went wrong

One question about the first payment got no answer for 65 seconds, and the test stopped. The payment had arrived. The app and the test now drop a question after 15 seconds and ask again.
