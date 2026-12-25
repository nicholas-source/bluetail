# Bluetail

**Whoever takes your phone gets today’s limit, and can’t see what’s left.**

Bluetail is a USDT wallet for BNB Chain. Your phone can send a small amount each day. The key that changes that stays at home, and the rest of your money never shows on the phone.

**Status:** in development. Nothing is live yet, and nothing here has been audited.

## Run it

You need Node 26 and pnpm.

```bash
pnpm install
cp .env.example .env.local   # then add a NEAR partner key
pnpm dev
```

`pnpm gate` runs the linter, type checker, tests and build.

## Where to look

- [Every claim, and its proof](docs/EVIDENCE.md)
- [Why it's built this way](docs/DECISIONS.md)
- [Facts about the services it depends on](docs/CONTEXT.md)
