"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { change } from "@/lib/change";
import { ROOM, gold } from "@/lib/gold";
import type { Home } from "@/lib/home";
import { HomeKeyError, askHomeKey } from "@/lib/home-key";
import { Refusal, askQuestion, homeDrawer, lockHome, openHome, readHome } from "@/lib/own-home";
import site from "@/lib/site.json";
import { showUsdt } from "@/lib/usdt";
import { Room, loadRoom } from "../room";
import { Title } from "../title";
import { AddMoney } from "./add-money";
import { CancelPhone, ChangeLimit, LetIn, NotYet, PutBack, View } from "./controls";
import { Inside } from "./inside";
import { clock, day, show } from "./parts";
import { SendFromHome } from "./send-from-home";

type State =
  | { at: "looking" }
  | { at: "locked"; trouble?: "stopped" | "no_wallet" | "unreadable" }
  | { at: "asking" }
  /** `stale` when the last read failed and this is the one before it. */
  | { at: "open"; home: Home; stale: boolean };


const TROUBLE = {
  stopped: "Nothing was opened. The window was closed, or it ran out of time.",
  no_wallet: "That key doesn’t open a wallet here. If you have another home key, try that one.",
  unreadable: "NEAR isn’t answering, so home can’t be opened right now. Try again in a moment.",
};

