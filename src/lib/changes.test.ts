import { agentCreateCommitment, type GenerateIntentRequest, type GenerateIntentResponse, type Policy } from "@near-intents-agent-api/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHomeKey, signWithHomeKey } from "../../scripts/live-test/home-key.ts";
import { Same, cancelPhone, changeLimit, forgetComputer, letIn, makeChange, openForPayment, rulesHash } from "./changes.ts";
import type { HomeAnswer } from "./home-key.ts";
import { readHome } from "./home.ts";
import { limitPolicy, onePaymentPolicy } from "./limit.ts";
import { createPhoneKey } from "./phone-key.ts";
import site from "./site.json" with { type: "json" };
import { TENANT, writtenChange, writtenPermission } from "./testing/written-rules.ts";
import { USDT, parseUsdt } from "./usdt.ts";

const WALLET = "c".repeat(64);
const SHOP = "0x5B0F1E2d3C4A59687766554433221100fFeEDdcc";
const usd = (text: string) => parseUsdt(text)!;
const home = createHomeKey(site.origin);
const owner = { type: "passkey" as const, credential_id: home.credentialId, public_key: home.publicKey, rp_id: "bluetail-wallet.vercel.app", origin: site.origin };
const everyday = limitPolicy({ daily: usd("5"), each: usd("2") });
const fromHome = onePaymentPolicy({ amount: usd("20"), to: SHOP, daily: usd("25") });
const grant = (grant_id: string, label = "Phone", more = {}) => ({ grant_id, label, revoked_at: null, expires_at: "2099-01-01T00:00:00Z", owner_message: { tenant_id: TENANT }, ...more });

let asked: GenerateIntentRequest;
let tamper: (written: GenerateIntentResponse) => void;
/** Everything that changes something at NEAR, in order. */
let did: string[];
let submit: () => Response;
let status: object;
let policy: { revision: number; status: string; provider_policy_synced: boolean; policy: Policy; cooldowns: object };
let older: { revision: number; status: string; policy: Policy }[];
let grants: object[];
let history: object[];

