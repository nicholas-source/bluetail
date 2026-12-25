"use client";

import { readAddress, type Wallet } from "@/lib/own-phone";
import { AddressCard } from "../address-card";
import { useAddress } from "../use-address";
import { Bar } from "./bar";

/** An address and nothing else. No list, no sums, no "it's here": a thief would read those. */
export function ReceiveView({ wallet, onBack, onCancelled }: { wallet: Wallet; onBack: () => void; onCancelled: () => void }) {
  const address = useAddress(async () => {
    const answer = await readAddress(wallet);
    if (answer !== "cancelled") return answer;
    onCancelled();
    return null;
  });
  return (
    <>
      <Bar title="Receive USDT" left={null} onBack={onBack} />
      <section className="sheet sheet-tall">
        <AddressCard {...address} />
      </section>
    </>
  );
}
