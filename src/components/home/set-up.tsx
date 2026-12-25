"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { HomeKeyError, askHomeKey, makeHomeKey, type HomeKey, type NoKey } from "@/lib/home-key";
import { leaveHome, waitForPhone } from "@/lib/introduce";
import { askForRules, make, readHome } from "@/lib/own-home";
import { checkNumber, newSecret, pairingLink } from "@/lib/pair";
import { checkedAmount } from "@/lib/pay-form";
import type { PublicJwk } from "@/lib/phone-key";
import type { Rules } from "@/lib/set-up";
import site from "@/lib/site.json";
import { parseUsdt, showUsdt } from "@/lib/usdt";
import { QrCode } from "../qr-code";
import { AddMoney } from "./add-money";
import { Inside } from "./inside";

// Setting up at home. Each step, once done, folds into one line, and what's left on the sheet at the
// end is exactly what the home key signs.

/** Kept in this tab, so a reload doesn't leave a home key behind with nothing to open. None of it can spend. */
type Draft = { home?: HomeKey; daily?: string; secret?: string; phone?: PublicJwk; number?: string; agreed?: boolean; ready?: boolean };

const DRAFT = "setting-up";
const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const show = (amount: string) => `$${usd.format(amount as `${number}`)}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const nothing = () => () => {};
type Place = "here" | "phone" | "wrong_address";
function place(): Place {
  type Agent = Navigator & { userAgentData?: { mobile: boolean } };
  const mobile = (navigator as Agent).userAgentData?.mobile ?? /iPhone|iPod|Android.+Mobile/.test(navigator.userAgent);
  return mobile ? "phone" : location.origin === site.origin ? "here" : "wrong_address";
}

export function SetUp() {
  // The page is written before we know what it's opened on, so the browser's answer comes after.
  const where = useSyncExternalStore<Place | null>(nothing, place, () => null);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    const first = setTimeout(() => setDraft(JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}") as Draft));
    return () => clearTimeout(first);
  }, []);

  const save = useCallback((part: Partial<Draft>) => {
    setDraft((now) => {
      const next = { ...now, ...part };
      sessionStorage.setItem(DRAFT, JSON.stringify(next));
      return next;
    });
  }, []);

  if (where === "phone" || where === "wrong_address") {
    return (
      <Frame title="Keep the rest at home.">
        <section className="panel-home">
          <h2 className="font-display text-h2 font-bold">{where === "phone" ? "Open this on a computer" : "Open the real address"}</h2>
          <p className="mt-2 text-pretty">
            {where === "phone"
              ? "The key to your savings has to stay at home, so it’s never made on a phone. On a computer, open "
              : "A home key belongs to one web address for good. Set up your wallet at "}
            <strong className="font-bold [overflow-wrap:anywhere]">{new URL(site.origin).hostname}/setup</strong>.
          </p>
        </section>
      </Frame>
    );
  }

  if (draft?.ready) {
    return (
      <Frame coin title="Your phone can pay now.">
        <Finish daily={draft.daily!} />
      </Frame>
    );
  }

  const at = !draft?.home ? 0 : !draft.daily ? 1 : !draft.agreed ? 2 : 3;
  return (
    <Frame title="Keep the rest at home.">
      <ol className="panel-home steps" aria-label="Setting up" aria-busy={draft === null || undefined}>
        <Step index={0} at={at} name="Home key" done="Made, and it stays here">
          <MakeKey onMade={(home) => save({ home })} />
        </Step>
        <Step index={1} at={at} name="Today’s limit" done={draft?.daily && `${show(draft.daily)} in 24 hours`} onChange={() => save({ daily: undefined })}>
          <ChooseLimit onChosen={(daily) => save({ daily, secret: draft?.secret ?? newSecret() })} />
        </Step>
        <Step index={2} at={at} name="Your phone" done={draft?.number && `The one showing ${draft.number}`} onChange={() => save({ secret: newSecret(), phone: undefined, number: undefined, agreed: undefined })}>
          {draft?.secret && (
            <PairPhone
              key={draft.secret}
              secret={draft.secret}
              phone={draft.phone}
              number={draft.number}
              onFound={(phone, number) => save({ phone, number })}
              onYes={() => save({ agreed: true })}
              onNo={() => save({ secret: newSecret(), phone: undefined, number: undefined })}
            />
          )}
        </Step>
        <Step index={3} at={at} name="Read and sign">
          {at === 3 && <Sign home={draft!.home!} daily={draft!.daily!} phone={draft!.phone!} secret={draft!.secret!} onReady={() => save({ ready: true })} />}
        </Step>
      </ol>
    </Frame>
  );
}

function Frame({ coin = false, title, children }: { coin?: boolean; title: string; children: ReactNode }) {
  return (
    <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
      <h1 className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide">{title}</h1>
      <Inside coin={coin} />
      {children}
    </div>
  );
}

function Step({ index, at, name, done, onChange, children }: { index: number; at: number; name: string; done?: string; onChange?: () => void; children: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null);
  const now = index === at;
  const was = useRef(at);
  useEffect(() => {
    // Only when a step has just been finished: never on arrival.
    if (now && was.current !== at) title.current?.focus();
    was.current = at;
  }, [now, at]);
  return (
    <li className="step" data-now={now || undefined} aria-current={now ? "step" : undefined}>
      <div className="flex min-h-6 items-baseline gap-3">
        <h2 ref={title} tabIndex={-1} className="step-name outline-none">
          {name}
        </h2>
        {index < at && (
          <p className="ml-auto text-right">
            {done}
            {onChange && (
              <button type="button" className="link ml-3 !min-h-6 cursor-pointer" onClick={onChange} aria-label={`Change: ${name}`}>
                Change
              </button>
            )}
          </p>
        )}
      </div>
      {now && <div className="mt-2">{children}</div>}
    </li>
  );
}

const NO_KEY: Record<NoKey, { title: string; text: string }> = {
  copies: {
    title: "That key copies itself.",
    text: "It would turn up on your other devices, and so in the hands of whoever takes your phone. We didn’t use it. Try again and keep it on this computer or a security key, not in a password manager.",
  },
  elsewhere: { title: "That key is on a phone.", text: "Whoever takes the phone would have it. We didn’t use it. Try again and keep it on this computer or a security key." },
  stopped: { title: "No key was made.", text: "The window was closed, or it ran out of time. Try again when you’re ready." },
  unable: { title: "This browser can’t make a home key.", text: "Try another browser, or plug in a security key." },
};

function MakeKey({ onMade }: { onMade: (home: HomeKey) => void }) {
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<NoKey | null>(null);
  async function go() {
    if (busy) return;
    setBusy(true);
    setWhy(null);
    try {
      onMade(await makeHomeKey());
    } catch (error) {
      setWhy(error instanceof HomeKeyError ? error.why : "unable");
    }
    setBusy(false);
  }
  return (
    <>
      <p className="text-pretty">Your computer makes a key and keeps it. Only this key can change what your phone may send. If you lose it, nobody can change the rules again, and neither can we.</p>
      <p className="mt-3 text-pretty">
        When it asks where to save the key, choose <strong className="font-bold">this computer</strong> or a <strong className="font-bold">security key</strong>. Chrome on a Mac calls this computer “Your Chrome profile”.
      </p>
      <Trouble>{why && <><strong className="font-bold">{NO_KEY[why].title}</strong> {NO_KEY[why].text}</>}</Trouble>
      <Main busy={busy} onClick={() => void go()}>
        {busy ? "Waiting for your computer" : why ? "Try again" : "Make the home key"}
      </Main>
    </>
  );
}

const LIMITS = ["5", "10", "20"];

function ChooseLimit({ onChosen }: { onChosen: (daily: string) => void }) {
  const [chosen, setChosen] = useState(LIMITS[0]!);
  const [own, setOwn] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const sum = checkedAmount(chosen === "own" ? own : chosen);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const units = sum && parseUsdt(sum);
    if (units && units >= parseUsdt("0.10")! && units <= parseUsdt("10000")!) return onChosen(sum);
    setProblem(units ? "Choose between $0.10 and $10,000." : "Type an amount, such as 7.50.");
    field.current?.focus();
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="text-pretty">The most your phone can send in 24 hours. It’s also the most someone who takes it can get in a day, so choose what you could stand to lose.</p>
      <fieldset className="mt-4">
        <legend className="sr-only">Today’s limit</legend>
        <div className="grid grid-cols-4 gap-2">
          {[...LIMITS, "own"].map((value) => (
            <label key={value} className="chip">
              <input
                type="radio"
                name={`${id}-limit`}
                value={value}
                checked={chosen === value}
                onChange={() => {
                  setChosen(value);
                  setProblem(null);
                }}
                className="sr-only"
              />
              {value === "own" ? "Other" : `$${value}`}
            </label>
          ))}
        </div>
      </fieldset>
      {chosen === "own" && (
        <>
          <label htmlFor={`${id}-own`} className="mt-4 block font-semibold">
            Your own limit, in dollars
          </label>
          <input
            ref={field}
            id={`${id}-own`}
            autoFocus
            value={own}
            onChange={(event) => {
              setOwn(event.target.value);
              setProblem(null);
            }}
            inputMode="decimal"
            autoComplete="off"
            placeholder="7.50"
            maxLength={9}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-problem` : undefined}
            className="field mt-1 tabular-nums"
          />
        </>
      )}
      <p id={`${id}-problem`} role="alert" className="problem">
        {problem}
      </p>
      <Main type="submit">{sum ? `Set ${show(sum).replace(/\.00$/, "")} a day` : "Set the limit"}</Main>
    </form>
  );
}

