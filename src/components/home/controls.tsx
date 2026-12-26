"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { change } from "@/lib/change";
import type { Home } from "@/lib/home";
import { leaveHome } from "@/lib/introduce";
import { askForLimit, askToLetIn, cancelPhone, makeChange } from "@/lib/own-home";
import { newSecret } from "@/lib/pair";
import type { PublicJwk } from "@/lib/phone-key";
import { ChooseLimit } from "./choose-limit";
import { PairPhone } from "./pair-phone";
import { Main, Trouble, clock, day, show } from "./parts";
import { NearSays, SignButton, useSigning } from "./signing";

// What only home can do about the phone. Each one takes over the sheet, says what will change, and
// gives the sheet back when it's done.

export function View({ title, onBack, children }: { title: string; onBack?: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [title]);
  return (
    <>
      <div className="flex min-h-6 items-baseline justify-between gap-4">
        <h2 ref={heading} tabIndex={-1} className="font-display text-h2 font-bold outline-none">
          {title}
        </h2>
        {onBack && (
          <button type="button" className="link !min-h-6 cursor-pointer" onClick={onBack}>
            Back
          </button>
        )}
      </div>
      <div className="mt-2">{children}</div>
    </>
  );
}

type Leave = { onBack: () => void; onDone: (said: string) => void };

/** NEAR takes one change of rules every few minutes, so sometimes the next one has to wait. */
export const NotYet = ({ at }: { at: string }) => (
  <p className="trouble" role="status">
    <strong className="font-bold">NEAR takes one change of rules every few minutes.</strong> The next one can be signed at <time dateTime={at}>{clock(at)}</time>.
  </p>
);

export function ChangeLimit({ limit, changeAt, onBack, onDone }: Leave & { limit: string | null; changeAt: string | null }) {
  const [daily, setDaily] = useState<string | null>(null);
  return (
    <View title={daily ? "Read and sign" : "Change the limit"} onBack={daily ? () => change(() => setDaily(null)) : onBack}>
      {daily ? <SignLimit daily={daily} was={limit} onDone={onDone} /> : changeAt ? <NotYet at={changeAt} /> : <ChooseLimit now={limit} onChosen={(next) => change(() => setDaily(next))} />}
    </View>
  );
}

function SignLimit({ daily, was, onDone }: { daily: string; was: string | null; onDone: Leave["onDone"] }) {
  const signing = useSigning({ write: () => askForLimit(daily), send: makeChange, onReady: () => onDone(`Today’s limit is now ${show(daily)}.`) });
  return (
    <>
      <ul className="rules">
        <li>
          Your phone can send up to <strong className="font-bold">{show(daily)}</strong> of USDT in any 24 hours{was && `, instead of ${show(was)}`}.
        </li>
        <li>What it sent in the last 24 hours still counts.</li>
        <li>It can’t pay while NEAR makes the change, which can take a minute or two.</li>
      </ul>
      <NearSays>{signing.written?.summary}</NearSays>
      <SignButton signing={signing} working="NEAR is putting the limit in force">
        Sign the new limit
      </SignButton>
    </>
  );
}

/** After a payment from home, or a change that failed: the everyday limit again. */
export function PutBack({ limit, phone, onBack, onDone }: Leave & { limit: string; phone: boolean }) {
  const signing = useSigning({ write: () => askForLimit(null), send: makeChange, onReady: () => onDone(phone ? "Your phone can pay again." : `Today’s limit is ${show(limit)} again.`) });
  return (
    <View title={phone ? "Let your phone pay again" : "Put the limit back"} onBack={onBack}>
      <ul className="rules">
        <li>
          {phone ? "Your phone" : "A phone you let in"} can send up to <strong className="font-bold">{show(limit)}</strong> of USDT in any 24 hours, to any address on BNB Chain.
        </li>
        <li>What left from home in the last 24 hours counts too, so there may be nothing left today.</li>
      </ul>
      <NearSays>{signing.written?.summary}</NearSays>
      <SignButton signing={signing} working="NEAR is putting the limit in force">
        Sign the limit
      </SignButton>
    </View>
  );
}

export function CancelPhone({ onBack, onDone }: Leave) {
  const [at, setAt] = useState<"asking" | "working" | "unreachable">("asking");
  async function go() {
    if (at === "working") return;
    setAt("working");
    await cancelPhone().then(
      () => onDone("The phone is cancelled. It can’t send any more."),
      () => setAt("unreachable"),
    );
  }
  return (
    <View title="Cancel your phone?">
      <p className="text-pretty">It can’t send anything after this, wherever it is. Your money stays here, and you can let in another phone with your home key.</p>
      <p className="mt-3 text-pretty">A payment that has already left can’t be called back.</p>
      <Trouble>
        {at === "unreachable" && (
          <>
            <strong className="font-bold">NEAR isn’t answering.</strong> Your phone may still be able to send. Try again now.
          </>
        )}
      </Trouble>
      <Main busy={at === "working"} onClick={() => void go()}>
        {at === "working" ? "Cancelling" : at === "unreachable" ? "Try again" : "Cancel the phone"}
      </Main>
      <button type="button" className="button-quiet mt-3" onClick={onBack}>
        Keep it
      </button>
    </View>
  );
}

export function LetIn({ home, onBack, onDone }: Leave & { home: Home }) {
  const [secret, setSecret] = useState(newSecret);
  const [phone, setPhone] = useState<{ key: PublicJwk; number: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const afresh = () =>
    change(() => {
      setSecret(newSecret());
      setPhone(null);
      setAgreed(false);
    });
  if (agreed && phone) {
    return (
      <View title="Read and sign" onBack={afresh}>
        <SignPhone home={home} phone={phone.key} secret={secret} onDone={onDone} />
      </View>
    );
  }
  return (
    <View title={home.phone ? "Replace your phone" : "Let in a phone"} onBack={onBack}>
      <PairPhone
        key={secret}
        secret={secret}
        phone={phone?.key}
        number={phone?.number}
        onFound={(key, number) => change(() => setPhone({ key, number }))}
        onYes={() => change(() => setAgreed(true))}
        onNo={afresh}
      />
    </View>
  );
}

function SignPhone({ home, phone, secret, onDone }: { home: Home; phone: PublicJwk; secret: string; onDone: Leave["onDone"] }) {
  const signing = useSigning({
    write: () => askToLetIn("phone", phone),
    send: makeChange,
    onReady: async ({ grant }) => {
      if (!grant) throw new Error("NEAR didn't say which permission it made.");
      await leaveHome(secret, grant);
      onDone(home.rules.at === "everyday" ? "Your new phone can pay now." : "Your new phone is in. It can pay once the limit is back.");
    },
  });
  const limit = home.today?.limit ?? ("limit" in home.rules ? home.rules.limit : null);
  return (
    <>
      <ul className="rules">
        <li>
          This phone can send up to {limit ? <strong className="font-bold">{show(limit)}</strong> : "today’s limit"} of USDT in any 24 hours, and nothing more.
        </li>
        {home.phone && <li>The phone you have now stops working for good.</li>}
        <li>{signing.written ? <>Its permission ends on {day(signing.written.until)}.</> : "Its permission lasts a year."}</li>
      </ul>
      <NearSays>{signing.written?.summary}</NearSays>
      <SignButton signing={signing} working="NEAR is letting your phone in">
        Sign and let it in
      </SignButton>
    </>
  );
}
