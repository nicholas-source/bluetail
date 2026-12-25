import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Closed } from "@/components/home/closed";
import { Inside } from "@/components/home/inside";
import { SetUp } from "@/components/home/set-up";
import { setUpOpen } from "@/lib/set-up";
import site from "@/lib/site.json";

export const metadata: Metadata = { title: `Set up · ${site.name}`, description: `Set up ${site.name} at home. ${site.thesis}` };

export default function SetUpPage() {
  return (
    <main className="home relative isolate flex min-h-svh flex-col overflow-clip beside:min-h-stage">
      <header className="on-picture relative z-10 px-gutter pt-4 beside:pt-8">
        <p className="font-display text-h2 font-bold tracking-tight">{site.name}</p>
      </header>
      <Suspense fallback={<NotYet />}>
        <Open />
      </Suspense>
    </main>
  );
}

async function Open() {
  await connection(); // whether it's open is read when someone comes, not when the page is built
  return setUpOpen() ? <SetUp /> : <NotYet closed />;
}

/** The same page with an empty sheet, so nothing jumps when the answer comes. */
function NotYet({ closed = false }: { closed?: boolean }) {
  return (
    <div className="contents beside:my-auto beside:ml-gutter beside:block beside:w-column beside:py-8">
      <h1 className="relative z-10 mt-3 px-gutter font-display text-display font-semibold text-balance beside:mt-0 beside:px-0 beside:text-display-wide">Keep the rest at home.</h1>
      <Inside coin={false} />
      {closed ? <Closed /> : <section className="panel-home min-h-96" aria-busy />}
    </div>
  );
}
