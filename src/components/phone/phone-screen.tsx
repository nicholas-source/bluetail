"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { change } from "@/lib/change";
import { CodeUsed, leavePhone, waitForHome } from "@/lib/introduce";
import { drawer, pickUp, readLeft, type Wallet } from "@/lib/own-phone";
import { checkNumber, isSecret } from "@/lib/pair";
import { createPhoneKey } from "@/lib/phone-key";
import { loadPhone, savePhone } from "@/lib/phone-store";
import site from "@/lib/site.json";
import { pay, resume, type TakeState } from "@/lib/take";
import type { Today } from "@/lib/today";
import { parseUsdt } from "@/lib/usdt";
import { outcome } from "../outcome";
import { Spoken } from "../spoken";
import { StateCoin } from "../state-coin";
import { Title } from "../title";
import { Coin } from "./coin";
import { ReceiveView } from "./receive-view";
import { SendView } from "./send-view";

// The owner's phone. Written for whoever is holding it: it shows what's left today and nothing that
// says there's more, here or anywhere else.

type Phone =
  | { at: "opening" }
  /** Never set up. */
  | { at: "new" }
  /** The code was used by another phone, or its time ran out. */
  | { at: "used"; kept: boolean }
  /** The browser won't keep a key, as in some private windows. */
  | { at: "unable" }
  /** It has a wallet, and a code for another was opened. Anyone can send a link, so nothing changes until its holder says so. */
  | { at: "another"; secret: string }
  /** Its key is in the mailbox, or on its way there. `kept` when it still has the wallet from before. */
  | { at: "pairing"; number: string; kept: boolean }
  | { at: "ready"; wallet: Wallet }
  | { at: "cancelled" };

type View = "main" | "send" | "review" | "receive";

const POLL = 30_000;
const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const show = (amount: string) => `$${usd.format(amount as `${number}`)}`;

/** Focus goes back to the button that opened the view just closed. */
const comeBack = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

const pauseWhile = (here: () => boolean) => (ms: number) => new Promise<void>((resolve) => setTimeout(() => here() && resolve(), ms));

export function PhoneScreen() {
  const [phone, setPhone] = useState<Phone>({ at: "opening" });

  const introduce = useCallback(async (scanned: string | null, signal: AbortSignal, agreed = false) => {
    let saved = await loadPhone();
    const secret = scanned ?? saved.pairing?.secret;
    if (!secret) return setPhone(saved.wallet ? { at: "ready", wallet: saved.wallet } : { at: "new" });

    if (saved.pairing?.secret !== secret) {
      if (saved.wallet && !agreed) return setPhone({ at: "another", secret });
      saved = { ...saved, pairing: { secret, key: await createPhoneKey() } };
      await savePhone(saved); // before anyone hears of it, or a closed tab would lose it
    }
    signal.throwIfAborted();
    const { key } = saved.pairing!;
    setPhone({ at: "pairing", number: await checkNumber(secret, key.publicJwk), kept: !!saved.wallet });
    for (;;) {
      try {
        await leavePhone(secret, { key: key.publicJwk });
        break;
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof CodeUsed) {
          await savePhone({ wallet: saved.wallet });
          return setPhone({ at: "used", kept: !!saved.wallet });
        }
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        signal.throwIfAborted();
      }
    }
    const wallet = { ...(await waitForHome(secret, signal)), key };
    signal.throwIfAborted();
    await savePhone({ wallet });
    change(() => setPhone({ at: "ready", wallet }));
  }, []);

  const trying = useRef<AbortController>(null);
  const start = useCallback(
    (secret: string | null, agreed = false) => {
      trying.current?.abort(new Error("starting again"));
      const { signal } = (trying.current = new AbortController());
      introduce(secret, signal, agreed).catch(() => {
        if (!signal.aborted) setPhone({ at: "unable" });
      });
    },
    [introduce],
  );

  useEffect(() => {
    const open = () => {
      const scanned = location.hash.slice(1);
      // Out of the address bar and the history, where it would outlive its use.
      if (scanned) history.replaceState(history.state, "", location.pathname);
      start(isSecret(scanned) ? scanned : null);
    };
    // A code scanned while this page is already open only changes what's after the #.
    const scan = () => isSecret(location.hash.slice(1)) && open();
    const first = setTimeout(open);
    window.addEventListener("hashchange", scan);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", scan);
      trying.current?.abort(new Error("left"));
    };
  }, [start]);

  async function keep() {
    await savePhone({ wallet: (await loadPhone()).wallet });
    start(null);
  }

  if (phone.at === "ready") return <Ready wallet={phone.wallet} onCancelled={() => setPhone({ at: "cancelled" })} />;
  return (
    <Screen coin={phone.at === "pairing" ? <Pairing number={phone.number} /> : null}>
      <Words phone={phone} />
      {phone.at === "another" && (
        <div className="mt-5 grid gap-3">
          <button type="button" className="button-main" onClick={() => void keep()}>
            Keep this wallet
          </button>
          <button type="button" className="button-quiet" onClick={() => start(phone.secret, true)}>
            Use the new code
          </button>
        </div>
      )}
      {(phone.at === "pairing" || phone.at === "used") && phone.kept && (
        <button type="button" className="button-quiet mt-5" onClick={() => void keep()}>
          Keep the wallet I had
        </button>
      )}
    </Screen>
  );
}