beforeEach(() => {
  vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  did = [];
  tamper = () => {};
  submit = () => Response.json({}, { status: 202 });
  status = { type: "policy_update", status: "SUCCESS", details: {} };
  policy = { revision: 1, status: "APPLIED", provider_policy_synced: true, policy: everyday, cooldowns: { policy_change_available_at: null } };
  older = [];
  grants = [grant("old")];
  history = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const last = pathname.split("/").at(-1);
    if (last === "generate-intent") {
      asked = JSON.parse(String(init!.body));
      const written = asked.type === "policy_update" ? writtenChange(asked, owner) : writtenPermission(asked as never, owner);
      tamper(written);
      return Response.json(written, { status: 201 });
    }
    if (last === "submit-intent") {
      did.push("submit");
      return submit();
    }
    if (last === "revoke") {
      did.push(`end ${pathname.split("/").at(-2)}`);
      return Response.json({ grant: {}, committed_correlation_ids: ["op_1"], committed_cancellations: [], committed_truncated: false });
    }
    if (pathname.endsWith("/policy/history")) return Response.json({ data: [policy, ...older], next_cursor: null });
    if (last === "policy") return Response.json(policy);
    if (last === "grants") return Response.json({ data: grants });
    if (last === "history") return Response.json({ data: history, next_cursor: null });
    if (last === "balances") return Response.json({ balances: [{ balance_raw: String(usd("41")) }] });
    if (last === "status") return Response.json(status);
    if (last === WALLET) return Response.json({ id: WALLET, owner });
    throw new Error(`Nothing should ask NEAR for ${pathname}`);
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const sign = (challenge: string, key = home, flags?: number) => signWithHomeKey(key, challenge, flags) as unknown as HomeAnswer;
const jwk = async () => (await createPhoneKey()).publicJwk;
const rules = () => (asked as Extract<GenerateIntentRequest, { type: "policy_update" }>).policy;
const paid = (amount: string) => ({ type: "withdraw", status: "SUCCESS", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), details: { request: { asset: USDT, amount: String(usd(amount)) } } });
const refuse = (code: string, http = 409, meta?: object) => () => Response.json({ errors: [{ status: String(http), code, title: code, layer: "policy", meta }] }, { status: http });

it("hashes rules the way NEAR's kit does for a new wallet, with the revision counted in", () => {
  const rules = { tenantId: TENANT, agentId: WALLET, policy: everyday };
  expect(rulesHash({ ...rules, revision: 1 })).toBe(agentCreateCommitment(rules));
  expect(rulesHash({ ...rules, revision: 2 })).not.toBe(agentCreateCommitment(rules));
});

describe("changing the limit", () => {
  it("asks for the new limit on top of the rules we read", async () => {
    await changeLimit(WALLET, usd("20"));
    expect(asked).toMatchObject({ type: "policy_update", agent_id: WALLET, expected_revision: 1 });
    expect(rules()).toEqual(limitPolicy({ daily: usd("20"), each: usd("20") }));
  });

  it("has nothing to sign when it's the limit already", async () => {
    policy.policy = limitPolicy({ daily: usd("5"), each: usd("5") });
    await expect(changeLimit(WALLET, usd("5"))).rejects.toBeInstanceOf(Same);
    await expect(changeLimit(WALLET, null)).rejects.toBeInstanceOf(Same);
  });

  it("is never shown when the signature would stand for something else", async () => {
    const wrong: ((written: GenerateIntentResponse) => void)[] = [
      ({ preview }) => Object.assign((preview as { policy: object }).policy, { actions: ["withdraw", "swap"] }),
      ({ preview }) => Object.assign(preview, { revision: 3 }),
      ({ intent }) => Object.assign(intent.payload, { challenge: Buffer.alloc(32).toString("base64url") }),
      // The screen and the preview agree, and the key would sign another limit.
      (written) => {
        const other = writtenChange({ ...(asked as never as Parameters<typeof writtenChange>[0]), policy: limitPolicy({ daily: usd("9000"), each: usd("9000") }) }, owner);
        written.intent = other.intent;
        Object.assign(written.preview, { wallet_request: (other.preview as { wallet_request: object }).wallet_request });
      },
    ];
    for (const change of wrong) {
      tamper = change;
      await expect(changeLimit(WALLET, usd("20"))).rejects.toThrow();
    }
  });
});

describe("a payment from home", () => {
  it("opens for this amount and this address only", async () => {
    await openForPayment(WALLET, { amount: usd("20"), to: SHOP });
    expect(rules().limits.per_transaction).toEqual({ [USDT]: String(usd("20")) });
    expect(rules().destinations).toEqual({ mode: "only", list: [{ action: "withdraw", chain: "bsc", address: SHOP.toLowerCase(), memo: null }] });
    expect(rules().actions).toEqual(["withdraw"]);
  });

  it("leaves room for what the phone has sent, or may still send before this is signed", async () => {
    await openForPayment(WALLET, { amount: usd("20"), to: SHOP });
    expect(rules().limits.daily).toEqual({ [USDT]: String(usd("25")) });
    history = [paid("30")];
    await openForPayment(WALLET, { amount: usd("20"), to: SHOP });
    expect(rules().limits.daily).toEqual({ [USDT]: String(usd("50")) });
  });

  it("works again before the limit is put back", async () => {
    policy = { ...policy, revision: 2, policy: fromHome };
    older = [{ revision: 1, status: "APPLIED", policy: everyday }];
    await openForPayment(WALLET, { amount: usd("20"), to: `0x${"a".repeat(40)}` });
    expect(rules().destinations.list).toMatchObject([{ address: `0x${"a".repeat(40)}` }]);
    // Never the same sums as the rules in force: a change of address alone goes another way at NEAR.
    expect(rules().limits.daily).not.toEqual(fromHome.limits.daily);
  });

  it("is followed by the exact rules from before", async () => {
    policy = { ...policy, revision: 4, policy: fromHome };
    older = [{ revision: 3, status: "APPLIED", policy: fromHome }, { revision: 2, status: "FAILED", policy: limitPolicy({ daily: usd("9"), each: usd("9") }) }, { revision: 1, status: "APPLIED", policy: everyday }];
    await changeLimit(WALLET, null);
    expect(rules()).toEqual(everyday);
  });
});

describe("letting in another key", () => {
  it("gives a phone a year and this computer an hour", async () => {
    const key = await jwk();
    const days = (until: string) => (Date.parse(until) - Date.now()) / 86_400_000;
    expect(days((await letIn(WALLET, "phone", key)).until)).toBeCloseTo(364, 1);
    expect(asked).toMatchObject({ type: "grant_issue", label: "Phone", credential: { type: "public_key", jwk: key } });
    expect(days((await letIn(WALLET, "computer", key)).until)).toBeCloseTo(1 / 24, 3);
    expect(asked).toMatchObject({ label: "Computer at home" });
  });

  it("is never shown when NEAR wrote down another key", async () => {
    const other = await jwk();
    tamper = (written) => {
      const swapped = writtenPermission({ ...(asked as never as Parameters<typeof writtenPermission>[0]), credential: { type: "public_key", jwk: other } }, owner);
      Object.assign(written, { intent: swapped.intent, preview: swapped.preview });
    };
    await expect(letIn(WALLET, "phone", await jwk())).rejects.toThrow();
  });

  it("ends the old phone before the new one starts, and leaves this computer alone", async () => {
    grants = [grant("old"), grant("older"), grant("gone", "Phone", { revoked_at: "2026-12-25T00:00:00Z" }), grant("desk", "Computer at home")];
    const { ticket, toSign } = await letIn(WALLET, "phone", await jwk());
    status = { type: "grant_issue", status: "SUCCESS", details: { grant: { grant_id: "new" } } };
    expect(await makeChange(WALLET, ticket, sign(toSign.challenge))).toEqual({ result: "ready", grant: { walletId: WALLET, grantId: "new" } });
    expect(did).toEqual(["end old", "end older", "submit"]);
  });
});

describe("making the change", () => {
  it("is done once the rules are in force, not when they're signed", async () => {
    const { ticket, toSign } = await changeLimit(WALLET, usd("20"));
    const answer = sign(toSign.challenge);
    // Still the rules from before.
    expect(await makeChange(WALLET, ticket, answer)).toEqual({ result: "working" });
    policy = { ...policy, revision: 2, status: "SIGNED", provider_policy_synced: false };
    expect(await makeChange(WALLET, ticket, answer)).toEqual({ result: "working" });
    policy = { ...policy, status: "APPLIED", provider_policy_synced: true };
    expect(await makeChange(WALLET, ticket, answer)).toEqual({ result: "ready" });
  });

  it("goes nowhere without this home key, this wallet and our own ticket", async () => {
    const { ticket, toSign } = await letIn(WALLET, "phone", await jwk());
    expect(await makeChange(WALLET, ticket, sign(toSign.challenge, createHomeKey(site.origin)))).toEqual({ result: "wrong_key" });
    expect(await makeChange(WALLET, ticket, sign(toSign.challenge, home, 0b1101))).toEqual({ result: "wrong_key" });
    expect(await makeChange("d".repeat(64), ticket, sign(toSign.challenge))).toEqual({ result: "late" });
    expect(await makeChange(WALLET, `${ticket.slice(0, -4)}AAAA`, sign(toSign.challenge))).toEqual({ result: "late" });
    expect(did).toEqual([]);
  });

  it("tells apart too early, too late, failed, and not known yet", async () => {
    const { ticket, toSign } = await changeLimit(WALLET, usd("20"));
    const make = () => makeChange(WALLET, ticket, sign(toSign.challenge));
    submit = refuse("policy_change_throttled", 429, { available_at: "2026-12-25T23:00:00Z", retryable: true });
    expect(await make()).toEqual({ result: "wait", until: "2026-12-25T23:00:00Z" });
    for (const code of ["intent_expired", "policy_revision_conflict", "policy_reconciliation_required"]) {
      submit = refuse(code);
      expect(await make()).toEqual({ result: "late" });
    }
    submit = refuse("owner_proof_invalid", 401);
    expect(await make()).toEqual({ result: "failed" });
    submit = refuse("sponsor_busy", 503, { retryable: true });
    expect(await make()).toEqual({ result: "working" });
    submit = () => Response.json({}, { status: 202 });
    status = { type: "policy_update", status: "FAILED", details: {} };
    expect(await make()).toEqual({ result: "failed" });
  });
});

describe("cancelling", () => {
  it("ends every phone, and needs no signature", async () => {
    grants = [grant("one"), grant("two"), grant("desk", "Computer at home")];
    await cancelPhone(WALLET);
    expect(did).toEqual(["end one", "end two"]);
  });

  it("ends this computer's permission without touching the phone", async () => {
    grants = [grant("one"), grant("desk", "Computer at home")];
    await forgetComputer(WALLET);
    expect(did).toEqual(["end desk"]);
  });
});

describe("what home shows", () => {
  it("doesn't take this computer for a phone", async () => {
    grants = [grant("desk", "Computer at home")];
    expect(await readHome(WALLET)).toMatchObject({ phone: null, rules: { at: "everyday" }, today: { left: "5.00" }, changeAt: null });
  });

  it("says when only one payment may leave, and which limit to put back", async () => {
    policy = { ...policy, revision: 2, policy: fromHome };
    older = [{ revision: 1, status: "APPLIED", policy: everyday }];
    expect(await readHome(WALLET)).toMatchObject({ today: null, rules: { at: "one_payment", amount: "20.00", to: SHOP.toLowerCase(), limit: "5.00" } });
  });

  it("says when rules are on their way, when they failed, and when the next change can be made", async () => {
    policy = { ...policy, status: "SIGNED", provider_policy_synced: false, cooldowns: { policy_change_available_at: "2099-01-01T00:00:00Z" } };
    expect(await readHome(WALLET)).toMatchObject({ rules: { at: "changing" }, changeAt: "2099-01-01T00:00:00Z" });
    policy = { ...policy, status: "FAILED" };
    older = [{ revision: 1, status: "APPLIED", policy: everyday }];
    expect(await readHome(WALLET)).toMatchObject({ rules: { at: "failed", limit: "5.00" } });
  });
});
