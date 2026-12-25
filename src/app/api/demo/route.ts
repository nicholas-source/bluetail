import { openWallet } from "@/lib/demo";
import { readToday } from "@/lib/today";

/** What's left today in the public wallet, read now. */
export async function GET(request: Request) {
  void request.headers; // read at request time, never at build time
  const demo = await openWallet();
  if (!demo) return Response.json({ error: "not_open" }, { status: 404 });
  try {
    return Response.json(await readToday(demo.walletId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Couldn't read what's left today:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
