# The phone's key can't raise the limit, 2026-12-26

Our first test wallet on NEAR's real service, limited to $0.20 a day. Its home key and phone key were made in software. `pnpm live-test phone-limit` ran once, at 06:33 UTC. No money moved.

NEAR wrote down a new limit of $50 a day, ready to be signed. The home key signs these at home. This time the phone's key signed instead, and the signature went straight to NEAR, past our own server's check.

| The phone's key signed | NEAR's answer |
|---|---|
| Under the home key's name | `401 wallet_request_signature_invalid` |
| Under a name of its own | `409 signer_mismatch`: "The passkey that signed is not the one bound to the agent's owner." |

The limit was $0.20 a day in version 4 of the rules before, and the same after.

The day before, the same request signed by the home key was in force within 6 seconds ([what happened](2026-12-25-from-home.md)). The only difference is the key.

NEAR's documentation says the same: "only the owner's signature changes the policy, issues or revokes grants, freezes, archives or deletes the agent" ([Concepts](https://docs.near-intents.org/integration/agent-api/concepts), read 2026-12-25).

## What this doesn't show

- This phone had paid from the wallet on 25 December, and its permission to pay had ended since. NEAR's answers are about the key, not the permission.
- Both keys were made in software. On a real computer the home key can't be taken out, and one that copies itself to other devices is refused (`pnpm test`, see `src/lib/home-proof.test.ts` and `src/lib/set-up.test.ts`).
