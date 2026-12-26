"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { addressProblem } from "@/lib/address";
import { ALLOWED, TOO_MUCH } from "@/lib/amounts";
import { resume, take, type Drawer, type Pending, type TakeState } from "@/lib/take";
import type { Today } from "@/lib/today";
import { parseUsdt } from "@/lib/usdt";
import { Doorway, type DoorwayHandle } from "./doorway";
import { outcome } from "./outcome";
import { StateCoin } from "./state-coin";

const AMOUNTS = [...TOO_MUCH, ALLOWED];
const COIN = parseUsdt("0.10")!;
const POLL = 30_000;

/** What's outside the door. Ten is as many as fit. */
const coinsFor = (left: string) => Math.min(10, Number(parseUsdt(left)! / COIN));

const drawer: Drawer = {
  load: () => JSON.parse(sessionStorage.getItem("taking") ?? "null") as Pending | null,
  save: (pending) => (pending ? sessionStorage.setItem("taking", JSON.stringify(pending)) : sessionStorage.removeItem("taking")),
};

/** The pause between questions to NEAR. Once the page is left it never ends, so nothing goes on asking behind it. */
const pauseWhile = (here: () => boolean) => (ms: number) => new Promise<void>((resolve) => setTimeout(() => here() && resolve(), ms));

async function readNow(): Promise<Today | null> {
  const response = await fetch("/api/demo", { cache: "no-store" }).catch(() => null);
  return response?.ok ? response.json() : null;
}

function buttonLabel(state: TakeState | null, amount: string): string {
  if (state?.at === "asking") return `Asking NEAR for $${state.amount}`;
  if (state?.at === "checking") return `Checking on $${state.amount}`;
  if (state?.at === "sent") return `$${state.amount} is on its way`;
  return `Take $${amount}`;
}