function PairPhone({ secret, phone, number, onFound, onYes, onNo }: { secret: string; phone?: PublicJwk; number?: string; onFound: (phone: PublicJwk, number: string) => void; onYes: () => void; onNo: () => void }) {
  const found = useEffectEvent(onFound);
  useEffect(() => {
    if (phone) return;
    const leaving = new AbortController();
    void waitForPhone(secret, leaving.signal)
      .then(async ({ key }) => found(key, await checkNumber(secret, key)))
      .catch(() => {});
    return () => leaving.abort();
  }, [secret, phone]);

  if (number) {
    return (
      <div role="status">
        <p>Does your phone show this number?</p>
        <p className="money text-figure mt-3 mb-1" aria-label={number.split("").join(" ")}>
          {number}
        </p>
        <Main onClick={onYes}>Yes, that’s my phone</Main>
        <button type="button" className="button-quiet mt-3" onClick={onNo}>
          No, make a new code
        </button>
      </div>
    );
  }
  return (
    <div className="pair">
      <div className="qr-frame">
        <QrCode text={pairingLink(site.origin, secret)} label="Code for your phone to scan" />
      </div>
      <div>
        <p className="text-pretty">Scan this with your phone’s camera and open the link. Your phone makes its own key, which can send up to today’s limit and nothing more.</p>
        <p className="mt-3 text-pretty">Don’t share the code. The first phone to scan it is the one you’d be letting in.</p>
        <p className="mt-4 flex items-center gap-2.5 font-semibold" role="status">
          <span className="waiting" aria-hidden /> Waiting for your phone
        </p>
      </div>
    </div>
  );
}

