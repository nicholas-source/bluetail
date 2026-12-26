import { flushSync } from "react-dom";

/** Changes the page in one go. What's on both sides of the change moves to its new place where the browser can do that. */
export function change(update: () => void) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return update();
  // One that's overtaken by the next, or that nobody is looking at, is skipped. The page still changes.
  document.startViewTransition(() => flushSync(update)).ready.catch(() => {});
}
