"use client";

import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, type RefObject } from "react";
import { withCapitals } from "@/lib/address";
import { USUAL_FEE } from "@/lib/amounts";
import { change } from "@/lib/change";
import type { Home } from "@/lib/home";
import { askForPayment, askToLetIn, forgetComputer, homeDrawer, makeChange, pickUpAtHome } from "@/lib/own-home";
import { checkedAmount, problemsIn, type Problems, type Typed } from "@/lib/pay-form";
import { createPhoneKey, type PhoneKey } from "@/lib/phone-key";
import { dropComputer, loadComputer, saveComputer, type FromComputer } from "@/lib/phone-store";
import { pay, resume, type TakeState } from "@/lib/take";
import { parseUsdt, showUsdt } from "@/lib/usdt";
import { Address } from "../address-to-copy";
import { outcome } from "../outcome";
import { StateCoin } from "../state-coin";
import { NotYet, View } from "./controls";
import { Main, Step, show } from "./parts";
import { NearSays, SignButton, useSigning } from "./signing";

// Sending what the phone can't: past today's limit, up to everything. The home key signs twice, once
// for this computer and once for this payment, and what it signs leads to one address (D-023).

type Payment = { amount: string; to: string };
const OVER = ["arrived", "failed", "unclear", "refused", "cancelled", "bad_address", "too_small"];
const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The rules in force are the ones signed for this payment. */
const opened = ({ rules }: Home, { amount, to }: Payment) => rules.at === "one_payment" && rules.amount === amount && rules.to === to;

/** Stops following a payment when the page is left. It's picked up again on the next visit. */
const whileHere = (visit: RefObject<number>) => {
  const mine = visit.current;
  return (ms: number) => new Promise<void>((resolve) => setTimeout(() => mine === visit.current && resolve(), ms));
};

export function SendFromHome({ home, onBack, onPaid }: { home: Home; onBack: () => void; onPaid: () => void }) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [computer, setComputer] = useState<FromComputer | null>(null);
  const [state, setState] = useState<TakeState | null>(null);
  const [looked, setLooked] = useState(false);
  const visit = useRef(0);

  const tell = useCallback(
    async (next: TakeState) => {
      if (OVER.includes(next.at)) {
        // Its hour isn't needed any more. If this doesn't get through, it still ends by itself.
        await Promise.all([forgetComputer().catch(() => {}), dropComputer().catch(() => {})]);
        onPaid();
      }
      if (next.at === "not_sent") {
        const kept = await loadComputer().catch(() => null);
        if (kept) await saveComputer({ ...kept, sent: false }).catch(() => {});
      }
      setState(next);
    },
    [onPaid],
  );

  /** A payment from before a reload, or one that was signed for and never sent. */
  const lookFor = useEffectEvent(async () => {
    const kept = await loadComputer().catch(() => null);
    const going = homeDrawer.load();
    if (going) {
      setPayment({ amount: going.amount, to: JSON.parse(going.body).recipient });
      void resume(homeDrawer, tell, whileHere(visit), kept ? pickUpAtHome(kept) : () => Promise.reject(new Error("This computer's key is gone.")));
    } else if (kept?.sent) {
      // It ended while nobody was looking. NEAR and the balance say how.
      await Promise.all([forgetComputer().catch(() => {}), dropComputer()]);
    } else if (kept && opened(home, kept)) {
      setPayment({ amount: kept.amount, to: kept.to });
      setComputer(kept);
      setState({ at: "not_sent", amount: kept.amount });
    }
    setLooked(true);
  });
  useEffect(() => {
    const mine = ++visit.current;
    const first = setTimeout(() => void lookFor());
    return () => {
      visit.current = mine + 1;
      clearTimeout(first);
    };
  }, []);

  async function send() {
    const { amount } = payment!;
    change(() => setState({ at: "asking", amount }));
    // Another tab may have sent it already.
    const kept = await loadComputer().catch(() => null);
    if (!kept || kept.sent) return setState({ at: homeDrawer.load() ? "checking" : "unclear", amount });
    await saveComputer({ ...kept, sent: true });
    void pay(amount, kept.to, pickUpAtHome(kept), homeDrawer, tell, whileHere(visit));
  }

  function leave() {
    // Signed for this computer and no payment: nothing should stay open.
    if (computer && !state) void Promise.all([forgetComputer().catch(() => {}), dropComputer()]);
    onBack();
  }

  if (!looked) return <View title="Send from home">{null}</View>;
  if (state && payment) {
    const result = outcome(state, "home");
    const going = state.at === "asking" || state.at === "checking" || state.at === "sent";
    return (
      <View title={going ? "Sending" : state.at === "arrived" ? "It arrived" : "From home"} onBack={state.at === "not_sent" ? onBack : undefined}>
        <Paying payment={payment} />
        <div role="status" className="mt-4 flex min-h-12 gap-3">
          {result ? (
            <>
              <StateCoin shape={result.shape} />
              <p className="text-pretty">
                <strong className="font-bold">{result.word}.</strong> {result.text}{" "}
                {state.at === "arrived" && state.tx && (
                  <a href={`https://bscscan.com/tx/${state.tx}`} className="link !inline">
                    See it on BscScan
                  </a>
                )}
              </p>
            </>
          ) : (
            <p>Asking NEAR to send it.</p>
          )}
        </div>
        {state.at === "not_sent" && computer && <Main onClick={() => void send()}>Send {show(payment.amount)}</Main>}
        {OVER.includes(state.at) && <Main onClick={onBack}>Done</Main>}
      </View>
    );
  }

  const at = !payment ? 0 : !computer ? 1 : 2;
  return (
    <View title="Send from home" onBack={leave}>
      <ol className="steps" aria-label="Sending from home">
        <Step index={0} at={at} name="Payment" done={payment ? `${show(payment.amount)} to ${short(withCapitals(payment.to))}` : undefined} onChange={() => change(() => (setPayment(null), setComputer(null)))}>
          <PaymentForm home={home} onChosen={(next) => change(() => setPayment(next))} />
        </Step>
        <Step index={1} at={at} name="This computer" done="May send for an hour">
          {at === 1 && <SignComputer payment={payment!} onReady={(next) => change(() => setComputer(next))} />}
        </Step>
        <Step index={2} at={at} name="Read and sign">
          {at === 2 && <SignPayment payment={payment!} phone={!!home.phone} onReady={() => void send()} />}
        </Step>
      </ol>
    </View>
  );
}

