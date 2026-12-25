# Everything sent out from home, 2026-12-25

The wallet from [the first payment by a real phone](2026-12-25-a-real-phone.md), emptied by its owner from their Mac on the live site. It held $0.81. Its limit was $0.50 a day, with $0.30 of that left. The home key was the one Chrome made on that Mac at set-up. Times are UTC.

| When | What happened | NEAR's record |
|---|---|---|
| by 23:06:16 | The Mac's browser was let in to send, as "Computer at home" | Named on the payment below |
| 23:06:16–23:06:33 | The home key signed rules for one payment: $0.81, to one address | `policy_update` `SUCCESS` |
| 23:06:35 | The Mac sent $0.81 | |
| 23:07:02 | [Paid](https://bscscan.com/tx/0x9c7a89aa396f5e21ce6315f25434090b4bd7cfedc0b0f59821df46df5237efa9), 27 seconds. $0.80003 arrived | `SUCCESS` |

Afterwards NEAR's record of the wallet read 0 USDT. The owner told us the page said "It arrived"; we kept no picture of it.

The transaction doesn't name the wallet.

## What this doesn't show

- Changing the limit, cancelling a phone and letting in a new one: those buttons have only been tried against a stand-in for NEAR. The code behind them [has run on the real service](2026-12-25-from-home.md).
- The everyday limit hadn't been put back when this was written.
- One address paid the money in and got it out, so here the two ends are easy to match.