type Signing = "writing" | "unreachable" | "ready" | "signing" | "working" | "slow" | "late" | "failed" | NoKey;

const SIGNING: Partial<Record<Signing, { title: string; text: string }>> = {
  unreachable: { title: "NEAR isn’t answering.", text: "Nothing was signed. Try again in a moment." },
  late: { title: "The time to sign ran out.", text: "Nothing was made. Read the new rules and sign again." },
  failed: { title: "NEAR couldn’t make the wallet.", text: "No money is involved yet. Try again." },
  slow: { title: "NEAR hasn’t finished.", text: "Your signature is safe to send again, and it makes only one wallet." },
  stopped: { title: "Nothing was signed.", text: "The window was closed, or it ran out of time." },
  unable: { title: "The home key didn’t answer.", text: "If it’s on a security key, plug it in and try again." },
  copies: { title: "That key copies itself.", text: "Start again with a key that stays on this computer." },
};

function Sign({ home, daily, phone, secret, onReady }: { home: HomeKey; daily: string; phone: PublicJwk; secret: string; onReady: () => void }) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [state, setState] = useState<Signing>("writing");
  const signed = useRef<(() => Promise<void>) | null>(null);

  const write = useEffectEvent(async (after: Signing) => {
    const written = await askForRules(home, daily, phone).catch(() => null);
    setRules(written);
    setState(written ? after : "unreachable");
  });
  const [round, setRound] = useState<{ after: Signing }>({ after: "ready" });
  useEffect(() => {
    const first = setTimeout(() => void write(round.after));
    return () => clearTimeout(first);
  }, [round]);

  async function sign() {
    if (state === "writing" || state === "signing" || state === "working") return;
    if (state === "slow") return signed.current?.();
    if (!rules || Date.parse(rules.signBefore) - Date.now() < 5_000) {
      setState("writing");
      return setRound({ after: rules ? "late" : "ready" });
    }
    setState("signing");
    try {
      const answer = await askHomeKey(rules.toSign);
      signed.current = async () => {
        setState("working");
        const made = await make(rules.ticket, answer);
        if (made.result === "ready") {
          await leaveHome(secret, { walletId: made.walletId, grantId: made.grantId });
          return onReady();
        }
        if (made.result === "working") return setState("slow");
        // These rules can't be signed again, so NEAR writes new ones.
        setRound({ after: made.result === "late" ? "late" : made.result === "wrong_key" ? "copies" : "failed" });
      };
      await signed.current();
    } catch (error) {
      setState(error instanceof HomeKeyError ? error.why : "slow");
    }
  }

  const busy = state === "writing" || state === "signing" || state === "working";
  const trouble = SIGNING[state];
  return (
    <>
      <ul className="rules">
        <li>
          Your phone can send up to <strong className="font-bold">{show(daily)}</strong> of USDT in any 24 hours, to any address on BNB Chain.
        </li>
        <li>It can do nothing else with your money, and only the home key can change that.</li>
        <li>{rules ? <>Its permission ends on {day(rules.phoneUntil)}.</> : "Its permission lasts a year."}</li>
        <li>Your phone never shows what’s at home, or when money comes in.</li>
      </ul>
      <details className="near-says">
        <summary>What NEAR says you’re signing</summary>
        <p className="mt-2 text-small [overflow-wrap:anywhere]" translate="no">
          {rules?.summary ?? "NEAR is writing it down…"}
        </p>
      </details>
      <p className="mt-4 text-pretty">
        <strong className="font-bold">You could lose what you put in.</strong> This runs on NEAR’s experimental beta, and nobody has audited it. Keep amounts small. It isn’t offered{" "}
        <a href="https://docs.near-intents.org/security-compliance/restricted-jurisdictions" className="underline underline-offset-4">
          in some countries
        </a>
        .
      </p>
      <Trouble>{trouble && <><strong className="font-bold">{trouble.title}</strong> {trouble.text}</>}</Trouble>
      <Main busy={busy} onClick={() => void sign()}>
        {{ writing: "NEAR is writing the rules", signing: "Waiting for your home key", working: "NEAR is putting the limit in force", unreachable: "Try again", slow: "Ask NEAR again" }[state as string] ?? "Accept and sign"}
      </Main>
    </>
  );
}

