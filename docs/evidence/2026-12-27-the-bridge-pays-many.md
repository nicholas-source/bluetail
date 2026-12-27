# How many addresses the bridge pays, 2026-12-27

The $0.10 taken on 27 December ([transaction](https://bscscan.com/tx/0xceffb955ae9524669002db078f5d21e2d1ce0d97be3e04a05e2b920467c0c07d)) came from [`0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720`](https://bscscan.com/address/0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720). We counted that address's other USDT payments on BNB Chain.

| | |
|---|---|
| Asked | `eth_getLogs` for USDT `Transfer` events sent by that address |
| Blocks | 141784790 to 141792789 |
| Time | 11:31:36 to 12:31:38 UTC |
| Payments | 140 |
| Different addresses paid | **116** |

## What this doesn't show

- The hour counted is the one after our payment, not the one around it: the free nodes we asked don't keep older logs.
- A crowd is not a guarantee. Someone who knows when a payment was made, and for how much, can still guess which one it was.
