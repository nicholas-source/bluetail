import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Closed } from "@/components/home/closed";
import { YourHome } from "@/components/home/your-home";
import { homeOpen } from "@/lib/set-up";
import site from "@/lib/site.json";

export const metadata: Metadata = { title: `Your home · ${site.name}`, robots: { index: false } };

/** An owner's own home. The page itself knows nothing: the browser asks once the home key has opened it. */
export default function YourHomePage() {
  return (
    <main className="home relative isolate flex min-h-svh flex-col overflow-clip beside:min-h-stage">
      <Suspense>
        <Open />
      </Suspense>
    </main>
  );
}

async function Open() {
  await connection();
  return homeOpen() ? (
    <YourHome />
  ) : (
    <>
      <header className="on-picture relative z-10 px-gutter pt-4 beside:pt-8">
        <Logo />
      </header>
      <Closed />
    </>
  );
}
