"use client";

import { useSearchParams } from "next/navigation";
import { parseUsdt } from "@/lib/usdt";

// Only amounts the page itself offers: the address bar can't put words in our mouth.

export function Took() {
  const took = useSearchParams().get("took");
  return <>{took === "0.10" && "You took $0.10. "}This is what you couldn’t see.</>;
}

/** A refusal only shows the limit at work if the money was there, so it's only said when it was. */
export function Refused({ units }: { units: string }) {
  const asked = useSearchParams().get("refused");
  if ((asked !== "50" && asked !== "5") || parseUsdt(asked)! > BigInt(units)) return null;
  return <p className="mt-1 max-w-note text-balance">You asked for ${asked}. It was here, and NEAR still refused.</p>;
}
