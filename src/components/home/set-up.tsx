"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useState, useSyncExternalStore, type ReactNode } from "react";
import { HomeKeyError, makeHomeKey, type HomeKey, type NoKey } from "@/lib/home-key";
import { KEEP_UNDER } from "@/lib/amounts";
import { change } from "@/lib/change";
import { leaveHome } from "@/lib/introduce";
import { askForRules, make, readHome } from "@/lib/own-home";
import { newSecret } from "@/lib/pair";
import type { PublicJwk } from "@/lib/phone-key";
import site from "@/lib/site.json";
import { showUsdt } from "@/lib/usdt";
import { Title } from "../title";
import { AddMoney } from "./add-money";
import { ChooseLimit } from "./choose-limit";
import { Inside, loadInside } from "./inside";
import { PairPhone } from "./pair-phone";
import { Main, Step, Trouble, day, show } from "./parts";
import { NearSays, SignButton, useSigning, type Words } from "./signing";

// Setting up at home. Each step, once done, folds into one line, and what's left on the sheet at the
// end is exactly what the home key signs.

/** Kept in this tab, so a reload doesn't leave a home key behind with nothing to open. None of it can spend. */
type Draft = { home?: HomeKey; daily?: string; secret?: string; phone?: PublicJwk; number?: string; agreed?: boolean; ready?: boolean };

const DRAFT = "setting-up";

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
    change(() =>
      setDraft((now) => {
        const next = { ...now, ...part };
        sessionStorage.setItem(DRAFT, JSON.stringify(next));
        return next;
      }),
    );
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
      <Title key={title} className={`${coin ? "title-after" : ""} relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide`}>
        {title}
      </Title>
      <Inside coin={coin} />
      {children}
    </div>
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
      <p className="text-pretty">This computer makes a key and keeps it. Only that key decides what your phone may send.</p>
      <p className="mt-3 text-pretty">
        Save it to <strong className="font-bold">this computer</strong> or a <strong className="font-bold">security key</strong>. Chrome on a Mac says “Your Chrome profile”.
      </p>
      <p className="mt-3 text-pretty">Don’t lose it. Nobody can replace it, not even us. It works only at {new URL(site.origin).hostname}.</p>
      <Trouble>{why && <><strong className="font-bold">{NO_KEY[why].title}</strong> {NO_KEY[why].text}</>}</Trouble>
      <Main busy={busy} onClick={() => void go()}>
        {busy ? "Waiting for your computer" : why ? "Try again" : "Make the home key"}
      </Main>
    </>
  );
}

const WORDS: Words = {
  late: { title: "The time to sign ran out.", text: "Nothing was made. Read the new rules and sign again." },
  failed: { title: "NEAR couldn’t make the wallet.", text: "No money is involved yet. Try again." },
  full: { title: "No more wallets today.", text: "NEAR lets us make a set number a day. Nothing was made. Come back tomorrow." },
  slow: { title: "NEAR hasn’t finished.", text: "Your signature is safe to send again, and it makes only one wallet." },
  copies: { title: "That key copies itself.", text: "Start again with a key that stays on this computer." },
};

function Sign({ home, daily, phone, secret, onReady }: { home: HomeKey; daily: string; phone: PublicJwk; secret: string; onReady: () => void }) {
  const signing = useSigning({
    write: () => askForRules(home, daily, phone),
    send: make,
    onReady: async ({ walletId, grantId }) => {
      await Promise.all([leaveHome(secret, { walletId, grantId }), loadInside(true)]);
      onReady();
    },
  });
  const rules = signing.written;
  return (
    <>
      <ul className="rules">
        <li>
          Your phone can send <strong className="font-bold">{show(daily)}</strong> of USDT in any 24 hours, to any address on BNB Chain.
        </li>
        <li>It can do nothing else, and it stops {rules ? <span className="whitespace-nowrap">on {day(rules.phoneUntil)}</span> : "after a year"}.</li>
        <li>Only the home key can change this.</li>
      </ul>
      <NearSays>{rules?.summary}</NearSays>
      <p className="mt-4 text-pretty">
        <strong className="font-bold">You could lose what you put in.</strong> NEAR’s beta is experimental, and nobody has audited this. Keep it under ${KEEP_UNDER} in all. It isn’t offered{" "}
        <a href="https://docs.near-intents.org/security-compliance/restricted-jurisdictions" className="underline underline-offset-4">
          in some countries
        </a>
        .
      </p>
      {rules && (
        <p className="mt-3 text-pretty">
          Signing accepts <Doc href={rules.terms.near}>NEAR’s Owner Terms</Doc> and <Doc href={rules.terms.outlayer}>OutLayer’s terms</Doc>. OutLayer keeps the wallet for NEAR.
        </p>
      )}
      <SignButton signing={signing} words={WORDS} working="NEAR is putting the limit in force">
        Accept and sign
      </SignButton>
    </>
  );
}

/** In a tab of its own, so reading it doesn't lose a signature that has minutes to live. */
const Doc = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
    {children}
  </a>
);

function Finish({ daily }: { daily: string }) {
  const [units, setUnits] = useState<bigint>(0n);
  const look = useEffectEvent(async () => {
    if (document.hidden) return;
    const read = await readHome().catch(() => null);
    if (!read) return;
    const now = BigInt(read.units);
    if (units === 0n && now > 0n) change(() => setUnits(now));
    else setUnits(now);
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
