import type { ReactNode } from "react";
import site from "@/lib/site.json";
import { Mark } from "./logo";
import { Through } from "./through";

const NEAR = "https://docs.near-intents.org/integration/agent-api/overview";

/** The end of the first page: the claim once more, and every way on. The mark stands on the page's last line, as the doorway stands on its floor. */
export function Footer() {
  return (
    <footer className="foot">
      <div className="foot-claim">
        <p className="font-display text-h2 font-bold tracking-tight">{site.name}</p>
        <p className="foot-thesis">{site.thesis}</p>
      </div>
      <nav aria-label="Footer" className="foot-ways">
        <Ways name="The wallet above">
          <a href="#top" className="link">
            Rob it
          </a>
          <Through href="/home" className="link">
            See what’s at home
          </Through>
        </Ways>
        <Ways name="How it works">
          <a href="#how" className="link">
            Who it’s for
          </a>
          <a href="#no" className="link">
            Who said no?
          </a>
          <a href="#two" className="link">
            Why not use two wallets?
          </a>
          <a href="#true" className="link">
            What’s true today
          </a>
        </Ways>
      </nav>
      <p className="foot-what">
        {site.what} NEAR explains{" "}
        <a href={NEAR} className="underline underline-offset-4">
          the part we build on
        </a>
        . It’s an experiment, and nobody has audited it.
      </p>
      <Mark className="foot-mark" />
    </footer>
  );
}

const Ways = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <h2 className="font-semibold">{name}</h2>
    <div className="mt-2 grid justify-items-start">{children}</div>
  </div>
);