/** The public page's phone: unlocked, with real money in it. `initial` is null when the server couldn't read it. */
export function RobThisPhone({ initial }: { initial: Today | null }) {
  const [today, setToday] = useState(initial);
  const [stale, setStale] = useState(initial === null);
  const [state, setState] = useState<TakeState | null>(null);
  const [amount, setAmount] = useState(AMOUNTS[0]!);
  const [ownAddress, setOwnAddress] = useState<string | null>(null);
  const doorway = useRef<DoorwayHandle>(null);
  const address = useRef<HTMLInputElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const id = useId();

  const busy = state?.at === "asking" || state?.at === "checking" || state?.at === "sent";
  const coins = today && coinsFor(today.left);
  const needsAddress = ownAddress?.trim() === "";

  const refresh = useEffectEvent(async () => {
    // While a payment is on its way the figure and the coins wait for it, and then change together.
    if (busy || document.hidden) return;
    const read = await readNow();
    if (read) setToday(read);
    setStale(!read);
  });

  // What the picture shows right now, for the moment an answer arrives.
  const shown = useRef(0);
  useEffect(() => {
    shown.current = coins ?? 0;
  }, [coins]);

  const turn = useRef(0);
  const tell = useCallback(async (next: TakeState) => {
    const mine = ++turn.current;
    const ended = next.at === "arrived" || next.at === "failed" || next.at === "unclear";
    if (next.at === "asking" || next.at === "checking") doorway.current?.clear();
    if (next.at === "refused") doorway.current?.refuse();
    if (!ended) setState(next);
    if (!ended && next.at !== "refused") return;

    // Each of these answers can change what's left, so it's read again.
    const from = shown.current;
    const leaving = next.at === "arrived" && from > 0;
    const [read] = await Promise.all([readNow(), leaving ? doorway.current?.prepare(from) : null]);
    if (mine !== turn.current) return;
    // The word, the figure and the coins all change in the same frame.
    flushSync(() => {
      if (read) setToday(read);
      setStale(!read);
      if (ended) setState(next);
    });
    if (leaving && read && coinsFor(read.left) < from) doorway.current?.leave(from);
  }, []);

  const visit = useRef(0);
  useEffect(() => {
    const mine = ++visit.current;
    const first = setTimeout(() => {
      void refresh();
      void resume(drawer, tell, pauseWhile(() => mine === visit.current));
    });
    const timer = setInterval(() => void refresh(), POLL);
    const look = () => void refresh();
    document.addEventListener("visibilitychange", look);
    return () => {
      visit.current = mine + 1;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [tell]);

  // On a short screen the answer is below the button, out of sight. Bring it up as soon as money is asked for.
  useEffect(() => {
    if (!state) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    answer.current?.scrollIntoView({ block: "nearest", behavior: calm ? "instant" : "smooth" });
  }, [state]);

  // The next coin's pictures, while NEAR is working.
  useEffect(() => {
    if (state?.at === "sent" && coins) void doorway.current?.prepare(coins);
  }, [state?.at, coins]);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (needsAddress) return address.current?.focus();
    const recipient = ownAddress?.trim() || null;
    if (ownAddress !== null && addressProblem(recipient ?? "")) {
      setState({ at: "bad_address", amount });
      address.current?.focus();
      return;
    }
    const mine = visit.current;
    void take(amount, recipient, drawer, tell, pauseWhile(() => mine === visit.current));
  }

  return (
    <>
      <Doorway ref={doorway} coins={coins} />
      <form
        onSubmit={submit}
        noValidate
        aria-label="This phone"
        className="relative z-10 mt-auto rounded-t-panel bg-surface px-gutter pt-5 pb-foot shadow-sheet beside:mt-8 beside:rounded-panel beside:p-7 beside:shadow-panel"
      >
        <LeftToday today={today} stale={stale} />

        <fieldset className="mt-4" disabled={busy}>
          <legend className="sr-only">How much to take</legend>
          <div className="grid grid-cols-3 gap-2">
            {AMOUNTS.map((value) => (
              <label key={value} className="chip">
                <input
                  type="radio"
                  name={`${id}-amount`}
                  value={value}
                  checked={amount === value}
                  onChange={() => setAmount(value)}
                  className="sr-only"
                />
                ${value}
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="button-main mt-3" aria-disabled={busy || needsAddress || undefined} aria-busy={busy || undefined}>
          {busy && <span className="waiting" aria-hidden />}
          {buttonLabel(state, amount)}
        </button>

        <div ref={answer} className="mt-4 scroll-mb-5">
          <div className="min-h-14" role="status">
            <Answer state={state} today={today} stale={stale} />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden">
            {(state?.at === "refused" || state?.at === "arrived") && (
              // Never loaded ahead of the click: that would bring the balance to this page.
              <Link prefetch={false} href={`/home?${state.at === "arrived" ? "took" : "refused"}=${state.amount}`} className="button-home">
                See what you couldn’t
              </Link>
            )}
            {state?.at === "arrived" && state.tx && (
              <a href={`https://bscscan.com/tx/${state.tx}`} className="link text-small">
                Check it on BscScan
              </a>
            )}
            {ownAddress === null && state?.at !== "arrived" && (
              <button type="button" className="link cursor-pointer text-small" disabled={busy} onClick={() => setOwnAddress("")}>
                Send it to my own address
              </button>
            )}
          </div>

          {ownAddress !== null && (
            <div className="mt-2">
              <label htmlFor={`${id}-address`} className="text-small font-semibold">
                Your BNB Chain address
              </label>
              <p id={`${id}-fee`} className="text-small text-text-muted">
                The fee for sending comes out of what arrives.
              </p>
              <input
                ref={address}
                id={`${id}-address`}
                autoFocus
                value={ownAddress}
                onChange={(event) => setOwnAddress(event.target.value)}
                disabled={busy}
                aria-invalid={state?.at === "bad_address" || undefined}
                aria-describedby={`${id}-fee`}
                placeholder="0x…"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="mt-2 block min-h-12 w-full rounded-control bg-white px-3 inset-ring inset-ring-border aria-invalid:inset-ring-2 aria-invalid:inset-ring-text"
              />
            </div>
          )}
        </div>
      </form>
    </>
  );
}

function LeftToday({ today, stale }: { today: Today | null; stale: boolean }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className="pb-0.5 leading-tight">
        <span className="block text-lede font-bold">Left today</span>
        <span className="text-small text-text-muted">
          {today ? (
            <>
              of a <span className="tabular-nums">${today.limit}</span> limit
              {stale ? (
                <At word="read" iso={today.readAt} />
              ) : today.moreAt ? (
                <At word="more" iso={today.moreAt} />
              ) : (
                today.hour?.moreAt && <At word="next" iso={today.hour.moreAt} />
              )}
            </>
          ) : (
            "Can’t be read right now"
          )}
        </span>
      </h2>
      <p className="money text-figure">{today ? `$${today.left}` : <span aria-label="unknown">$–.––</span>}</p>
    </div>
  );
}

const never = () => () => {};
const clock = (iso: string, timeZone?: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

/** The visitor's own clock. The server doesn't know it, so its page says UTC until the browser takes over. */
function At({ word, iso }: { word: string; iso: string }) {
  const time = useSyncExternalStore(never, () => clock(iso), () => `${clock(iso, "UTC")} UTC`);
  return (
    <>
      ,{" "}
      <span className="whitespace-nowrap">
        {word} at{" "}
        <time dateTime={iso}>{time}</time>
      </span>
    </>
  );
}

/** One place for what the panel has to say: about the payment if there is one, or else about the phone. */
function Answer({ state, today, stale }: { state: TakeState | null; today: Today | null; stale: boolean }) {
  // The day has money left, but the shared wallet's hour doesn't.
  const hour = today?.hour?.full && coinsFor(today.left) > 0 ? today.hour : null;
  const result = state && outcome(state, "visitor", hour !== null && !TOO_MUCH.includes(state.amount));
  if (result)
    return (
      <div className="flex gap-3">
        <StateCoin shape={result.shape} />
        <p className="text-pretty">
          <strong className="font-bold">{result.word}.</strong> {result.text}
          {state.at === "arrived" && today && <span className="sr-only"> Left today: ${today.left}.</span>}
        </p>
      </div>
    );
  if (stale)
    return (
      <p className="text-pretty">
        <strong className="font-bold">We can’t read the wallet right now.</strong> {today ? "That’s the last figure we read." : "We’ll keep asking."} You can still try: NEAR decides, not this page.
      </p>
    );
  if (today && coinsFor(today.left) === 0)
    return (
      <p className="text-pretty">
        <strong className="font-bold">Today’s limit is used up.</strong> Try anyway: NEAR will refuse.
      </p>
    );
  if (hour)
    return (
      <p className="text-pretty">
        <strong className="font-bold">This hour’s ${hour.limit} is taken.</strong> This wallet is shared, so it has a limit for the hour too. Try anyway: NEAR will refuse.
      </p>
    );
  return (
    <p className="text-pretty text-text-muted">
      This phone is unlocked and the USDT is real. <span className="block">What you take goes to our test address.</span>
    </p>
  );
}
