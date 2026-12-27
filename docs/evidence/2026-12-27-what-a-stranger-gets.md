# What a stranger gets when asking for the balance, 2026-12-27

Questions about USDT, asked at 12:02:09 UTC. All four used no key at all. The wallet is the public one on the first page.

| Asked of | About | Answer |
|---|---|---|
| BNB Chain, `balanceOf` on [USDT](https://bscscan.com/token/0x55d398326f99059fF775485246999027B3197955?a=0xa569C4fBfd438aa0668eD85E7E1c823D8288c1e5) | The address the public wallet pays | 0.0899 USDT |
| NEAR's public ledger, `mt_balance_of` on `intents.near` | Somebody else's account, as a check that the question works | 98,411.02 USDT |
| The same, block 230923107 | The public wallet's own account | **0** |
| NEAR's API for wallets, with no key | The public wallet | Refused: `401 invalid_api_key` |

Then we asked NEAR's API with our own partner key. It gave the same account two balances: public 0, confidential **9.81 USDT**.

## What this doesn't show

- Deposits and payouts are public on BNB Chain. Someone who sees both can often pair them by time and amount, and a deposit's public status names the account it went to.
- NEAR and our server can see the confidential balance.
- For the public wallet, the first page shows the balance to everyone, on purpose, after the robbery.
