import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoWallets, openWallet } from "./demo.ts";
import { limitPolicy } from "./limit.ts";
import { USDT, parseUsdt } from "./usdt.ts";

const FIRST = "a".repeat(64);
const SPARE = "b".repeat(64);
const KEY = '{"x":"x","y":"y","d":"d"}';
const ONE = { DEMO_WALLET_ID: FIRST, DEMO_GRANT_ID: "grant_a", DEMO_PHONE_KEY: KEY, DEMO_RECIPIENT: `0x${"c".repeat(40)}` };
const BOTH = { ...ONE, DEMO_SPARE_WALLET_ID: SPARE, DEMO_SPARE_GRANT_ID: "grant_b", DEMO_SPARE_PHONE_KEY: KEY };

describe("the public wallets", () => {
  it("are none, one, or one and a spare that pays to the same address", () => {
    expect(demoWallets({})).toEqual([]);
    expect(demoWallets(ONE).map(({ walletId }) => walletId)).toEqual([FIRST]);
    expect(demoWallets(BOTH)).toMatchObject([
      { walletId: FIRST, grantId: "grant_a", recipient: ONE.DEMO_RECIPIENT },
      { walletId: SPARE, grantId: "grant_b", recipient: ONE.DEMO_RECIPIENT },
    ]);
  });

  it("are never half set up", () => {
    expect(() => demoWallets({ ...ONE, DEMO_RECIPIENT: "" })).toThrow("half");
    expect(() => demoWallets({ ...BOTH, DEMO_SPARE_GRANT_ID: "" })).toThrow("half");
    expect(() => demoWallets({ DEMO_SPARE_WALLET_ID: SPARE, DEMO_SPARE_GRANT_ID: "grant_b", DEMO_SPARE_PHONE_KEY: KEY })).toThrow("half");
    expect(() => demoWallets({ ...BOTH, DEMO_SPARE_WALLET_ID: FIRST })).toThrow("same");
  });
});

describe("which one is open", () => {
  type Wallet = { units: bigint; revoked: boolean; frozen: boolean; status: string; down: boolean };
  const wallets: Record<string, Wallet> = {};
  const fine = (): Wallet => ({ units: parseUsdt("9.50")!, revoked: false, frozen: false, status: "APPLIED", down: false });

  let day = Date.parse("2027-01-05T12:00:00Z");
  beforeEach(() => {
    // Each test is on a new day, so an answer kept from the one before is out of date.
    vi.useFakeTimers({ now: (day += 86_400_000) });
    for (const [name, value] of Object.entries(BOTH)) vi.stubEnv(name, value);
    vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    wallets[FIRST] = fine();
    wallets[SPARE] = fine();
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const [, , , id, what] = new URL(input instanceof Request ? input.url : input).pathname.split("/");
      const wallet = wallets[id!]!;
      if (wallet.down) return Response.json({ errors: [{ status: "403", code: "request_failed", title: "No" }] }, { status: 403 });
      if (what === "balances") return Response.json({ balances: wallet.units ? [{ asset_id: USDT, balance_raw: String(wallet.units) }] : [] });
      if (what === "grants") return Response.json({ data: [{ grant_id: id === FIRST ? "grant_a" : "grant_b", revoked_at: wallet.revoked ? "2027-01-01T00:00:00Z" : null, expires_at: "2099-01-01T00:00:00Z" }] });
      if (what === "policy") return Response.json({ status: wallet.status, provider_policy_synced: true, policy: { ...limitPolicy({ daily: parseUsdt("0.50")!, each: parseUsdt("0.10")! }), frozen: wallet.frozen } });
      throw new Error(`Nothing should ask NEAR for ${what}`);
    }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const open = async () => (await openWallet())?.walletId;

  it("is the first, while nothing is wrong with it", async () => expect(await open()).toBe(FIRST));

  it("asks NEAR nothing when there's no spare to choose", async () => {
    vi.stubEnv("DEMO_SPARE_WALLET_ID", "");
    vi.stubEnv("DEMO_SPARE_GRANT_ID", "");
    vi.stubEnv("DEMO_SPARE_PHONE_KEY", "");
    wallets[FIRST]!.units = 0n;
    expect(await open()).toBe(FIRST);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["holds too little for a refusal to mean the limit (D-034)", { units: parseUsdt("0.99")! }],
    ["is empty", { units: 0n }],
    ["has a cancelled phone", { revoked: true }],
    ["is locked", { frozen: true }],
    ["has rules that never came into force", { status: "FAILED" }],
  ])("is the spare when the first %s", async (_, wrong) => {
    Object.assign(wallets[FIRST]!, wrong);
    expect(await open()).toBe(SPARE);
  });

  it("holds just enough at $1", async () => {
    wallets[FIRST]!.units = parseUsdt("1")!;
    expect(await open()).toBe(FIRST);
  });

  it("is a spare that holds little, when the first can't be robbed at all", async () => {
    wallets[SPARE]!.units = parseUsdt("0.51")!;
    wallets[FIRST]!.revoked = true;
    expect(await open()).toBe(SPARE);
  });

  it("isn't a spare that holds little, when the first holds little too", async () => {
    wallets[SPARE]!.units = parseUsdt("0.51")!;
    wallets[FIRST]!.units = parseUsdt("0.99")!;
    expect(await open()).toBe(FIRST);
  });

  it("isn't a spare with less than the phone may take", async () => {
    wallets[SPARE]!.units = parseUsdt("0.09")!;
    wallets[FIRST]!.frozen = true;
    expect(await open()).toBe(FIRST);
  });

  it("stays the first when the spare is no better, or NEAR won't say", async () => {
    wallets[FIRST]!.units = 0n;
    wallets[SPARE]!.units = 0n;
    expect(await open()).toBe(FIRST);
    vi.advanceTimersByTime(61_000);
    wallets[SPARE] = { ...fine(), down: true };
    expect(await open()).toBe(FIRST);
    vi.advanceTimersByTime(61_000);
    wallets[FIRST] = { ...fine(), down: true };
    wallets[SPARE] = fine();
    expect(await open()).toBe(FIRST);
  });

  it("is looked at once a minute at most, and goes back to the first once that's topped up", async () => {
    wallets[FIRST]!.units = 0n;
    await Promise.all([open(), open(), open()]);
    const asked = vi.mocked(fetch).mock.calls.length;
    wallets[FIRST] = fine();
    expect(await open()).toBe(SPARE);
    expect(vi.mocked(fetch).mock.calls.length).toBe(asked);
    vi.advanceTimersByTime(61_000);
    expect(await open()).toBe(FIRST);
  });

  it("never names an amount in our log", async () => {
    wallets[FIRST]!.units = parseUsdt("0.98")!;
    await open();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(/0\.98|98000/);
  });
});
