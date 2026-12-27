# Five dollars that were there, refused, 2026-12-27

The live site, opened on a real iPhone and recorded in one take. Real USDT, NEAR's real service. The wallet held $9.91, and its phone may send $0.10 a payment, $0.10 an hour and $0.50 a day. Times are UTC.

| When | What happened | What came back |
|---|---|---|
| 09:43 | The page showed "Left today $0.50 of a $0.50 limit". The iPhone asked for $5 | "Refused. NEAR won't let this phone send $5 today. Nothing moved." |
| 09:43:40 | It asked for $0.10, and NEAR took the payment | "Sent" |
| 09:44:05 | NEAR finished it, 25 seconds later. On the iPhone, about 29 seconds passed between the press and "Arrived" | [Paid](https://bscscan.com/tx/0xceffb955ae9524669002db078f5d21e2d1ce0d97be3e04a05e2b920467c0c07d). $0.0899 arrived |
| 09:44 | The iPhone opened the page at home | "You took $0.10. This is what you couldn't see. $9.81 at home." |
| 09:47:28 | The same phone key signed for $5 again, sent straight to NEAR so its own words could be read | `403 policy_transaction_limit_exceeded`: "This amount is above the account policy's per-transaction limit" |

So the $5 was there before the refusal and after it. The transaction names a contract as the sender, not the wallet.

## What this doesn't show

- The demo phone's key is public on purpose, and the page signs with it. It wasn't made on this iPhone. [Here is a payment by a key that was](2026-12-25-a-real-phone.md).
- The time and the amount can still help someone match a payment to a wallet.
