"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { ROOM, gold } from "@/lib/gold";
import type { Home } from "@/lib/home";
import { HomeKeyError, askHomeKey } from "@/lib/home-key";
import { Refusal, askQuestion, lockHome, openHome, readHome } from "@/lib/own-home";
import site from "@/lib/site.json";
import { showUsdt } from "@/lib/usdt";
import { Room } from "../room";
import { AddMoney } from "./add-money";
import { Inside } from "./inside";

type State =
  | { at: "looking" }
  | { at: "locked"; trouble?: "stopped" | "no_wallet" | "unreadable" }
  | { at: "asking" }
  /** `stale` when the last read failed and this is the one before it. */
  | { at: "open"; home: Home; stale: boolean };

const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const TROUBLE = {
  stopped: "Nothing was opened. The window was closed, or it ran out of time.",
  no_wallet: "That key doesn’t open a wallet here. If you have another home key, try that one.",
  unreadable: "NEAR isn’t answering, so home can’t be opened right now. Try again in a moment.",
};

export function YourHome() {
  const [state, setState] = useState<State>({ at: "looking" });

  const look = useEffectEvent(async () => {
    if (document.hidden || state.at === "asking" || state.at === "locked") return;
    try {
      setState({ at: "open", home: await readHome(), stale: false });
    } catch (error) {
      if (error instanceof Refusal && error.status === 401) setState({ at: "locked" });
      else setState(state.at === "open" ? { ...state, stale: true } : { at: "locked", trouble: "unreadable" });
    }
  });
  useEffect(() => {
    const first = setTimeout(() => void look());
    const timer = setInterval(() => void look(), 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  async function open() {
    if (state.at === "asking") return;
    setState({ at: "asking" });
    try {
      await openHome(await askHomeKey(await askQuestion()));
      setState({ at: "open", home: await readHome(), stale: false });
    } catch (error) {
      const trouble = error instanceof HomeKeyError ? "stopped" : error instanceof Refusal && error.status === 403 ? "no_wallet" : "unreadable";
      setState({ at: "locked", trouble });
    }
  }

  if (state.at === "open") {
    const lock = () => void lockHome().then(() => setState({ at: "locked" }));
    return <Opened home={state.home} stale={state.stale} onLock={lock} />;
  }
  const busy = state.at !== "locked";
  return (
    <>
      <Header />
      <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
        <h1 className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide">Welcome home.</h1>
        <Inside coin={false} />
        <section className="panel-home">
          <p className="text-pretty">What’s here only shows after your home key has answered. It locks again after half an hour.</p>
          <p role="alert" className="trouble">
            {state.at === "locked" && state.trouble && TROUBLE[state.trouble]}
          </p>
          <button type="button" className="button-main mt-5" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void open()}>
            {busy && <span className="waiting" aria-hidden />}
            {state.at === "asking" ? "Waiting for your home key" : state.at === "looking" ? "Looking" : "Open with your home key"}
          </button>
          <Link href="/setup" className="link mt-3">
            I don’t have a wallet yet
          </Link>
        </section>
      </div>
    </>
  );
}

const Header = ({ onLock }: { onLock?: () => void }) => (
  <header className="on-picture relative z-10 flex items-center justify-between px-gutter pt-4 beside:justify-start beside:gap-6 beside:pt-8">
    <p className="font-display text-h2 font-bold tracking-tight">{site.name}</p>
    {onLock && (
      <button type="button" className="link cursor-pointer" onClick={onLock}>
        Lock
      </button>
    )}
  </header>
);

function Opened({ home, stale, onLock }: { home: Home; stale: boolean; onLock: () => void }) {
  const [adding, setAdding] = useState(false);
  const units = BigInt(home.units);
  const money = gold(units);
  const total = usd.format(showUsdt(units) as `${number}`);
  const { today, phoneUntil } = home;
  return (
    <>
      <Header onLock={onLock} />
      <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
        <h1 className="relative z-10 mt-3 px-gutter font-display text-h2 font-bold beside:mt-0 beside:px-0">At home</h1>
        <div className="relative z-10 mt-2 px-gutter beside:px-0">
          <p className="money total" style={{ "--characters": total.length + 1 } as React.CSSProperties}>
            <span>${total}</span>
          </p>
          <p className="mt-3 max-w-note text-pretty">
            {stale ? "NEAR isn’t answering. This is from " : "Read from NEAR at "}
            <time dateTime={home.readAt}>{clock(home.readAt)}</time>.{money.full && ` The room holds ${ROOM} stacks of $1.00, and the rest isn’t drawn.`}
          </p>
        </div>
        <Room money={money} />
        <section className="panel-home">
          <h2 className="font-display text-h2 font-bold">Your phone</h2>
          <p className="mt-1 text-pretty">
            {!phoneUntil
              ? "No phone can send from here."
              : today
                ? `It can send $${usd.format(today.left as `${number}`)} more today, of $${usd.format(today.limit as `${number}`)}. Its permission ends on ${day(phoneUntil)}.`
                : "NEAR isn’t saying what it can still send today."}
          </p>
          {adding ? (
            <div className="mt-6">
              <h2 className="mb-2 font-display text-h2 font-bold">Add money</h2>
              <AddMoney units={home.units} />
            </div>
          ) : (
            <button type="button" className="button-main mt-5" onClick={() => setAdding(true)}>
              Add money
            </button>
          )}
        </section>
      </div>
    </>
  );
}
