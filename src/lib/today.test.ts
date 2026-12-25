import type { StatusResponse } from "@near-intents-agent-api/sdk";
import { describe, expect, it } from "vitest";
import { limitPolicy } from "./limit.ts";
import { spentToday, today } from "./today.ts";
import { USDT, parseUsdt } from "./usdt.ts";

const usd = (text: string) => parseUsdt(text)!;
const NOW = Date.parse("2027-01-05T12:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

type Overrides = { status?: StatusResponse["status"]; amount?: string; started?: number; ended?: number; asset?: string; type?: string; details?: object; dispatched?: boolean };
const payment = ({ status = "SUCCESS", amount = "0.10", started = 1, ended = started, asset = USDT, type = "withdraw", details, dispatched = true }: Overrides = {}) =>
  ({
    type,
    status,
    created_at: hoursAgo(started),
    updated_at: hoursAgo(ended),
    dispatch_committed_at: dispatched ? hoursAgo(started) : null,
    details: { request: { asset, amount: String(usd(amount)) }, ...details },
  }) as unknown as StatusResponse;

const policy = limitPolicy({ daily: usd("1"), each: usd("0.10") });

describe("what the phone has used today", () => {
  it("counts a payment until 24 hours after it completes", () => {
    expect(spentToday([payment({ started: 25, ended: 23.9 })], NOW)).toBe(usd("0.10"));
    expect(spentToday([payment({ started: 25, ended: 24.1 })], NOW)).toBe(0n);
  });

  it.each(["PROCESSING", "QUEUED", "UNCERTAIN", "NEEDS_REVIEW", "PENDING_APPROVAL"] as const)(
    "counts a payment that is still %s, however old it is",
    (status) => expect(spentToday([payment({ status, started: 40 })], NOW)).toBe(usd("0.10")),
  );

  it("doesn't count a failed payment once NEAR has proved it never ran", () => {
    expect(spentToday([payment({ status: "FAILED", details: { never_executed: true } })], NOW)).toBe(0n);
    expect(spentToday([payment({ status: "FAILED", details: { never_submitted: true } })], NOW)).toBe(0n);
    expect(spentToday([payment({ status: "FAILED", dispatched: false })], NOW)).toBe(0n);
  });

  it("counts any other failure for 24 hours, as NEAR does", () => {
    expect(spentToday([payment({ status: "FAILED" })], NOW)).toBe(usd("0.10"));
    expect(spentToday([payment({ status: "FAILED", started: 25, ended: 24.1 })], NOW)).toBe(0n);
  });

  it("counts one that was sent and came back, because it did run", () => {
    expect(spentToday([payment({ status: "REFUNDED" })], NOW)).toBe(usd("0.10"));
  });

  it("ignores money coming in and changes to the rules", () => {
    expect(spentToday([payment({ type: "deposit" }), payment({ type: "policy_update" })], NOW)).toBe(0n);
  });

  it("reads NEAR's own figure when the request doesn't name an amount", () => {
    const priced = { ...payment(), details: { request: { asset: USDT }, amount_in: String(usd("0.05")) } } as unknown as StatusResponse;
    expect(spentToday([priced], NOW)).toBe(usd("0.05"));
  });

  it("won't guess when a payment has no amount at all", () => {
    const blank = { ...payment(), details: { request: { asset: USDT } } } as unknown as StatusResponse;
    expect(() => spentToday([blank], NOW)).toThrow("amount");
  });
});

describe("left today", () => {
  it("is the limit less what was used", () => {
    expect(today(policy, [payment(), payment()], NOW)).toMatchObject({ left: "0.80", limit: "1.00", each: "0.10", moreAt: null });
  });

  it("never goes below zero, and says when more comes back", () => {
    const tenPayments = Array.from({ length: 10 }, (_, i) => payment({ started: 20 - i }));
    expect(today(policy, [...tenPayments, payment({ started: 2 })], NOW)).toMatchObject({
      left: "0.00",
      // The first to go only makes up for what was over the limit. The second brings some back.
      moreAt: new Date(NOW + 5 * 3_600_000).toISOString(),
    });
  });

  it("won't answer without a limit in USDT: that would mean the phone has none", () => {
    expect(() => today({ ...policy, limits: {} }, [], NOW)).toThrow("limit");
  });

  it("is nothing while the wallet is locked", () => {
    expect(today({ ...policy, frozen: true }, [], NOW)).toMatchObject({ left: "0.00", limit: "1.00" });
  });

  it("answers with these fields and nothing else, so a balance can't slip in", () => {
    expect(Object.keys(today(policy, [payment()], NOW)).sort()).toEqual(["each", "hour", "left", "limit", "moreAt", "readAt"]);
  });
});

describe("a wallet that also has a limit for the hour", () => {
  const hourly = limitPolicy({ daily: usd("0.50"), hourly: usd("0.10"), each: usd("0.10") });
  const inMinutes = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

  it("isn't full when nothing left in the last hour, and today's limit still counts the rest", () => {
    expect(today(hourly, [payment({ started: 1.1 })], NOW)).toMatchObject({ left: "0.40", moreAt: null, hour: { limit: "0.10", full: false, moreAt: null } });
  });

  it("is full for an hour after a payment ends, and says until when", () => {
    expect(today(hourly, [payment({ started: 0.5, ended: 0.25 })], NOW)).toMatchObject({ left: "0.40", moreAt: null, hour: { full: true, moreAt: inMinutes(45) } });
  });

  it("is full while a payment is on its way, with no time to give", () => {
    expect(today(hourly, [payment({ status: "PROCESSING", started: 3 })], NOW)).toMatchObject({ left: "0.40", hour: { full: true, moreAt: null } });
  });

  it("waits until a whole payment fits, not just part of one", () => {
    const wide = limitPolicy({ daily: usd("1"), hourly: usd("0.25"), each: usd("0.10") });
    const sent = [payment({ started: 0.75 }), payment({ started: 0.5 })];
    expect(today(wide, sent, NOW)).toMatchObject({ hour: { full: true, moreAt: inMinutes(15) } });
    expect(today(wide, sent.slice(1), NOW)).toMatchObject({ hour: { full: false } });
  });

  it("doesn't promise more of the day before the hour allows it", () => {
    const sent = [24.9, 5, 4, 3, 2].map((started) => payment({ started, ended: Math.min(started, 23.9) }));
    // The day frees up in 6 minutes, but the last payment holds the hour for 30.
    expect(today(hourly, [...sent.slice(0, 4), payment({ started: 0.5 })], NOW)).toMatchObject({ left: "0.00", moreAt: inMinutes(30) });
    expect(today(hourly, sent, NOW)).toMatchObject({ left: "0.00", moreAt: inMinutes(6) });
  });

  it("says nothing about an hour when there's no limit for one", () => {
    expect(today(policy, [payment({ started: 0.1 })], NOW).hour).toBeNull();
  });
});
