import type { ReactNode } from "react";
import { Inside } from "./inside";

/** The room with one sheet in it. */
export function Room({ children }: { children?: ReactNode }) {
  return (
    <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
      <h1 className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide">Keep the rest at home.</h1>
      <Inside coin={false} />
      {children}
    </div>
  );
}

/** Set-up is switched on by us, not by the page. Until then it says so. */
export function Closed() {
  return (
    <Room>
      <section className="panel-home">
        <h2 className="font-display text-h2 font-bold">Not open yet</h2>
        <p className="mt-2 text-pretty">You’ll make your own wallet here. We’re still testing with our own money, so please don’t send any of yours.</p>
      </section>
    </Room>
  );
}
