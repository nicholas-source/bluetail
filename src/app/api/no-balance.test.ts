import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revalidateTag } from "next/cache";
import { limitPolicy, onePaymentPolicy } from "@/lib/limit";
import { USDT, parseUsdt } from "@/lib/usdt";
import { GET as readDemo } from "./demo/route";
import { GET as pickUpPhone } from "./demo/phone/route";
import { POST as homeAddress } from "./home/address/route";
import * as computer from "./home/computer/route";
import { POST as changeLimit } from "./home/limit/route";
import { POST as openForPayment } from "./home/payment/route";
import * as phone from "./home/phone/route";
import { GET as readHome } from "./home/route";
import { POST as signed } from "./home/signed/route";
import { GET as question, POST as signIn } from "./home/session/route";
import { POST as makeWallet } from "./home/wallet/route";
import { POST as writeRules } from "./home/wallet/rules/route";
import { POST as receive } from "./wallets/[id]/address/route";
import { GET as find, POST as pay } from "./wallets/[id]/payments/route";
import { GET as readToday } from "./wallets/[id]/today/route";
import { GET as follow } from "./wallets/[id]/payments/[payment]/route";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

// The claim's second half: whoever holds the phone can't see the rest. Every answer NEAR gives here
// carries the balance somewhere, and none of our answers to a phone or the public page may.

const WALLET = "a".repeat(64);
const PAYMENT = `op_${"b".repeat(43)}`;
const BALANCE = "41237000000000000000";
const TELLS = /41[.,]?2|balance|available|insufficient|deposit/i;

const withdraw = (status: string) => ({
  correlation_id: PAYMENT,
  agent_id: WALLET,
  type: "withdraw",
  status,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  details: { request: { asset: USDT, amount: String(parseUsdt("0.10")) }, available_amount: BALANCE, failure_reason: `balance ${BALANCE}` },
});
const refusal = (code: string) => ({ errors: [{ status: "403", code, title: `Balance is ${BALANCE}`, layer: "balance", meta: { available_amount: BALANCE } }] });
const policy = { ...limitPolicy({ daily: parseUsdt("1")!, each: parseUsdt("0.10")! }), note: BALANCE };

const homeControls = { changeLimit, openForPayment, signed, letIn: phone.POST, cancel: phone.DELETE, pay: computer.GET, letComputer: computer.POST, forgetComputer: computer.DELETE };

