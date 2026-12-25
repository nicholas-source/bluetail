import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Closed } from "@/components/home/closed";
import { YourHome } from "@/components/home/your-home";
import { setUpOpen } from "@/lib/set-up";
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
  return setUpOpen() ? <YourHome /> : <Closed />;
}
