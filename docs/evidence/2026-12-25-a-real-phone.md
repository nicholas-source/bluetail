# A real phone's first payment, 2026-12-25

The first wallet made through the live site, on NEAR's real service, with real USDT. The home key was made by Chrome on a Mac and kept in its Chrome profile. The phone key was made by an iPhone's browser. Times are UTC.

| When | What happened | NEAR's record |
|---|---|---|
| before 20:42 | The Mac made a home key, and the set-up page accepted it as one that doesn't copy itself. The iPhone scanned the code, and both screens showed the same four digits | |
| 20:42–20:49 | The home key signed the rules: USDT only, sending only, $0.50 a day | Wallet active, limit in force |
| by 20:55 | 1.01 USDT came in. The Mac's side could read $1.01. NEAR marked the deposit complete at 20:59:08 | Deposit `SUCCESS`, 1.01 in, 1.01 credited |
| 20:58:44 | The iPhone sent $0.20 | |
| 20:59:11 | [Paid](https://bscscan.com/tx/0xddac197f0eace49e0a2d19caf0a4b980da758f740fc3a732964f586fd628fb40), 27 seconds. $0.18999 arrived | `SUCCESS` |

Afterwards the iPhone showed "Left today $0.30 of $0.50" and "Arrived. About $0.19 of USDT landed at that address, after a $0.01 fee." The wallet held $0.81. The owner then locked home on the Mac and opened it again with the same home key; that is their report, and we kept no record of it.

The transaction comes from the same bridge contract as [our earlier payments](2026-12-25-the-limit-held.md). It names neither the wallet nor the address its money came in through.

## What this doesn't show

- The iPhone wasn't refused for asking too much: its own form stops an amount over what's left. NEAR's refusals so far are of [keys made in software](2026-12-25-the-limit-held.md).
- No Android phone has tried it.
- One address paid the money in and got the payment out, so here the two ends are easy to match.
