import Link from "next/link";
import site from "@/lib/site.json";

export default function NotFound() {
  return (
    <main className="on-picture min-h-svh px-gutter py-4 beside:py-8">
      <p className="font-display text-h2 font-bold tracking-tight">{site.name}</p>
      <h1 className="mt-16 max-w-note font-display text-display font-semibold text-balance">There&rsquo;s nothing at this address.</h1>
      <Link href="/" className="link mt-6">
        Back to {site.name}
      </Link>
    </main>
  );
}
