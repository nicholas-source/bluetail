"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { HomeKeyError, askHomeKey, type HomeAnswer, type NoKey, type WhatToSign } from "@/lib/home-key";
import { Refusal } from "@/lib/own-home";
import { Main, Trouble, clock } from "./parts";

// Every signature at home goes the same way: NEAR writes it down, the owner reads it, the home key
// signs it, and it's done when NEAR says so.

type Written = { ticket: string; toSign: WhatToSign; summary: string; signBefore: string };
type Answer = { result: "ready" } | { result: "working" | "late" | "wrong_key" | "failed" | "full" } | { result: "wait"; until: string | null };
type At = "writing" | "unreachable" | "ready" | "signing" | "working" | "slow" | "late" | "failed" | "full" | "wait" | NoKey;

export type Words = Partial<Record<At, { title: string; text: string }>>;

type Work<W, A> = {
  write: () => Promise<W>;
  send: (ticket: string, answer: HomeAnswer) => Promise<A>;
  onReady: (done: Extract<A, { result: "ready" }>) => void | Promise<void>;
};

export function useSigning<W extends Written, A extends Answer>({ write, send, onReady }: Work<W, A>) {
  const [written, setWritten] = useState<W | null>(null);
  const [at, setAt] = useState<At>("writing");
  const [until, setUntil] = useState<string | null>(null);
  const again = useRef<(() => Promise<void>) | null>(null);

  const [round, setRound] = useState<{ after: At }>({ after: "ready" });
  const ask = useEffectEvent(async (after: At) => {
    const next = await write().catch((error: unknown) => (error instanceof Refusal && error.status === 409 ? "full" : null));
    setWritten(next === "full" ? null : next);
    setAt(next === "full" ? "full" : next ? after : "unreachable");
  });
  useEffect(() => {
    const first = setTimeout(() => void ask(round.after));
    return () => clearTimeout(first);
  }, [round]);

  /** A signature works on one text only, so anything but "ask again" needs a new one. */
  const rewrite = (after: At) => {
    setAt("writing");
    setRound({ after });
  };

  async function sign() {
    if (at === "writing" || at === "signing" || at === "working") return;
    if (at === "slow") return again.current?.();
    if (!written || Date.parse(written.signBefore) - Date.now() < 5_000) return rewrite(written ? "late" : "ready");
    setAt("signing");
    try {
      const answer = await askHomeKey(written.toSign);
      again.current = async () => {
        setAt("working");
        try {
          const done = await send(written.ticket, answer);
          if (done.result === "ready") return await onReady(done as Extract<A, { result: "ready" }>);
          if (done.result === "working") return setAt("slow");
          if (done.result === "wait") setUntil(done.until);
          rewrite(done.result === "wrong_key" ? "copies" : done.result);
        } catch {
          setAt("slow");
        }
      };
      await again.current();
    } catch (error) {
      setAt(error instanceof HomeKeyError ? error.why : "unable");
    }
  }

  return { written, at, until, sign };
}

const USUAL: Words = {
  unreachable: { title: "NEAR isn’t answering.", text: "Nothing was signed. Try again in a moment." },
  late: { title: "That can’t be signed any more.", text: "Nothing changed. Read it again and sign." },
  failed: { title: "NEAR couldn’t do that.", text: "Nothing changed. Try again." },
  slow: { title: "NEAR hasn’t finished.", text: "Your signature is safe to send again, and it only counts once." },
  stopped: { title: "Nothing was signed.", text: "The window was closed, or it ran out of time." },
  unable: { title: "The home key didn’t answer.", text: "If it’s on a security key, plug it in and try again." },
  copies: { title: "That key copies itself.", text: "Nothing changed. Use the home key this wallet was made with." },
};

export function SignButton({ signing: { at, until, sign }, words, working, children }: { signing: Pick<ReturnType<typeof useSigning>, "at" | "until" | "sign">; words?: Words; working: string; children: ReactNode }) {
  const wait = { title: "NEAR isn’t ready for another change.", text: until ? `It takes one every few minutes. Sign again at ${clock(until)}.` : "It takes one every few minutes. Try again soon." };
  const trouble = at === "wait" ? wait : (words?.[at] ?? USUAL[at]);
  const says: Partial<Record<At, string>> = { writing: "NEAR is writing it down", signing: "Waiting for your home key", working, unreachable: "Try again", full: "Try again", slow: "Ask NEAR again" };
  return (
    <>
      <Trouble>
        {trouble && (
          <>
            <strong className="font-bold">{trouble.title}</strong> {trouble.text}
          </>
        )}
      </Trouble>
      <Main busy={at === "writing" || at === "signing" || at === "working"} onClick={() => void sign()}>
        {says[at] ?? children}
      </Main>
    </>
  );
}

export const NearSays = ({ children }: { children?: string }) => (
  <details className="near-says">
    <summary>What NEAR says you’re signing</summary>
    <p className="mt-2 text-small [overflow-wrap:anywhere]" translate="no">
      {children ?? "NEAR is writing it down…"}
    </p>
  </details>
);
