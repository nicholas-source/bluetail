"use client";

import Link from "next/link";
import { ViewTransition, type ComponentProps, type ReactNode } from "react";

// The blue page's doorway shows the room's colour, and the room's doorway shows the blue page's. So the way
// from one to the other is through it: the page grows around its doorway until that colour is all there is.

const through = { through: "through", default: "none" };

/** A page with a doorway in it. */
export function Beyond({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={through} exit={through} default="none">
      {children}
    </ViewTransition>
  );
}

/** A link that goes through the doorway. */
export function Through(props: ComponentProps<typeof Link>) {
  const aim = () => {
    // The page before this one may still be here, hidden: only a doorway you can see counts.
    const door = [...document.querySelectorAll(".picture-door")].find((d) => d.closest("main")!.getClientRects().length);
    const at = door?.getBoundingClientRect(), page = door?.closest("main")?.getBoundingClientRect();
    const style = document.documentElement.style;
    style.setProperty("--door-x", at && page ? `${at.x - page.x}px` : "50%");
    style.setProperty("--door-y", at && page ? `${at.y - page.y}px` : "50%");
    // No doorway in view, so nothing to go through: one page fades out, and then the other fades in.
    style.setProperty("--door-scale", at && page ? "14" : "1");
    style.setProperty("--door-out", at && page ? "760ms" : "200ms");
    style.setProperty("--door-in", at && page ? "440ms" : "180ms");
  };
  return <Link {...props} transitionTypes={["through"]} onNavigate={aim} />;
}
