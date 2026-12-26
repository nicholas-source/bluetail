"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const never = () => () => {};

/** For pictures below the first screen. On a slow phone they'd be fetched ahead of the code that makes the button work, so they wait for it. */
export function AfterCode({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return ready ? children : <noscript>{children}</noscript>;
}
