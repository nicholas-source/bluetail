import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHomeKey, signWithHomeKey } from "../../scripts/live-test/home-key.ts";
import type { HomeAnswer } from "./home-key.ts";
import { atHome, givePass, newQuestion, questionIn, read, readAnswer, signedByHome, write } from "./home-proof.ts";
import site from "./site.json" with { type: "json" };

const WALLET = "a".repeat(64);
beforeEach(() => vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key"));
afterEach(() => vi.unstubAllEnvs());

const home = createHomeKey(site.origin);
const sign = (challenge: string, key = home) => signWithHomeKey(key, challenge) as unknown as HomeAnswer;

describe("the home key's answer", () => {
  it("is taken when this key signed this question on our address", () => {
    const challenge = newQuestion();
    const answer = readAnswer(sign(challenge))!;
    expect(questionIn(answer)).toBe(challenge);
    expect(signedByHome(answer, { publicKey: home.publicKey, challenge })).toBe(true);
  });

  it("is refused from another key, another site, or for another question", () => {
    const challenge = newQuestion();
    const { publicKey } = home;
    expect(signedByHome(sign(challenge, createHomeKey(site.origin)), { publicKey, challenge })).toBe(false);
    expect(signedByHome(sign(challenge, { ...home, origin: "https://bluetail-wallet.vercel.app.evil.example" }), { publicKey, challenge })).toBe(false);
    expect(signedByHome(sign(challenge, { ...home, rpId: "evil.example" }), { publicKey, challenge })).toBe(false);
    expect(signedByHome(sign(newQuestion()), { publicKey, challenge })).toBe(false);
  });

  it.each([
    ["one that can copy itself", 0b1101],
    ["one given without a fingerprint or PIN", 0b0001],
  ])("is refused from %s", (_, flags) => {
    const challenge = newQuestion();
    const answer = sign(challenge);
    const about = Buffer.from(answer.response.authenticatorData, "base64url");
    about[32] = flags;
    // Signed again over the changed data, so only the flag can be what's refused.
    const signed = signWithHomeKey(home, challenge, flags) as unknown as HomeAnswer;
    expect(signed.response.authenticatorData).toBe(about.toString("base64url"));
    expect(signedByHome(signed, { publicKey: home.publicKey, challenge })).toBe(false);
  });

  it("is refused when we never asked, or asked too long ago", () => {
    expect(questionIn(sign(Buffer.from("anything").toString("base64url")))).toBeNull();
    expect(questionIn(sign(newQuestion(Date.now() - 151_000)))).toBeNull();
    expect(questionIn(sign(Buffer.from(write("pass", { walletId: WALLET }, 60)).toString("base64url")))).toBeNull();
  });

  it.each([null, {}, { id: "x" }, { id: "x", response: { clientDataJSON: "x", authenticatorData: 1, signature: "x" } }])("is refused when it isn't one: %j", (sent) =>
    expect(readAnswer(sent)).toBeNull(),
  );
});

describe("the pass that shows the balance", () => {
  const carrying = (cookie: string) => atHome(new Request("https://bluetail.test/", { headers: { cookie: `other=1; ${cookie.split(";")[0]}` } }));

  it("opens the wallet it was given for", () => expect(carrying(givePass({ walletId: WALLET }))).toEqual({ walletId: WALLET }));

  it("can't be made from a wallet's ID, which the phone knows", () => {
    for (const cookie of ["", WALLET, `__Host-home=${WALLET}`, `__Host-home=${Buffer.from(JSON.stringify({ kind: "pass", until: 9e15, content: { walletId: WALLET } })).toString("base64url")}.AAAA`]) {
      expect(carrying(cookie)).toBeNull();
    }
  });

  it("can't be changed, outlive its time, or be another kind of note", () => {
    const pass = write("pass", { walletId: WALLET }, 60);
    const [text, mark] = pass.split(".") as [string, string];
    const other = Buffer.from(Buffer.from(text, "base64url").toString().replace("aaaa", "bbbb")).toString("base64url");
    expect(read("pass", pass)).toEqual({ walletId: WALLET });
    expect(read("pass", `${other}.${mark}`)).toBeNull();
    expect(read("pass", pass, Date.now() + 61_000)).toBeNull();
    expect(read("ticket", pass)).toBeNull();
  });

  it("stops working when the partner key changes", () => {
    const pass = write("pass", { walletId: WALLET }, 60);
    vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "another-key");
    expect(read("pass", pass)).toBeNull();
  });

  it("never reaches scripts, other sites or plain HTTP", () =>
    expect(givePass({ walletId: WALLET })).toMatch(/^__Host-home=\S+; Path=\/; Max-Age=1800; HttpOnly; Secure; SameSite=Strict$/));
});
