import { cacheLife } from "next/cache";
import { Logo } from "@/components/logo";
import { Doorway } from "@/components/doorway";
import { Footer } from "@/components/footer";
import { How } from "@/components/how";
import { RobThisPhone } from "@/components/rob-this-phone";
import { Beyond } from "@/components/through";
import { Title } from "@/components/title";
import { demoWallets, openWallet } from "@/lib/demo";
import site from "@/lib/site.json";
import { readToday, type Today } from "@/lib/today";

// The last read is part of the page's own HTML, about a minute old at most. The browser then reads again.
async function lastRead(): Promise<Today | null> {
  "use cache";
  cacheLife("minutes");
  const demo = await openWallet();
  return demo && readToday(demo.walletId);
}

const [what, how] = site.what.split(", ");

/** The public page. It never receives the balance: see src/app/api/no-balance.test.ts. */
export default async function RobPage() {
  const open = demoWallets().length > 0;
  const today = open ? await lastRead().catch(() => null) : null;

  return (
    <>
      <Beyond>
        <main id="top" className="relative isolate flex min-h-svh flex-col overflow-clip bg-sky beside:min-h-stage">
          <header className="on-picture relative z-10 flex items-baseline justify-between gap-3 px-gutter pt-4 beside:justify-start beside:gap-5 beside:pt-8">
            <Logo />
            {/* The whole sentence where there's room for it, and its first half on a phone, without the "A" on the narrowest. */}
            <p className="text-small font-semibold whitespace-nowrap">
              <span className="max-[21.5rem]:hidden">{what.slice(0, 2)}</span>
              {what.slice(2)}
              <span className="hidden beside:inline">, {how}</span>
            </p>
          </header>
          <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
            <Title className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide short:mt-1 short:text-display-short">{site.thesis}</Title>
            {open ? <RobThisPhone initial={today} /> : <NotOpen />}
          </div>
        </main>
      </Beyond>
      {open && (
        <>
          <How />
          <Footer />
        </>
      )}
    </>
  );
}

/** Before the first wallet exists. Nothing here pretends otherwise. */
function NotOpen() {
  return (
    <>
      <Doorway coins={null} />
      <section className="relative z-10 mt-auto rounded-t-panel bg-surface px-gutter pt-6 pb-8 shadow-sheet beside:mt-8 beside:rounded-panel beside:p-7 beside:shadow-panel">
        <h2 className="font-display text-h2 font-bold">Not open yet</h2>
        <p className="mt-2 text-pretty">You’ll be able to try to rob a real wallet here. We haven’t made it yet, so there’s nothing to take.</p>
      </section>
    </>
  );
}
