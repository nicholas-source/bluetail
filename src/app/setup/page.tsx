import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Closed, Room } from "@/components/home/closed";
import { SetUp } from "@/components/home/set-up";
import { setUpOpen } from "@/lib/set-up";
import site from "@/lib/site.json";

export const metadata: Metadata = { title: `Set up · ${site.name}`, description: `Set up ${site.name} at home. ${site.thesis}` };

export default function SetUpPage() {
  return (
    <main className="home relative isolate flex min-h-svh flex-col overflow-clip beside:min-h-stage">
      <header className="on-picture relative z-10 px-gutter pt-4 beside:pt-8">
        <Logo />
      </header>
      <Suspense fallback={<Waiting />}>
        <Open />
      </Suspense>
    </main>
  );
}

async function Open() {
  await connection(); // whether it's open is read when someone comes, not when the page is built
  return setUpOpen() ? <SetUp /> : <Closed />;
}

/** The same page with an empty sheet, so nothing jumps when the answer comes. */
const Waiting = () => (
  <Room>
    <section className="panel-home min-h-96" aria-busy />
  </Room>
);
