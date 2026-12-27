"use client";

import { KEEP_UNDER } from "@/lib/amounts";
import { readHomeAddress } from "@/lib/own-home";
import { AddressCard } from "../address-card";
import { useAddress } from "../use-address";

/** NEAR asks for its warning to be shown again before anyone sends money here. An address takes one payment, so new money means asking again. */
export function AddMoney({ units }: { units: string }) {
  return (
    <>
      <p className="text-pretty">
        <strong className="font-bold">Start small, and keep it under ${KEEP_UNDER} in all.</strong> This runs on NEAR’s experimental beta, and nobody has audited it. You could lose what you put in.
      </p>
      <div className="@container mt-5">
        <AddressCard {...useAddress(readHomeAddress, units)} />
      </div>
    </>
  );
}