export function YourHome() {
  const [state, setState] = useState<State>({ at: "looking" });

  /** Counts up when home is locked, so an answer that was already on its way can't open it again. */
  const locks = useRef(0);

  const look = useEffectEvent(async () => {
    if (document.hidden || state.at === "asking" || state.at === "locked") return;
    const mine = locks.current;
    try {
      const home = await readHome();
      if (mine !== locks.current) return;
      const next = () => setState({ at: "open", home, stale: false });
      // Only when there's something new to see: the same answer every ten seconds changes nothing.
      if (state.at === "open" && state.home.units === home.units) return next();
      await loadRoom(gold(BigInt(home.units)));
      if (mine === locks.current) change(next);
    } catch (error) {
      if (mine !== locks.current) return;
      if (error instanceof Refusal && error.status === 401) change(() => setState({ at: "locked" }));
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

  const again = useCallback(() => {
    const mine = locks.current;
    void readHome().then((home) => mine === locks.current && setState({ at: "open", home, stale: false }), () => {});
  }, []);

  async function open() {
    if (state.at === "asking") return;
    setState({ at: "asking" });
    try {
      await openHome(await askHomeKey(await askQuestion()));
      const home = await readHome();
      await loadRoom(gold(BigInt(home.units)));
      change(() => setState({ at: "open", home, stale: false }));
    } catch (error) {
      const trouble = error instanceof HomeKeyError ? "stopped" : error instanceof Refusal && error.status === 403 ? "no_wallet" : "unreadable";
      setState({ at: "locked", trouble });
    }
  }

  if (state.at === "open") {
    const lock = () => {
      locks.current++;
      void lockHome().catch(() => {}).then(() => change(() => setState({ at: "locked" })));
    };
    return <Opened home={state.home} stale={state.stale} onLock={lock} onChanged={again} />;
  }
  const busy = state.at !== "locked";
  return (
    <>
      <Header />
      <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
        <Title className="title-after relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide">Welcome home.</Title>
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
      <button type="button" className="link -my-2 cursor-pointer" onClick={onLock}>
        Lock
      </button>
    )}
  </header>
);

type Showing = "main" | "send" | "add" | "limit" | "cancel" | "phone" | "back";

function Opened({ home, stale, onLock, onChanged }: { home: Home; stale: boolean; onLock: () => void; onChanged: () => void }) {
  // A payment that was on its way when the page was closed is the first thing to see.
  const [showing, setShowing] = useState<Showing>(() => (homeDrawer.load() ? "send" : "main"));
  const [said, setSaid] = useState<string | null>(null);
  const units = BigInt(home.units);
  const money = gold(units);
  const total = show(showUsdt(units));

  /** The view just left: its button has focus again. */
  const [from, setFrom] = useState<Showing | null>(null);
  const turnTo = (next: Showing, what: string | null) =>
    change(() => {
      setFrom(showing);
      setSaid(what);
      setShowing(next);
    });
  const go = (next: Showing) => turnTo(next, null);
  const back = () => go("main");
  const done = (what: string) => {
    turnTo("main", what);
    onChanged();
  };

  return (
    <>
      <Header onLock={onLock} />
      <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
        <Title className="relative z-10 mt-3 px-gutter font-display text-h2 font-bold beside:mt-0 beside:px-0">At home</Title>
        <div className="home-total relative z-10 mt-2 px-gutter beside:px-0">
          <p className="money total" style={{ "--characters": total.length } as React.CSSProperties}>
            <span>{total}</span>
          </p>
          <p className="mt-3 max-w-note text-pretty">
            {stale ? "NEAR isn’t answering. This is from " : "Read from NEAR at "}
            <time dateTime={home.readAt}>{clock(home.readAt)}</time>.{money.full && ` The room holds ${ROOM} stacks of $1.00, and the rest isn’t drawn.`}
          </p>
        </div>
        <Room money={money} />
        <section className="panel-home" aria-label="What you can do at home">
          {showing === "main" && <Main home={home} said={said} from={from} onGo={go} />}
          {showing === "send" && <SendFromHome home={home} onBack={back} onPaid={onChanged} />}
          {showing === "add" && (
            <View title="Add money" onBack={back}>
              <AddMoney units={home.units} />
            </View>
          )}
          {showing === "limit" && <ChangeLimit limit={limitOf(home)} changeAt={home.changeAt} onBack={back} onDone={done} />}
          {showing === "cancel" && <CancelPhone onBack={back} onDone={done} />}
          {showing === "phone" && <LetIn home={home} onBack={back} onDone={done} />}
          {showing === "back" && <PutBack limit={limitOf(home)!} phone={!!home.phone} onBack={back} onDone={done} />}
        </section>
      </div>
    </>
  );
}

const limitOf = ({ rules, today }: Home): string | null => ("limit" in rules ? rules.limit : (today?.limit ?? null));

function Main({ home, said, from, onGo }: { home: Home; said: string | null; from: Showing | null; onGo: (next: Showing) => void }) {
  const { rules, today, phone, changeAt } = home;
  const limit = limitOf(home);
  const empty = home.units === "0";
  const off = rules.at === "one_payment" || rules.at === "failed";

  const news = useRef<HTMLParagraphElement>(null);
  const arrive = useEffectEvent(() => {
    if (!from) return;
    const button = !said && document.querySelector<HTMLElement>(`[data-go="${from}"]`);
    (button || news.current)?.focus();
  });
  useEffect(() => arrive(), []);

  return (
    <>
      <p ref={news} tabIndex={-1} role="status" className="said outline-none">
        {said}
      </p>
      {off && limit && (
        <div className="mb-6">
          <h2 className="font-display text-h2 font-bold">{phone ? "Your phone is paused" : "Today’s limit is off"}</h2>
          <p className="mt-1 text-pretty">
            {rules.at === "failed"
              ? "NEAR couldn’t put the last change in force. Sign the limit again."
              : `Since the last payment from home, money can only leave for ${rules.to.slice(0, 6)}…${rules.to.slice(-4)}. ${phone ? "Your phone can’t pay until you put its limit back." : "Put the limit back before you let in a phone."}`}
          </p>
          {changeAt ? (
            <NotYet at={changeAt} />
          ) : (
            <button type="button" className="button-main mt-4" data-go="back" onClick={() => onGo("back")}>
              {phone ? "Let it pay again" : "Put the limit back"}
            </button>
          )}
        </div>
      )}
      <div className={`grid gap-3 ${empty ? "" : "grid-cols-2"}`}>
        {!empty && (
          <button type="button" className={off ? "button-quiet" : "button-main"} data-go="send" onClick={() => onGo("send")}>
            Send
          </button>
        )}
        <button type="button" className={empty && !off ? "button-main" : "button-quiet"} data-go="add" onClick={() => onGo("add")}>
          Add money
        </button>
      </div>
      <dl className="facts">
        <div>
          <dt>Today’s limit</dt>
          <dd>
            <span>{rules.at === "changing" ? "Changing now" : limit ? show(limit) : "Not known"}</span>
            {rules.at !== "changing" && (
              <button type="button" className="link" data-go="limit" onClick={() => onGo("limit")} aria-label="Change today’s limit">
                Change
              </button>
            )}
          </dd>
        </div>
        <div>
          <dt>Your phone</dt>
          <dd>
            <span>{!phone ? "None can send" : off ? "Paused" : today ? `${show(today.left)} left today` : rules.at === "changing" ? "Waiting for NEAR" : "NEAR isn’t saying"}</span>
            {!phone && (
              <button type="button" className="link" data-go="phone" onClick={() => onGo("phone")} aria-label="Let in a phone">
                Let one in
              </button>
            )}
          </dd>
          {phone && (
            <dd className="facts-more">
              <span className="mr-auto text-small">Until {day(phone.until)}</span>
              <button type="button" className="link" data-go="phone" onClick={() => onGo("phone")} aria-label="Replace your phone">
                Replace
              </button>
              <button type="button" className="link" data-go="cancel" onClick={() => onGo("cancel")} aria-label="Cancel your phone">
                Cancel
              </button>
            </dd>
          )}
        </div>
      </dl>
    </>
  );
}
