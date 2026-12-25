"use client";

import { useEffect, useRef, type ReactNode } from "react";

// What set-up and home are both built from.

const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const show = (amount: string) => `$${usd.format(amount as `${number}`)}`;
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export function Step({ index, at, name, done, onChange, children }: { index: number; at: number; name: string; done?: string; onChange?: () => void; children: ReactNode }) {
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

export const Trouble = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="trouble">
    {children}
  </p>
);

export function Main({ busy = false, type = "button", onClick, children }: { busy?: boolean; type?: "button" | "submit"; onClick?: () => void; children: ReactNode }) {
  return (
    <button type={type} className="button-main mt-5" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={onClick}>
      {busy && <span className="waiting" aria-hidden />}
      {children}
    </button>
  );
}
