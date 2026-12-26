import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPhoneKey } from "./phone-key.ts";
import { pay, resume, take, type Drawer, type Pending, type TakeState } from "./take.ts";

// Everything after the browser is scripted here: each request takes the next answer for its address.
const WALLET = "a".repeat(64);
const PAY = `/api/wallets/${WALLET}/payments`;
const lost = () => Promise.reject(new TypeError("Failed to fetch"));

let phone: object;
let sent: { key: string | null; proof: string | null; body: string }[];
let saved: (Pending | null)[];
let drawer: Drawer;
let told: TakeState[];
let found: string | null; // what NEAR finds when a payment is looked up by its key
const tell = (state: TakeState) => told.push(state);
const noWait = async () => {};

beforeEach(async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const phoneKey = await crypto.subtle.exportKey("jwk", pair.privateKey);
  phone = { walletId: WALLET, grantId: "grant_1", phoneKey, recipient: "0xours", payTo: "https://near.test/withdraw", now: Date.now() };
  sent = [];
  saved = [];
  told = [];
  found = null;
  drawer = { load: () => saved.at(-1) ?? null, save: (pending) => saved.push(pending && { ...pending }) };
});
afterEach(() => vi.unstubAllGlobals());

function script(pays: (object | typeof lost)[], news: object[] = []) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/demo/phone") return Response.json(phone);
      if (url.startsWith(`${PAY}?key=`)) return Response.json({ id: found });
      if (url !== PAY) {
        const next = news.length > 1 ? news.shift()! : news[0];
        return next ? Response.json(next) : Response.json({ error: "unknown_payment" }, { status: 404 });
      }
      const headers = new Headers(init!.headers);
      sent.push({ key: headers.get("idempotency-key"), proof: headers.get("x-grant-proof"), body: init!.body as string });
      const next = pays.length > 1 ? pays.shift()! : pays[0]!; // the last answer goes on being the answer
      return typeof next === "function" ? next() : Response.json(next);
    }),
  );
}

