import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { passOn } from "./near.ts";
import { answerForPhone } from "./refusal.ts";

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
