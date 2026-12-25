import { openWallet } from "@/lib/demo";
import { paymentUrl } from "@/lib/near";

/**
 * Hands over the demo phone, key included, as if you'd just picked it up (D-007). `now` is our clock:
 * NEAR allows 30 seconds of error in a signature, and phones can be further out than that.
 */
export async function GET(request: Request) {
  void request.headers; // read at request time, never at build time
  const demo = await openWallet();
  if (!demo) return Response.json({ error: "not_open" }, { status: 404 });
  return Response.json({ ...demo, payTo: paymentUrl(demo.walletId), now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
