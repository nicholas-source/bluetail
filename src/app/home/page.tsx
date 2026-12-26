import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { Clock } from "@/components/clock";
import { Room } from "@/components/room";
import { Beyond, Through } from "@/components/through";
import { Title } from "@/components/title";
import { demoWallets, openWallet } from "@/lib/demo";
import { ROOM, gold } from "@/lib/gold";
import { near } from "@/lib/near";
import site from "@/lib/site.json";
import { USDT, showUsdt } from "@/lib/usdt";
import { Refused, Took } from "./took";

export const metadata: Metadata = { title: `At home · ${site.name}`, robots: { index: false } };

async function atHome(): Promise<{ units: string; readAt: string } | null> {
  "use cache";
  cacheLife("minutes");
  const demo = await openWallet();
  if (!demo) return null;
  const { balances } = await near().getBalances(demo.walletId, { asset: USDT });
  return { units: balances[0]?.balance_raw ?? "0", readAt: new Date().toISOString() };
}

/**
 * The owner's view of the demo wallet, opened to everyone so a visitor can see what the phone didn't
 * show (D-013). It is a separate page: no phone screen loads it, and it can't change anything.
 */
export default async function HomeView() {
  const open = demoWallets().length > 0;
  const read = open ? await atHome().catch(() => null) : null;
  const money = read && gold(BigInt(read.units));
  const total = read && new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format(showUsdt(BigInt(read.units)) as `${number}`);

  return (
    <Beyond>
      <main className="relative isolate flex min-h-svh flex-col overflow-clip bg-linear-to-b from-room from-50% to-room-floor to-90% text-room-text beside:min-h-stage">
        <header className="on-picture relative z-10 px-gutter pt-4 beside:pt-8">
          <p className="font-display text-h2 font-bold tracking-tight">{site.name}</p>
        </header>
        <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
          <Title className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0">
            <Suspense fallback="This is what you couldn’t see.">
              <Took />
            </Suspense>
          </Title>
          <div className="relative z-10 mt-6 px-gutter beside:mt-8 beside:px-0">
            {money ? (
              <>
                <p className="money total" style={{ "--characters": total!.length + 1 } as React.CSSProperties}>
                  <span>${total}</span>
                </p>
                <p className="mt-3 text-lede font-semibold text-balance">at home. The phone never showed it.</p>
                <Suspense>
                  <Refused units={read.units} />
                </Suspense>
              </>
            ) : (
              <p className="text-lede">
                {open ? "NEAR isn’t answering, so we can’t read what’s at home right now. Reload in a minute." : "There’s no wallet here yet."}
              </p>
            )}
          </div>
          {money && <Room money={money} />}
          <div className="on-picture relative z-10 mt-auto bg-room-surface px-gutter pt-5 pb-foot beside:mt-10 beside:bg-transparent beside:p-0">
            {money && read && (
              <p className="mb-4 max-w-note text-pretty">
                {money.full ? `The room holds ${ROOM} stacks of $1.00. The rest isn’t drawn.` : money.stacks ? "Each stack is $1.00 and each loose coin is 10¢." : "Each coin is 10¢."}
                {!money.exact && !money.full && " Less than 10¢ isn’t drawn."} This is the owner’s view, open to everyone for this one wallet.
                <span className="block">
                  Read from NEAR at <Clock iso={read.readAt} />.
                </span>
              </p>
            )}
            <Through href="/" className="button-quiet beside:w-auto beside:px-8">
              Back to the phone
            </Through>
          </div>
        </div>
      </main>
    </Beyond>
  );
}
