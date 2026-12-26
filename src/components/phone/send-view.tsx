"use client";

import { useEffect, useId, useRef, useState } from "react";
import { withCapitals } from "@/lib/address";
import { USUAL_FEE } from "@/lib/amounts";
import { checkedAmount, problemsIn, type Problems, type Typed } from "@/lib/pay-form";
import { parseUsdt, showUsdt } from "@/lib/usdt";
import { Address } from "../address-to-copy";
import { Bar } from "./bar";

type Props = {
  review: boolean;
  left: string | null;
  typed: Typed;
  onType: (typed: Typed) => void;
  onReview: () => void;
  onBack: () => void;
  onSend: (amount: string, address: string) => void;
};

export function SendView({ review, left, typed, onType, onReview, onBack, onSend }: Props) {
  const amount = checkedAmount(typed.amount);
  const address = typed.address.trim();
  if (review && amount) return <Review amount={amount} address={withCapitals(address)} left={left} onBack={onBack} onSend={onSend} />;
  return <Form left={left} typed={typed} onType={onType} onReview={onReview} onBack={onBack} />;
}

function Form({ left, typed, onType, onReview, onBack }: Omit<Props, "review" | "onSend">) {
  const [problems, setProblems] = useState<Problems>({});
  const amount = useRef<HTMLInputElement>(null);
  const address = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = problemsIn(typed, left);
    setProblems(found);
    if (found.amount) return amount.current?.focus();
    if (found.address) return address.current?.focus();
    onReview();
  }

  const type = (part: Partial<Typed>) => {
    onType({ ...typed, ...part });
    // A mark goes away as soon as it's being put right.
    setProblems((now) => ({ ...now, ...(part.amount !== undefined && { amount: undefined }), ...(part.address !== undefined && { address: undefined }) }));
  };

  return (
    <>
      <Bar title="Send USDT" quiet={!typed.amount} left={left} onBack={onBack} />
      <form onSubmit={submit} noValidate className="sheet sheet-tall">
        <label htmlFor={`${id}-amount`} className="font-semibold">
          Amount
        </label>
        <div className="amount" data-wrong={problems.amount ? true : undefined}>
          <span aria-hidden>$</span>
          <input
            ref={amount}
            id={`${id}-amount`}
            name="amount"
            value={typed.amount}
            onChange={(event) => type({ amount: event.target.value })}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            autoFocus={!typed.amount}
            placeholder="0.00"
            maxLength={13}
            aria-invalid={problems.amount ? true : undefined}
            aria-describedby={problems.amount ? `${id}-amount-problem` : undefined}
          />
        </div>
        <Problem id={`${id}-amount-problem`}>{problems.amount}</Problem>

        <div className="mt-4 flex items-center justify-between gap-3">
          <label htmlFor={`${id}-address`} className="font-semibold">
            To a BNB Chain address
          </label>
          <button
            type="button"
            className="link cursor-pointer"
            onClick={() =>
              void navigator.clipboard?.readText().then(
                (text) => type({ address: text.trim() }),
                () => address.current?.focus(), // not allowed: the field is ready for the phone's own paste
              )
            }
          >
            Paste
          </button>
        </div>
        <textarea
          ref={address}
          id={`${id}-address`}
          name="address"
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
          enterKeyHint="go"
          aria-invalid={problems.address ? true : undefined}
          aria-describedby={problems.address ? `${id}-address-problem` : undefined}
          className="field tabular-nums"
        />
        <Problem id={`${id}-address-problem`}>{problems.address}</Problem>

        <button type="submit" className="button-main mt-auto">
          Check it
        </button>
      </form>
    </>
  );
}

const Problem = ({ id, children }: { id: string; children?: string }) => (
  <p id={id} role="alert" className="problem">
    {children}
  </p>
);

function Review({ amount, address, left, onBack, onSend }: { amount: string; address: string; left: string | null; onBack: () => void; onSend: Props["onSend"] }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const arrives = parseUsdt(amount)! - parseUsdt(USUAL_FEE)!;
  return (
    <>
      <Bar title="Check it" quiet left={left} onBack={onBack} />
      <section className="sheet sheet-tall">
        <h2 ref={title} tabIndex={-1} className="font-semibold outline-none">
          You’re sending
        </h2>
        <p className="money text-total-phone mt-1">${amount}</p>
        <p className="mt-6 font-semibold">To this address on BNB Chain</p>
        <p className="mt-2">
          <Address address={address} className="text-lede" />
        </p>
        <p className="mt-6 text-pretty text-text-muted">
          {arrives > 0n ? `About $${USUAL_FEE} goes on the fee, so about $${showUsdt(arrives)} should arrive.` : `The fee is about $${USUAL_FEE}, so nothing may be left to arrive.`} It can’t be undone.
        </p>
        <button type="button" className="button-main mt-auto" onClick={() => onSend(amount, address)}>
          Send ${amount}
        </button>
      </section>
    </>
  );
}
