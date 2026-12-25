import { useEffect, useEffectEvent, useState } from "react";
import type { Receive } from "@/lib/receive";
import type { Shown } from "./address-card";

/** An address to be paid at, asked for when it's shown, with a way to ask again. */
export function useAddress(ask: () => Promise<Receive | null>): { shown: Shown; onRetry: () => void } {
  const [shown, setShown] = useState<Shown>("asking");
  const [tries, setTries] = useState(0);
  const read = useEffectEvent(async () => setShown((await ask().catch(() => null)) ?? "unreadable"));
  useEffect(() => {
    const first = setTimeout(() => void read());
    return () => clearTimeout(first);
  }, [tries]);
  return {
    shown,
    onRetry: () => {
      setShown("asking");
      setTries(tries + 1);
    },
  };
}
