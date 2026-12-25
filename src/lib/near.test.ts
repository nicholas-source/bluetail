import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPayment, passOn, paymentUrl, whyNot } from "./near.ts";
import { answerForPhone } from "./refusal.ts";
import { USDT } from "./usdt.ts";

// The spacing is deliberate: the phone signed these exact bytes, so nothing may tidy them on the way.
const payment = {
  walletId: "b".repeat(64),
  body: '{ "amount":"100000000000000000",  "chain":"bsc" }',
  idempotencyKey: "bluetail-0001",
  proof: "header.claims.signature",
};

const answer = (status: number, body: string, headers = {}) => vi.fn<typeof fetch>(async () => new Response(body, { status, headers }));
const refusal = (code: string, meta = {}) => JSON.stringify({ errors: [{ status: "403", code, title: "Refused", layer: "policy", meta }] });

beforeEach(() => vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key"));
afterEach(() => vi.unstubAllEnvs());

describe("passing a payment on", () => {
  it("sends the phone's exact bytes and adds only the partner key", async () => {
    const fetch = answer(202, '{"correlation_id":"op_1","status":"PROCESSING"}');
    vi.stubGlobal("fetch", fetch);

    expect(await passOn(payment)).toMatchObject({ correlation_id: "op_1", status: "PROCESSING" });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`https://api.agentsonintents.com/v1/agents/${payment.walletId}/withdraw`);
    expect(init).toMatchObject({ method: "POST", body: payment.body, redirect: "error" });
    expect(init!.headers).toEqual({
      "Content-Type": "application/json",
      "Idempotency-Key": payment.idempotencyKey,
      "X-API-Key": "partner-key",
      "X-Grant-Proof": payment.proof,
    });
  });

  it("turns NEAR's refusal into the one plain answer", async () => {
    vi.stubGlobal("fetch", answer(400, refusal("insufficient_balance", { available_amount: "41200000000000000000" })));
    const error = await passOn(payment).catch((e: unknown) => e);
    expect(answerForPhone(error)).toEqual({ result: "refused" });
  });

  it.each([
    ["NEAR's door answers instead of NEAR", answer(502, "<html>Bad gateway</html>")],
    ["it was taken, but the answer can't be read", answer(202, "")],
    ["the line drops", vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("fetch failed")))],
  ])("calls it unknown, never safe, when %s", async (_, fetch) => {
    vi.stubGlobal("fetch", fetch);
    const error = await passOn(payment).then(() => null, (e: unknown) => e);
    expect(error).not.toBeNull();
    expect(answerForPhone(error)).toEqual({ result: "unknown" });
  });

  it("won't start without the partner key", async () => {
    vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "");
    const fetch = answer(202, "{}");
    vi.stubGlobal("fetch", fetch);
    await expect(passOn(payment)).rejects.toThrow("NEAR_INTENTS_AGENT_API_KEY");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("what the relay will carry", () => {
  const good = { asset: USDT, amount: "100000000000000000", chain: "bsc", recipient: `0x${"c".repeat(40)}`, async: true };
  const says = (change: object) => isPayment(JSON.stringify({ ...good, ...change }));

  it("a plain payment of any size: too much is NEAR's to refuse", () => {
    expect(says({})).toBe(true);
    expect(says({ amount: `50${"0".repeat(18)}` })).toBe(true);
  });

  it.each([
    ["a preview, which uses up the wallet's daily operations", { dry: true }],
    ["a preview that says it isn't one", { dry: false }],
    ["an extra note", { reference: "hello" }],
    ["another asset", { asset: "nep141:wrap.near" }],
    ["another chain", { chain: "eth" }],
    ["an amount that isn't one", { amount: "-1" }],
    ["a bad address", { recipient: "0xabc" }],
    ["one we'd wait too long for", { async: false }],
  ])("not %s", (_, change) => expect(says(change)).toBe(false));

  it.each(["", "[]", "null", "{}", '{"constructor":1,"a":1,"b":1,"c":1,"d":1}'])("not %s", (body) => expect(isPayment(body)).toBe(false));

  it("goes to one address, however ours was typed", () => {
    vi.stubEnv("NEAR_INTENTS_AGENT_API_URL", "https://near.test/");
    expect(paymentUrl("w")).toBe("https://near.test/v1/agents/w/withdraw");
  });
});

describe("a phone NEAR won't recognise", () => {
  const ask = async (grant: object) => {
    vi.stubGlobal("fetch", answer(401, refusal("grant_proof_invalid")));
    const error = await passOn(payment).catch((e: unknown) => e);
    vi.stubGlobal("fetch", answer(200, JSON.stringify({ data: [{ grant_id: "other", revoked_at: "2026-12-25T00:00:00Z" }, { grant_id: "g", ...grant }] }), { "content-type": "application/json" }));
    return whyNot(error, payment.walletId, "g");
  };
  const later = "2099-01-01T00:00:00Z";

  it("is told when it was cancelled at home, or has run out", async () => {
    expect(await ask({ revoked_at: "2026-12-25T00:00:00Z", expires_at: later })).toEqual({ result: "cancelled" });
    expect(await ask({ revoked_at: null, expires_at: "2026-01-01T00:00:00Z" })).toEqual({ result: "cancelled" });
  });

  it("isn't told that when it still has permission", async () => {
    expect(await ask({ revoked_at: null, expires_at: later })).toEqual({ result: "not_sent" });
  });
});
