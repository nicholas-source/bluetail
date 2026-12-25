# The public wallet, robbed once, 2026-12-25

The wallet that will stand behind the public page, on NEAR's real service, with real USDT. Its limits are $0.10 a payment, $0.10 an hour and $0.50 a day. The page ran on our own computer, and a browser pressed the buttons as a visitor would. Times are UTC.

| When | What happened | NEAR's answer |
|---|---|---|
| 23:37 | Two wallets were made with these limits, the second one a spare | In force |
| 23:37 | Each was asked for $50 | `403 policy_transaction_limit_exceeded` |
| by 23:45 | 1.01 USDT came in to the first and 0.51 to the spare | Deposits `SUCCESS` |
| 23:46 | The page asked for $50 and for $0.30, with $1.01 in the wallet | Refused, both |
| 23:46 | With a wallet of $0.06 put in the first one's place, the page opened the spare | |
| 23:50:51 | The page took $0.10 | [Paid](https://bscscan.com/tx/0xc24540103672d3051854adcf853a66bbed5e12afb22da31697279a73faeb38ba) in 32 seconds. About $0.09 arrived |
| 23:51:26 | It asked for another $0.10. $0.40 of the day was left, and the wallet held $0.91 | `403 policy_limit_exceeded`, for the hour |

The page then said: "NEAR won't let this phone send $0.10 again this hour. Nothing moved." It showed "Left today $0.40 of a $0.50 limit", and when the next payment could go.

None of the answers the page received carried the balance. The transaction names neither the wallet nor the address its money came in through.

## What this doesn't show

- The page wasn't open to the public yet. It ran on our own computer.
- We put the wallet of $0.06 there on purpose. The first wallet hasn't run low by itself.
- One address paid the money in and got the payment out, so here the two ends are easy to match.
