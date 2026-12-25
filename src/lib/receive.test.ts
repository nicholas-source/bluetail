import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addressFor } from "./receive.ts";

const getHistory = vi.hoisted(() => vi.fn());
const deposit = vi.hoisted(() => vi.fn());
vi.mock(import("./near.ts"), async (original) => ({ ...(await original()), near: () => ({ getHistory, deposit }) as never }));

const OLD = `0x${"a".repeat(40)}`;
const NEW = `0x${"b".repeat(40)}`;
const NOTHING = `0x${"0".repeat(64)}`;
const inDays = (days: number) => new Date(Date.now() + days * 864e5).toISOString();
const waiting = (deposit_address: string, more: object = {}) => ({ type: "deposit", status: "PENDING_DEPOSIT", details: { deposit_address, expires_at: inDays(5), ...more } });

/** What BNB Chain says about any address: how many payments it has made, and the USDT it holds. */
const chain = (sent: string, holds: string) =>
  vi.fn(async (_url: string, init: RequestInit) => Response.json((JSON.parse(init.body as string) as { id: number }[]).map(({ id }) => ({ jsonrpc: "2.0", id, result: id === 1 ? sent : holds })).reverse()));

beforeEach(() => {
  getHistory.mockReset().mockResolvedValue({ data: [waiting(OLD)] });
  deposit.mockReset().mockResolvedValue(waiting(NEW));
});
afterEach(() => vi.unstubAllGlobals());

describe("an address to be paid at", () => {
  it("is offered again while nobody has paid it", async () => {
    vi.stubGlobal("fetch", chain("0x0", NOTHING));
    expect((await addressFor("wallet")).address).toBe(OLD);
    expect(deposit).not.toHaveBeenCalled();
  });

  // Seen on 2026-12-25: NEAR's history went on calling a paid address unpaid for minutes.
  it.each([
    ["money is waiting on it", "0x0", `0x${"0".repeat(63)}1`],
    ["the money has been moved on", "0x2", NOTHING],
  ])("is replaced when %s, even if NEAR's history hasn't noticed", async (_, sent, holds) => {
    vi.stubGlobal("fetch", chain(sent, holds));
    expect((await addressFor("wallet")).address).toBe(NEW);
  });

  it.each([
    ["can't be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["answers with an error", async () => Response.json([{ id: 1, error: {} }, { id: 2, error: {} }])],
    ["answers with half", async () => Response.json([{ id: 1, result: "0x0" }])],
    ["answers with something else", async () => new Response("busy", { status: 503 })],
    ["answers with an empty result", async () => Response.json([{ id: 1, result: "0x" }, { id: 2, result: "0x" }])],
  ])("is replaced when BNB Chain %s", async (_, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    expect((await addressFor("wallet")).address).toBe(NEW);
  });

  it.each([
    ["seen", { deposit_seen_at: inDays(0) }],
    ["about to close", { expires_at: inDays(0.1) }],
    ["in need of a memo", { memo: "7" }],
  ])("isn't offered when it's %s", async (_, more) => {
    vi.stubGlobal("fetch", chain("0x0", NOTHING));
    getHistory.mockResolvedValue({ data: [waiting(OLD, more)] });
    expect((await addressFor("wallet")).address).toBe(NEW);
  });

  it("fails out loud when NEAR gives nothing usable", async () => {
    vi.stubGlobal("fetch", chain("0x0", NOTHING));
    getHistory.mockResolvedValue({ data: [] });
    deposit.mockResolvedValue(waiting("not an address"));
    await expect(addressFor("wallet")).rejects.toThrow("NEAR gave no address.");
  });
});
