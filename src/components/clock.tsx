"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};
const clock = (iso: string, timeZone?: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

/** The visitor's own clock. The server doesn't know it, so its page says UTC until the browser takes over. */
export function Clock({ iso }: { iso: string }) {
  const time = useSyncExternalStore(never, () => clock(iso), () => `${clock(iso, "UTC")} UTC`);
  return <time dateTime={iso}>{time}</time>;
}