const Paying = ({ payment: { amount, to } }: { payment: Payment }) => (
  <>
    <p className="money text-total-phone">{show(amount)}</p>
    <p className="mt-4 font-semibold">To this address on BNB Chain</p>
    <p className="mt-1">
      <Address address={withCapitals(to)} />
    </p>
  </>
);

function PaymentForm({ home, onChosen }: { home: Home; onChosen: (payment: Payment) => void }) {
  const [typed, setTyped] = useState<Typed>({ amount: "", address: "" });
  const [problems, setProblems] = useState<Problems>({});
  const amount = useRef<HTMLInputElement>(null);
  const address = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const all = showUsdt(BigInt(home.units));

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (home.changeAt) return;
    const found = problemsIn(typed, all, "home");
    setProblems(found);
    if (found.amount) return amount.current?.focus();
    if (found.address) return address.current?.focus();
    onChosen({ amount: checkedAmount(typed.amount)!, to: typed.address.trim().toLowerCase() });
  }

  const type = (part: Partial<Typed>) => {
    setTyped((now) => ({ ...now, ...part }));
    setProblems((now) => ({ ...now, ...(part.amount !== undefined && { amount: undefined }), ...(part.address !== undefined && { address: undefined }) }));
  };

  return (
    <form onSubmit={submit} noValidate>
      <p className="text-pretty">Today’s limit is for your phone. From here you can send any amount, up to everything.</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <label htmlFor={`${id}-amount`} className="font-semibold">
          Amount, in dollars
        </label>
        <button type="button" className="link cursor-pointer" onClick={() => type({ amount: all })}>
          Everything
        </button>
      </div>
      <input
        ref={amount}
        id={`${id}-amount`}
        value={typed.amount}
        onChange={(event) => type({ amount: event.target.value })}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        maxLength={13}
        aria-invalid={problems.amount ? true : undefined}
        aria-describedby={problems.amount ? `${id}-amount-problem` : undefined}
        className="field tabular-nums"
      />
      <p id={`${id}-amount-problem`} role="alert" className="problem">
        {problems.amount}
      </p>
      <label htmlFor={`${id}-address`} className="mt-4 block font-semibold">
        To a BNB Chain address
      </label>
      <textarea
        ref={address}
        id={`${id}-address`}
        rows={2}
        value={typed.address}
        onChange={(event) => type({ address: event.target.value.replace(/\s/g, "") })}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
        placeholder="0x…"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={problems.address ? true : undefined}
        aria-describedby={problems.address ? `${id}-address-problem` : undefined}
        className="field mt-1 tabular-nums"
      />
      <p id={`${id}-address-problem`} role="alert" className="problem">
        {problems.address}
      </p>
      {home.changeAt && <NotYet at={home.changeAt} />}
      <button type="submit" className="button-main mt-5" aria-disabled={home.changeAt ? true : undefined}>
        Check it
      </button>
    </form>
  );
}

function SignComputer({ payment, onReady }: { payment: Payment; onReady: (computer: FromComputer) => void }) {
  const key = useRef<PhoneKey>(null);
  const signing = useSigning({
    write: async () => askToLetIn("computer", (key.current = await createPhoneKey()).publicJwk),
    send: makeChange,
    onReady: async ({ grant }) => {
      if (!grant) throw new Error("NEAR didn't say which permission it made.");
      const computer = { grantId: grant.grantId, key: key.current!, ...payment };
      await saveComputer(computer);
      onReady(computer);
    },
  });
  return (
    <>
      <p className="text-pretty">Your home key signs twice. First it lets this computer send, for an hour at most. Nothing leaves yet.</p>
      <NearSays>{signing.written?.summary}</NearSays>
      <SignButton signing={signing} working="NEAR is letting this computer in">
        Sign for this computer
      </SignButton>
    </>
  );
}

function SignPayment({ payment, phone, onReady }: { payment: Payment; phone: boolean; onReady: () => void }) {
  const signing = useSigning({ write: () => askForPayment(payment.amount, payment.to), send: makeChange, onReady });
  const arrives = parseUsdt(payment.amount)! - parseUsdt(USUAL_FEE)!;
  return (
    <>
      <Paying payment={payment} />
      <ul className="rules mt-5">
        <li>Nothing can leave for any other address until you put today’s limit back.</li>
        {phone && <li>Your phone can’t pay until then.</li>}
        <li>{arrives > 0n ? `About $${USUAL_FEE} goes on the fee, so about $${showUsdt(arrives)} should arrive.` : `The fee is about $${USUAL_FEE}, so nothing may be left to arrive.`} It can’t be undone.</li>
      </ul>
      <NearSays>{signing.written?.summary}</NearSays>
      <SignButton signing={signing} working="NEAR is opening the way">
        Sign and send {show(payment.amount)}
      </SignButton>
    </>
  );
}