/** The coin on the sky, and one sheet under it. */
function Screen({ part = null, coin, children }: { part?: number | null; coin: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="on-picture relative z-10 px-gutter pt-4">
        <Logo />
      </header>
      <Coin part={part}>{coin}</Coin>
      <section className="sheet">{children}</section>
    </>
  );
}

const Pairing = ({ number }: { number: string }) => (
  <>
    <p className="text-lede font-semibold">Check number</p>
    <p className="money coin-figure" style={{ "--characters": 5 } as React.CSSProperties}>
      <Spoken as={number.split("").join(" ")}>{number}</Spoken>
    </p>
  </>
);

function Words({ phone }: { phone: Exclude<Phone, { at: "ready" }> }) {
  switch (phone.at) {
    case "opening":
      return <p className="min-h-28 text-text-muted">Opening this phone…</p>;
    case "pairing":
      return (
        <Says title="Now look at your computer">
          It should show the same number. Finish there, and keep this page open.
          <span className="mt-4 flex items-center gap-2.5 font-semibold text-text">
            <span className="waiting text-today" aria-hidden /> Waiting for your computer
          </span>
        </Says>
      );
    case "new":
      return (
        <Says title="This phone isn’t set up yet">
          On your computer, open <strong className="font-semibold text-text [overflow-wrap:anywhere]">{new URL(site.origin).hostname}/setup</strong>. It shows a code to scan with this phone’s camera.
        </Says>
      );
    case "another":
      return <Says title="This phone already has a wallet">That code sets up a new one, and this phone would stop paying from the wallet it has. Only use it if you made the code yourself, just now.</Says>;
    case "used":
      return <Says title="That code can’t be used again">Another phone may have scanned it first. Make a new code on your computer and scan that one.</Says>;
    case "unable":
      return <Says title="This browser won’t keep a key">Private windows often don’t. Open the code in your phone’s normal browser.</Says>;
    case "cancelled":
      return <Says title="This phone can’t pay any more">It was cancelled, or its time ran out.</Says>;
  }
}

const Says = ({ title, children }: { title: string; children: ReactNode }) => (
  <div role="status" className="min-h-28">
    <Title className="font-display text-h2 font-bold text-balance">{title}</Title>
    <p className="mt-2 text-pretty text-text-muted">{children}</p>
  </div>
);

