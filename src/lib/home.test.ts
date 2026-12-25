import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHomeKey, signWithHomeKey } from "../../scripts/live-test/home-key.ts";
import type { HomeAnswer } from "./home-key.ts";
import { newQuestion } from "./home-proof.ts";
import { findHome } from "./home.ts";
import { nameFor } from "./set-up.ts";
import site from "./site.json" with { type: "json" };

const listAgents = vi.hoisted(() => vi.fn());
vi.mock(import("./near.ts"), async (original) => ({ ...(await original()), near: () => ({ listAgents }) as never }));

beforeEach(() => vi.stubEnv("NEAR_INTENTS_AGENT_API_KEY", "partner-key"));
afterEach(() => vi.unstubAllEnvs());

const home = createHomeKey(site.origin);
const wallet = (id: string, more: object = {}, key = home) => ({
  id,
  status: "ACTIVE",
  created_at: "2026-12-25T10:00:00Z",
  owner: { type: "passkey", credential_id: home.credentialId, public_key: key.publicKey },
  ...more,
});
const answer = (challenge = newQuestion()) => signWithHomeKey(home, challenge) as unknown as HomeAnswer;

describe("finding the wallet a home key opens", () => {
  it("asks for that key's wallets only, and takes the newest", async () => {
    listAgents.mockResolvedValue({ data: [wallet("old"), wallet("new", { created_at: "2026-12-26T10:00:00Z" })] });
    expect(await findHome(answer())).toBe("new");
    expect(listAgents).toHaveBeenCalledWith({ external_user_id: nameFor(home.credentialId) });
  });

  it("opens nothing owned by another key, even one with the same ID", async () => {
    listAgents.mockResolvedValue({ data: [wallet("theirs", {}, createHomeKey(site.origin))] });
    expect(await findHome(answer())).toBeNull();
  });

  it("opens nothing that isn't active, or has no owner", async () => {
    listAgents.mockResolvedValue({ data: [wallet("closed", { status: "DISABLED" }), wallet("ownerless", { owner: null })] });
    expect(await findHome(answer())).toBeNull();
  });

  it("doesn't even ask NEAR when the question wasn't ours", async () => {
    listAgents.mockClear();
    expect(await findHome(answer(Buffer.from("made up").toString("base64url")))).toBeNull();
    expect(listAgents).not.toHaveBeenCalled();
  });
});