function Finish({ daily }: { daily: string }) {
  const [units, setUnits] = useState<bigint>(0n);
  const look = useEffectEvent(async () => {
    if (document.hidden) return;
    const read = await readHome().catch(() => null);
    if (read) setUnits(BigInt(read.units));
  });
  useEffect(() => {
    const first = setTimeout(() => void look());
    const timer = setInterval(() => void look(), 8_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return (
    <section className="panel-home">
      <p className="text-lede text-pretty">Up to {show(daily)} in any 24 hours. Everything you add stays here, and your phone won’t show it.</p>
      <h2 className="mt-6 font-display text-h2 font-bold">{units > 0n ? `${show(showUsdt(units))} is at home` : "Add money"}</h2>
      <div className="mt-2">{units > 0n ? <p>It arrived, and it’s yours to spend a little at a time.</p> : <AddMoney units="0" />}</div>
      <Link href="/home/yours" className={`mt-6 ${units > 0n ? "button-main" : "button-quiet"}`} onClick={() => sessionStorage.removeItem(DRAFT)}>
        See what’s at home
      </Link>
    </section>
  );
}

const Trouble = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="trouble">
    {children}
  </p>
);

function Main({ busy = false, type = "button", onClick, children }: { busy?: boolean; type?: "button" | "submit"; onClick?: () => void; children: ReactNode }) {
  return (
    <button type={type} className="button-main mt-5" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={onClick}>
      {busy && <span className="waiting" aria-hidden />}
      {children}
    </button>
  );
}