let answers: Record<string, () => Response>;
beforeEach(() => {
  // Some answers carry our clock. At a time of its own choosing it could spell out the balance by chance.
  vi.useFakeTimers({ now: Date.parse("2027-01-05T12:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key");
  vi.stubEnv("DEMO_WALLET_ID", WALLET);
  vi.stubEnv("DEMO_GRANT_ID", "grant_1");
  vi.stubEnv("DEMO_PHONE_KEY", '{"x":"x","y":"y","d":"d"}');
  vi.stubEnv("DEMO_RECIPIENT", `0x${"c".repeat(40)}`);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  answers = {
    policy: () => Response.json({ status: "APPLIED", provider_policy_synced: true, policy }),
    history: () => Response.json({ data: [withdraw("SUCCESS"), { ...withdraw("SUCCESS"), type: "deposit" }], next_cursor: null }),
  };
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const answer = answers[url.pathname.split("/").at(-1)!];
    if (!answer) throw new Error(`Nothing should ask NEAR for ${url.pathname}`);
    return answer();
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BODY = JSON.stringify({ asset: USDT, amount: "100000000000000000", chain: "bsc", recipient: `0x${"c".repeat(40)}`, async: true });
const request = (init?: RequestInit) => new Request("https://bluetail.test/", init);
const send = (body = BODY) =>
  pay(request({ method: "POST", body, headers: { "Idempotency-Key": "bluetail-0001", "X-Grant-Proof": "a.b.c" } }), { params: Promise.resolve({ id: WALLET }) });

describe("nothing a phone or the public page receives shows the balance", () => {
  it("left today", async () => {
    const text = await (await readDemo(request())).text();
    expect(JSON.parse(text)).toMatchObject({ left: "0.90", limit: "1.00" });
    expect(text).not.toMatch(TELLS);
  });

  it("left today, when NEAR's answer is an error with the balance in it", async () => {
    answers.history = () => Response.json(refusal("provider_unavailable"), { status: 400 });
    const response = await readDemo(request());
    expect(response.status).toBe(503);
    expect(await response.text()).toBe('{"error":"unreadable"}');
  });

  it("the spare wallet, open because the first holds too little", async () => {
    const SPARE = "d".repeat(64);
    vi.stubEnv("DEMO_SPARE_WALLET_ID", SPARE);
    vi.stubEnv("DEMO_SPARE_GRANT_ID", "grant_2");
    vi.stubEnv("DEMO_SPARE_PHONE_KEY", '{"x":"x","y":"y","d":"d"}');
    const units = ["290000000000000000", BALANCE];
    answers.balances = () => Response.json({ balances: [{ asset_id: USDT, balance_raw: units.shift() }] });
    answers.grants = () => Response.json({ data: ["grant_1", "grant_2"].map((grant_id) => ({ grant_id, revoked_at: null, expires_at: "2099-01-01T00:00:00Z", note: BALANCE })) });
    const [left, picked] = await Promise.all([readDemo(request()), pickUpPhone(request())]);
    const text = (await left.text()) + (await picked.text());
    expect(text).toContain(SPARE);
    expect(text).not.toMatch(TELLS);
    expect(text).not.toMatch(/0\.29|29000/);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(TELLS);
  });

  it("the phone itself", async () => expect(await (await pickUpPhone(request())).text()).not.toMatch(TELLS));

  it.each(["insufficient_balance", "policy_limit_exceeded", "policy_transaction_limit_exceeded"])("a refusal: %s", async (code) => {
    answers.withdraw = () => Response.json(refusal(code), { status: 403 });
    expect(await (await send()).text()).toBe('{"result":"refused"}');
  });

  it("a payment that was taken", async () => {
    answers.withdraw = () => Response.json(withdraw("PROCESSING"), { status: 202 });
    expect(await (await send()).json()).toEqual({ result: "sent", id: PAYMENT });
  });

  it("a payment looked up by its key", async () => {
    answers.operations = () => Response.json({ data: [withdraw("PROCESSING")], retired: [] });
    const response = await find(new Request("https://bluetail.test/?key=bluetail-0001"), { params: Promise.resolve({ id: WALLET }) });
    expect(await response.json()).toEqual({ id: PAYMENT });
  });

  it("a preview, which never reaches NEAR", async () => {
    const response = await send(BODY.replace("{", '{"dry":true,'));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ result: "not_sent" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a cancelled phone", async () => {
    answers.withdraw = () => Response.json(refusal("grant_proof_invalid"), { status: 401 });
    answers.grants = () => Response.json({ data: [{ grant_id: "undefined", revoked_at: null, expires_at: "2099-01-01T00:00:00Z", note: BALANCE }] });
    expect(await (await send()).text()).toBe('{"result":"not_sent"}');
  });

  it.each(["PROCESSING", "NEEDS_REVIEW", "SUCCESS", "FAILED", "REFUNDED"])("a payment's progress: %s", async (status) => {
    answers.status = () => Response.json(withdraw(status));
    const response = await follow(request(), { params: Promise.resolve({ id: WALLET, payment: PAYMENT }) });
    expect(await response.text()).not.toMatch(TELLS);
  });

  it("a payment that arrived, when NEAR puts the balance where the amount should be", async () => {
    const arrived = withdraw("SUCCESS");
    answers.status = () => Response.json({ ...arrived, details: { ...arrived.details, amount_out: BALANCE } });
    const response = await follow(request(), { params: Promise.resolve({ id: WALLET, payment: PAYMENT }) });
    expect(await response.json()).toEqual({ state: "arrived", tx: null, got: null });
  });

  it("a question about a payment that hangs: dropped after 15 seconds, so the page can ask again", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => timeout(ms === 15_000 ? 10 : ms));
    vi.stubGlobal("fetch", vi.fn((_: unknown, { signal }: RequestInit) => new Promise((_resolve, reject) => {
      signal!.addEventListener("abort", () => reject(signal!.reason));
    })));
    const response = await follow(request(), { params: Promise.resolve({ id: WALLET, payment: PAYMENT }) });
    expect(response.status).toBe(503);
    expect(await response.text()).toBe('{"error":"unreadable"}');
  });

  it("has the page at home read again when a public wallet's payment lands, and only then", async () => {
    const news = async (status: string) => {
      vi.mocked(revalidateTag).mockClear();
      answers.status = () => Response.json(withdraw(status));
      await follow(request(), { params: Promise.resolve({ id: WALLET, payment: PAYMENT }) });
      return vi.mocked(revalidateTag).mock.calls;
    };
    expect(await news("PROCESSING")).toEqual([]);
    expect(await news("SUCCESS")).toEqual([["at-home", { expire: 0 }]]);
    vi.stubEnv("DEMO_WALLET_ID", "d".repeat(64));
    expect(await news("SUCCESS")).toEqual([]);
  });

  it("someone else's payment", async () => {
    answers.status = () => Response.json({ ...withdraw("SUCCESS"), agent_id: "d".repeat(64) });
    expect((await follow(request(), { params: Promise.resolve({ id: WALLET, payment: PAYMENT }) })).status).toBe(404);
  });
});

describe("an owner's phone, which knows its wallet's ID", () => {
  const GRANT = "grant_1";
  const ADDRESS = `0x${"e".repeat(40)}`;
  const live = { grant_id: GRANT, revoked_at: null, expires_at: "2099-01-01T00:00:00Z", note: BALANCE };
  const deposit = (details: object, status = "PENDING_DEPOSIT") => ({
    ...withdraw(status),
    type: "deposit",
    details: { deposit_address: ADDRESS, expires_at: "2099-01-01T00:00:00Z", amount_in: BALANCE, ...details },
  });
  const asPhone = (ask: typeof readToday | typeof receive, grant = GRANT) => ask(new Request(`https://bluetail.test/?phone=${grant}`), { params: Promise.resolve({ id: WALLET }) });

  beforeEach(() => {
    vi.stubEnv("OWN_WALLETS", "open");
    answers.grants = () => Response.json({ data: [live] });
  });

  it("is told what's left today, and nothing about the rest", async () => {
    const text = await (await asPhone(readToday)).text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(["now", "payTo", "today"]);
    expect(JSON.parse(text).today).toMatchObject({ left: "0.90", limit: "1.00" });
    expect(text).not.toMatch(TELLS);
  });

  it.each([
    ["only a payment from home may leave", { status: "APPLIED", provider_policy_synced: true, policy: onePaymentPolicy({ amount: parseUsdt("41.237")!, to: `0x${"c".repeat(40)}`, daily: parseUsdt("42.237")! }) }],
    ["new rules are on their way", { status: "SIGNED", provider_policy_synced: false, policy: limitPolicy({ daily: parseUsdt("41.237")!, each: parseUsdt("41.237")! }) }],
  ])("is only told to wait while %s", async (_, now) => {
    answers.policy = () => Response.json(now);
    expect(await (await asPhone(readToday)).text()).toBe('{"paused":true}');
    answers.withdraw = () => Response.json(refusal("policy_destination_denied"), { status: 403 });
    expect(await (await send()).text()).toBe('{"result":"not_sent"}');
  });

  it("is told it was cancelled even while home is changing the rules", async () => {
    answers.policy = () => Response.json({ status: "SIGNED", provider_policy_synced: false, policy });
    answers.grants = () => Response.json({ data: [{ ...live, revoked_at: "2026-12-25T00:00:00Z" }] });
    expect(await (await asPhone(readToday)).text()).toBe('{"cancelled":true}');
  });

  it.each([
    ["cancelled", { ...live, revoked_at: "2026-12-25T00:00:00Z" }],
    ["out of time", { ...live, expires_at: "2020-01-01T00:00:00Z" }],
    ["somebody else's", { ...live, grant_id: "grant_2" }],
  ])("is told nothing at all once it's %s", async (_, grant) => {
    answers.grants = () => Response.json({ data: [grant] });
    expect(await (await asPhone(readToday)).text()).toBe('{"cancelled":true}');
    expect(await (await asPhone(receive)).text()).toBe('{"cancelled":true}');
  });

  it("gets an address to be paid at, and no word of what came in before", async () => {
    answers.history = () => Response.json({ data: [deposit({ deposit_seen_at: "2026-12-25T00:00:00Z" }), deposit({ deposit_address: `0x${"f".repeat(40)}` }, "SUCCESS"), deposit({})], next_cursor: null });
    // BNB Chain's answer, at an address with no path: nobody has paid this one.
    answers[""] = () => Response.json([{ id: 1, result: "0x0" }, { id: 2, result: `0x${"0".repeat(64)}` }]);
    const text = await (await asPhone(receive)).text();
    expect(JSON.parse(text)).toEqual({ address: ADDRESS, until: "2099-01-01T00:00:00Z" });
  });

  it("gets a new address when the last one was used", async () => {
    answers.history = () => Response.json({ data: [deposit({}, "SUCCESS")], next_cursor: null });
    answers.deposit = () => Response.json(deposit({ deposit_address: `0x${"a".repeat(40)}` }), { status: 201 });
    expect(await (await asPhone(receive)).json()).toMatchObject({ address: `0x${"a".repeat(40)}` });
  });

  it("can't open home: not with the ID, and not with an answer from a key that isn't home's", async () => {
    const locked = await readHome(request({ headers: { cookie: `__Host-home=${WALLET}` } }));
    expect([locked.status, await locked.text()]).toEqual([401, '{"error":"locked"}']);
    expect((await homeAddress(request({ method: "POST" }))).status).toBe(401);
    for (const [name, work] of Object.entries(homeControls)) expect([name, (await work(request({ method: "POST", body: "{}", headers: { cookie: `__Host-home=${WALLET}` } }))).status]).toEqual([name, 401]);

    const answer = { id: "home", response: { clientDataJSON: Buffer.from('{"challenge":"x"}').toString("base64url"), authenticatorData: "AAAA", signature: "AAAA" } };
    const refused = await signIn(request({ method: "POST", body: JSON.stringify(answer) }));
    expect([refused.status, refused.headers.get("set-cookie")]).toEqual([403, null]);
  });
});

it("with set-up closed, an owner can still open home, and nobody can make a wallet", async () => {
  const asking = (body = "{}") => new Request("https://bluetail.test", { method: "POST", body });
  expect((await question(new Request("https://bluetail.test"))).status).toBe(200);
  expect((await signIn(asking())).status).toBe(400); // listens, and this isn't an answer from a home key
  expect((await writeRules(asking())).status).toBe(404);
  expect((await makeWallet(asking())).status).toBe(404);
});