function Ready({ wallet, onCancelled }: { wallet: Wallet; onCancelled: () => void }) {
  const [today, setToday] = useState<Today | null>(null);
  const [stale, setStale] = useState(false);
  /** Home is changing the rules. */
  const [paused, setPaused] = useState(false);
  const [state, setState] = useState<TakeState | null>(null);
  const [view, setView] = useState<View>("main");
  /** The button that opened the last view. It has focus again once that view is closed. */
  const [opened, setOpened] = useState<"send" | "receive" | null>(null);
  const [typed, setTyped] = useState({ amount: "", address: "" });
  const busy = state?.at === "asking" || state?.at === "checking" || state?.at === "sent";

  const refresh = useCallback(async (): Promise<Today | "paused" | null> => {
    const read = await readLeft(wallet).catch(() => null);
    if (read === "cancelled") {
      onCancelled();
      return null;
    }
    setPaused(read === "paused");
    return read === "paused" ? read : (read?.today ?? null);
  }, [wallet, onCancelled]);

  const look = useEffectEvent(async () => {
    // While a payment is on its way the figure waits for it, and then both change together.
    if (busy || document.hidden) return;
    const read = await refresh();
    if (read) setToday(read === "paused" ? null : read);
    setStale(!read);
  });

  const turn = useRef(0);
  const tell = useCallback(
    async (next: TakeState) => {
      const mine = ++turn.current;
      if (["asking", "checking", "sent"].includes(next.at)) return setState(next);
      const read = await refresh();
      if (mine !== turn.current) return;
      if (read) setToday(read === "paused" ? null : read);
      setStale(!read);
      setState(next);
      if (next.at === "arrived" || next.at === "unclear") setTyped({ amount: "", address: "" });
    },
    [refresh],
  );

  // The payment being written. It's over once it's sent, and the browser's Forward button can't bring it back.
  const draft = useRef(0);

  const visit = useRef(0);
  useEffect(() => {
    const mine = ++visit.current;
    const here = () => mine === visit.current;
    const first = setTimeout(() => {
      void look();
      void resume(drawer, tell, pauseWhile(here), pickUp(wallet));
    });
    const timer = setInterval(() => void look(), POLL);
    const seen = () => void look();
    // The phone's own back gesture goes back a view, not out of the wallet.
    const back = ({ state }: PopStateEvent) => {
      const over = state?.draft !== undefined && state.draft !== draft.current;
      change(() => setView(over ? "main" : ((state?.view as View | undefined) ?? "main")));
    };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("popstate", back);
    return () => {
      visit.current = mine + 1;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("popstate", back);
    };
  }, [tell, wallet]);

  const open = (next: View) => {
    if (next !== "review") setOpened(next as "send" | "receive");
    if (next === "send") draft.current = Date.now();
    history.pushState(next === "receive" ? { view: next } : { view: next, draft: draft.current }, "");
    change(() => setView(next));
  };
  const back = () => history.back();

  function send(amount: string, address: string) {
    if (busy || !draft.current) return; // pressed twice, before the coin was back
    draft.current = 0;
    const mine = visit.current;
    history.go(-2); // back to the coin, where the answer shows
    void pay(amount, address, pickUp(wallet), drawer, tell, pauseWhile(() => mine === visit.current));
  }

  if (view === "receive") return <ReceiveView wallet={wallet} onBack={back} onCancelled={onCancelled} />;
  if (view !== "main") {
    return <SendView review={view === "review"} left={stale ? null : (today?.left ?? null)} limit={stale ? null : (today?.limit ?? null)} typed={typed} onType={setTyped} onReview={() => open("review")} onBack={back} onSend={send} />;
  }

  const part = today && Number((parseUsdt(today.left)! * 1000n) / (parseUsdt(today.limit)! || 1n)) / 1000;
  const result = state && outcome(state, "owner");
  const left = today && show(today.left);
  return (
    <Screen
      part={part}
      coin={
        <>
          <Title quiet={opened !== null} className="text-lede font-semibold">
            Left today
          </Title>
          <p className="money coin-figure" style={{ "--characters": (left?.length ?? 5) + 0.5 } as React.CSSProperties}>
            {left ?? <Spoken as="not known yet">$–.––</Spoken>}
          </p>
          <p className="text-body font-medium">
            {today ? (
              <>
                of <span className="tabular-nums">{show(today.limit)}</span>
              </>
            ) : (
              <span className="invisible">of</span>
            )}
          </p>
        </>
      }
    >
      <div role="status" className="flex min-h-18 flex-col justify-center">
        {paused && !busy ? (
          <p className="text-pretty">
            <strong className="font-bold">Paused.</strong> This phone can’t pay right now. It keeps checking, and shows what’s left as soon as it can.
          </p>
        ) : result ? (
          <div className="answer flex gap-3">
            <StateCoin shape={result.shape} />
            <p className="text-pretty">
              <strong className="font-bold">{result.word}.</strong> {result.text}{" "}
              {state.at === "arrived" && state.tx && (
                <a href={`https://bscscan.com/tx/${state.tx}`} className="link !inline">
                  See it on BscScan
                </a>
              )}
            </p>
          </div>
        ) : (
          <p className="text-pretty text-text-muted">
            <Note today={today} stale={stale} asking={state?.at === "asking" ? state.amount : null} />
          </p>
        )}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button ref={opened === "send" ? comeBack : null} type="button" className="button-main" aria-disabled={busy || paused || undefined} aria-busy={busy || undefined} onClick={() => !busy && !paused && open("send")}>
          {busy && <span className="waiting" aria-hidden />}
          {busy ? "Sending" : "Send"}
        </button>
        <button ref={opened === "receive" ? comeBack : null} type="button" className="button-quiet" onClick={() => open("receive")}>
          Receive
        </button>
      </div>
    </Screen>
  );
}

/** One line about the figure on the coin: how old it is, or when it goes up. */
function Note({ today, stale, asking }: { today: Today | null; stale: boolean; asking: string | null }) {
  if (asking) return <>Asking NEAR to send {show(asking)}.</>;
  if (stale && !today) return <>Can’t reach the wallet right now. Still trying.</>;
  if (stale) return <>Can’t reach the wallet. That’s from {clock(today!.readAt)}.</>;
  if (!today) return <>Reading what’s left today…</>;
  if (today.moreAt) return <>More at {clock(today.moreAt)}{new Date(today.moreAt).getDate() === new Date().getDate() ? "" : " tomorrow"}.</>;
  return <>Nothing sent in the last 24 hours.</>;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