describe("taking money", () => {
  it("says sent, and only says arrived when NEAR does", async () => {
    script([{ result: "sent", id: "op_1" }], [{ state: "sent" }, { state: "sent" }, { state: "arrived", tx: "0xabc", got: "90" }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(told.map(({ at }) => at)).toEqual(["asking", "sent", "arrived"]);
    expect(told.at(-1)).toEqual({ at: "arrived", amount: "0.10", tx: "0xabc", got: "90", own: false });
    expect(JSON.parse(sent[0]!.body)).toMatchObject({ amount: "100000000000000000", recipient: "0xours", async: true });
    expect(drawer.load()).toBeNull();
  });

  it("sends to the visitor's own address when they give one", async () => {
    script([{ result: "refused" }]);
    await take("50", "0xtheirs", drawer, tell, noWait);
    expect(JSON.parse(sent[0]!.body).recipient).toBe("0xtheirs");
    expect(saved[0]).toMatchObject({ own: true, grantId: "grant_1" });
    expect(told.at(-1)).toEqual({ at: "refused", amount: "50" });
  });

  it("repeats the same payment after a lost answer, never a second one", async () => {
    script([lost, { result: "unknown" }, { result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(told.map(({ at }) => at)).toEqual(["asking", "checking", "checking", "sent", "arrived"]);
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
    expect(new Set(sent.map(({ body }) => body)).size).toBe(1);
    expect(new Set(sent.map(({ proof }) => proof)).size).toBe(3);
  });

  it("doesn't believe 'not sent' about a repeat: the first may still be going through", async () => {
    script([lost, { result: "not_sent" }, { result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(told.at(-1)).toMatchObject({ at: "arrived" });
  });

  it("saves the payment before sending it, and picks it up after a reload", async () => {
    script([lost], []);
    const closed = new Error("the tab closed");
    await expect(take("0.10", null, drawer, tell, async () => Promise.reject(closed))).rejects.toBe(closed);
    const key = drawer.load()!.key;

    script([{ result: "sent", id: "op_1" }], [{ state: "failed", money: "back" }]);
    await resume(drawer, tell, noWait);
    expect(sent.at(-1)!.key).toBe(key);
    expect(told.at(-1)).toEqual({ at: "failed", amount: "0.10", money: "back" });
  });

  // Each of these used to go on asking for ever, or forgot a payment that may have gone.
  it.each(["not_sent", "refused", "cancelled"])("stops asking in the end when the repeat is '%s', and never says nothing moved", async (result) => {
    script([lost, { result }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(told.at(-1)).toEqual({ at: "unclear", amount: "0.10" });
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
    expect(sent.length).toBeLessThan(12);
  });

  // Every try is judged by the same rule, so if NEAR refuses this much now, it can't have let the lost one through.
  it("believes a refused repeat when it's more than this phone may ever send at once", async () => {
    script([lost, { result: "refused" }]);
    await take("50", null, drawer, tell, noWait, true);
    expect(told.map(({ at }) => at)).toEqual(["asking", "checking", "refused"]);
    expect(sent).toHaveLength(2);
    expect(drawer.load()).toBeNull();
  });

  it("believes it after a reload too", async () => {
    script([lost]);
    await take("50", null, drawer, tell, async () => Promise.reject(new Error("the tab closed")), true).catch(() => {});
    script([{ result: "refused" }]);
    await resume(drawer, tell, noWait);
    expect(told.at(-1)).toEqual({ at: "refused", amount: "50" });
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
  });

  it("believes nothing else about that repeat, and follows it if NEAR took it after all", async () => {
    script([lost, { result: "not_sent" }]);
    await take("50", null, drawer, tell, noWait, true);
    expect(told.at(-1)).toEqual({ at: "unclear", amount: "50" });

    script([lost, { result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    await take("50", null, drawer, tell, noWait, true);
    expect(told.at(-1)).toMatchObject({ at: "arrived", amount: "50" });
  });

  it("finds a payment by its key when its answer was lost", async () => {
    found = "op_1";
    script([lost, { result: "not_sent" }], [{ state: "failed", money: "unmoved" }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(sent).toHaveLength(1);
    expect(told.at(-1)).toEqual({ at: "failed", amount: "0.10", money: "unmoved" });
  });

  it.each([{ error: { code: "504" } }, { result: "sent" }, { result: "sent", id: 7 }, null])("doesn't take %j for an answer", async (odd) => {
    script([odd as object, { result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    await take("0.10", null, drawer, tell, noWait);
    expect(told.map(({ at }) => at)).toEqual(["asking", "checking", "sent", "arrived"]);
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
  });

  it("never repeats a payment under another permission: NEAR would run it twice", async () => {
    script([lost]);
    await take("0.10", null, drawer, tell, async () => Promise.reject(new Error("the tab closed"))).catch(() => {});
    phone = { ...phone, grantId: "grant_2" };
    sent = [];
    await resume(drawer, tell, noWait);
    expect(sent).toEqual([]);
    expect(told.at(-1)).toEqual({ at: "unclear", amount: "0.10" });
  });

  it("stops following a payment NEAR has stopped following, or doesn't know", async () => {
    for (const news of [[{ state: "sent" }, { state: "unclear" }], []]) {
      script([{ result: "sent", id: "op_1" }], news);
      await take("0.10", null, drawer, tell, noWait);
      expect(told.at(-1)).toEqual({ at: "unclear", amount: "0.10" });
      expect(drawer.load()).toBeNull();
    }
  });

  it("leaves a newer payment saved when an older one ends late", async () => {
    script([{ result: "sent", id: "op_1" }], [{ state: "sent" }, { state: "arrived", tx: null, got: null }]);
    const newer: Pending = { walletId: WALLET, grantId: "grant_1", key: "newer", body: "{}", amount: "0.10", own: false, tooMuch: false };
    await take("0.10", null, drawer, tell, async () => drawer.save(newer));
    expect(told.at(-1)).toMatchObject({ at: "arrived" });
    expect(drawer.load()).toEqual(newer);
  });

  it("sends nothing when the phone can't be picked up", async () => {
    vi.stubGlobal("fetch", vi.fn(lost));
    await take("0.10", null, drawer, tell, noWait);
    expect(told.at(-1)).toEqual({ at: "not_sent", amount: "0.10" });
    expect(saved).toEqual([]);
  });
});

describe("paying from an owner's phone", () => {
  const ADDRESS = `0x${"d".repeat(40)}`;
  const from = async (grantId: string) => {
    const key = await createPhoneKey();
    return async () => ({ phone: { walletId: WALLET, grantId, payTo: "https://near.test/withdraw" }, key, clockError: 0 });
  };

  it("signs with the phone's own key and never asks for the public one", async () => {
    script([{ result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    await pay("2", ADDRESS, await from("grant_2"), drawer, tell, noWait);
    expect(told.at(-1)).toMatchObject({ at: "arrived", amount: "2", own: true });
    expect(JSON.parse(sent[0]!.body)).toMatchObject({ recipient: ADDRESS, amount: "2000000000000000000" });
    expect(saved[0]).toMatchObject({ grantId: "grant_2" });
    expect(vi.mocked(fetch).mock.calls.flat()).not.toContain("/api/demo/phone");
  });

  it("sends nothing when the phone can't be read", async () => {
    script([]);
    await pay("2", ADDRESS, () => Promise.reject(new Error()), drawer, tell, noWait);
    expect(told.at(-1)).toEqual({ at: "not_sent", amount: "2" });
    expect(sent).toEqual([]);
  });

  it("sends once when Send is pressed twice", async () => {
    script([{ result: "sent", id: "op_1" }], [{ state: "arrived", tx: null, got: null }]);
    const pickUp = await from("grant_1");
    await Promise.all([pay("2", ADDRESS, pickUp, drawer, tell, noWait), pay("2", ADDRESS, pickUp, drawer, tell, noWait)]);
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
  });

  it("follows the payment on its way, from another tab or before a reload, instead of starting a second", async () => {
    script([{ result: "sent", id: "op_2" }], [{ state: "arrived", tx: null, got: null }]);
    const pickUp = await from("grant_1");
    drawer.save({ walletId: WALLET, grantId: "grant_1", key: "first", body: "{}", amount: "1", own: true, tooMuch: false, id: "op_1" });
    await pay("2", ADDRESS, pickUp, drawer, tell, noWait);
    expect(sent).toEqual([]);
    expect(told.at(-1)).toMatchObject({ at: "arrived", amount: "1" });
    await pay("2", ADDRESS, pickUp, drawer, tell, noWait);
    expect(sent).toHaveLength(1);
  });
});
