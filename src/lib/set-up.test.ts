import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerateIntentResponse } from "@near-intents-agent-api/sdk";
import { createHomeKey, signWithHomeKey } from "../../scripts/live-test/home-key.ts";
import type { HomeAnswer } from "./home-key.ts";
import { createPhoneKey } from "./phone-key.ts";
import { isDailyLimit, makeWallet, setUpOpen, writeRules } from "./set-up.ts";
import site from "./site.json" with { type: "json" };
import { writtenRules } from "./testing/written-rules.ts";
import { USDT, parseUsdt } from "./usdt.ts";

const AGENT = "c".repeat(64);
const home = createHomeKey(site.origin);
let asked: Parameters<typeof writtenRules>[0];
let submitted: { signed_data: object }[];
let change: (rules: GenerateIntentResponse) => void;
let submit: () => Response;
let status: object;
let policy: object;

beforeEach(() => {
  vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  submitted = [];
  change = () => {};
  submit = () => Response.json({}, { status: 202 });
  status = { type: "agent_create", status: "SUCCESS", details: { grant_install: "installed" } };
  policy = { status: "APPLIED", provider_policy_synced: true };
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const body = () => JSON.parse(String(init!.body));
    if (pathname.endsWith("/generate-intent")) {
      asked = body();
      const rules = writtenRules(asked, AGENT);
      change(rules);
      return Response.json(rules, { status: 201 });
    }
    if (pathname.endsWith("/submit-intent")) {
      submitted.push(body());
      return submit();
    }
    return Response.json(pathname.endsWith("/policy") ? policy : status);
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const rules = async () => writeRules({ home, daily: parseUsdt("5")!, phone: (await createPhoneKey()).publicJwk });
const sign = (challenge: string, key = home, flags?: number) => signWithHomeKey(key, challenge, flags) as unknown as HomeAnswer;

describe("what the home key signs", () => {
  it("is the limit that was chosen, for this phone, on our address", async () => {
    const { summary, daily, toSign } = await rules();
    expect(asked.policy.limits).toEqual({ daily: { [USDT]: String(parseUsdt("5")) }, per_transaction: { [USDT]: String(parseUsdt("5")) } });
    expect(asked.policy.actions).toEqual(["withdraw"]);
    expect(asked.owner).toEqual({ type: "passkey", credential_id: home.credentialId, public_key: home.publicKey, rp_id: "bluetail-wallet.vercel.app", origin: site.origin });
    expect(daily).toBe("5.00");
    expect(summary).toContain("You may lose all assets");
    expect(toSign.allowCredentials).toEqual([{ id: home.credentialId }]);
  });

  it("is never shown when it stands for other rules than the ones on screen", async () => {
    change = ({ preview }) => ((preview as { policy: { limits: object } }).policy.limits = { daily: { [USDT]: "1" } });
    await expect(rules()).rejects.toThrow();
    for (const other of [{ actions: ["withdraw", "swap"] }, { owner_approval: true }, { frozen: true }]) {
      change = ({ preview }) => Object.assign((preview as { policy: object }).policy, other);
      await expect(rules()).rejects.toThrow();
    }
    change = ({ intent }) => ((intent.payload as { challenge: string }).challenge = Buffer.alloc(32).toString("base64url"));
    await expect(rules()).rejects.toThrow();
    change = ({ preview }) => ((preview as { grant: { owner_message: { credential: object } } }).grant.owner_message.credential = { type: "public_key", jwk: {} });
    await expect(rules()).rejects.toThrow();
  });

  it("names the wallet by the key's fingerprint, so home can find it again", async () => {
    await rules();
    expect(asked.external_user_id).toMatch(/^home-[0-9a-f]{64}$/);
    expect(asked.external_user_id).not.toContain(home.credentialId);
  });
});

describe("making the wallet", () => {
  it("is ready once the limit is in force, not when it's made", async () => {
    const { ticket, toSign } = await rules();
    const answer = sign(toSign.challenge);
    policy = { status: "SIGNED", provider_policy_synced: false };
    expect(await makeWallet(ticket, answer)).toEqual({ result: "working" });
    policy = { status: "APPLIED", provider_policy_synced: true };
    expect(await makeWallet(ticket, answer)).toEqual({ result: "ready", walletId: AGENT, grantId: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(submitted[0]).toEqual(submitted[1]);
    expect(submitted[0]!.signed_data).toMatchObject({ standard: "webauthn", payload: { challenge: toSign.challenge }, credential: answer });
  });

  it("goes nowhere with another key's signature, or one from a key that can copy itself", async () => {
    const { ticket, toSign } = await rules();
    expect(await makeWallet(ticket, sign(toSign.challenge, createHomeKey(site.origin)))).toEqual({ result: "wrong_key" });
    expect(await makeWallet(ticket, sign(toSign.challenge, home, 0b1101))).toEqual({ result: "wrong_key" });
    expect(submitted).toEqual([]);
  });

  it("goes nowhere with a ticket we didn't write", async () => {
    const { ticket, toSign } = await rules();
    expect(await makeWallet(`${ticket.slice(0, -4)}AAAA`, sign(toSign.challenge))).toEqual({ result: "late" });
    expect(submitted).toEqual([]);
  });

  it("tells apart too late, failed, and not known yet", async () => {
    const { ticket, toSign } = await rules();
    const make = () => makeWallet(ticket, sign(toSign.challenge));
    const no = (code: string, http: number, retryable = false) => () => Response.json({ errors: [{ status: String(http), code, title: code, layer: "owner", ...(retryable ? { meta: { retryable } } : {}) }] }, { status: http });
    submit = no("intent_expired", 409);
    expect(await make()).toEqual({ result: "late" });
    submit = no("owner_proof_invalid", 401);
    expect(await make()).toEqual({ result: "failed" });
    submit = () => Response.json({}, { status: 202 });
    status = { type: "agent_create", status: "PROCESSING", details: {} };
    expect(await make()).toEqual({ result: "working" });
    status = { type: "agent_create", status: "FAILED", details: {} };
    expect(await make()).toEqual({ result: "failed" });
  });

  it("isn't ready if NEAR left the phone out", async () => {
    const { ticket, toSign } = await rules();
    status = { type: "agent_create", status: "SUCCESS", details: { grant_install: "refused:grant_expired" } };
    expect(await makeWallet(ticket, sign(toSign.challenge))).toEqual({ result: "failed" });
  });
});

it("stays closed until it's switched on, even with a partner key", () => {
  expect(setUpOpen()).toBe(false);
  vi.stubEnv("OWN_WALLETS", "open");
  expect(setUpOpen()).toBe(true);
});

it("takes a limit from $0.10 to $10,000", () => {
  expect(["0.09", "0.10", "5", "10000", "10000.01"].map((text) => isDailyLimit(parseUsdt(text)!))).toEqual([false, true, true, true, false]);
});
