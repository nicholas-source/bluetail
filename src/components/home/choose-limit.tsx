"use client";

import { useId, useRef, useState } from "react";
import { LARGEST_LIMIT, SMALLEST_LIMIT } from "@/lib/amounts";
import { checkedAmount } from "@/lib/pay-form";
import { parseUsdt } from "@/lib/usdt";
import { Main, show } from "./parts";

const LIMITS = ["5", "10", "20"];

/** `now` is the limit already in force, when there is one. */
export function ChooseLimit({ now, onChosen }: { now?: string | null; onChosen: (daily: string) => void }) {
  const same = (value: string | null) => !!now && !!value && parseUsdt(value) === parseUsdt(now);
  const [chosen, setChosen] = useState(LIMITS.find((value) => !same(value))!);
  const [own, setOwn] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const sum = checkedAmount(chosen === "own" ? own : chosen);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const units = sum && parseUsdt(sum);
    if (same(sum)) {
      setProblem("That’s the limit already.");
      return field.current?.focus();
    }
    if (units && units >= parseUsdt(SMALLEST_LIMIT)! && units <= parseUsdt(LARGEST_LIMIT)!) return onChosen(sum);
    setProblem(units ? `Choose between $${SMALLEST_LIMIT} and $${LARGEST_LIMIT}. It stays small while this is a beta.` : "Type an amount, such as 7.50.");
    field.current?.focus();
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="text-pretty">The most your phone can send in 24 hours, whoever is holding it. Choose what you could stand to lose.</p>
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
