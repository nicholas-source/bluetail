import Link from "next/link";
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
        <p className="mt-2 text-pretty">
          You’ll make your own wallet here. It works, and an owner has used it with real money. It opens once we can show you the terms you’d be signing.
        </p>
        <Link href="/" className="button-main mt-5">
          Rob ours instead
        </Link>
      </section>
    </Room>
  );
}
