import { addressProblem } from "@/lib/address";
import { openForPayment } from "@/lib/changes";
import { atHome } from "@/lib/home-proof";
import { parseUsdt } from "@/lib/usdt";

export const maxDuration = 60;

/** Has NEAR write down the rules for one payment from home, for the home key to sign. No money moves yet. */
export async function POST(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  const sent = await request.json().catch(() => null);
  const amount = typeof sent?.amount === "string" ? parseUsdt(sent.amount) : null;
  if (!amount || typeof sent?.to !== "string" || addressProblem(sent.to)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    return Response.json(await openForPayment(home.walletId, { amount, to: sent.to }));
  } catch (error) {
    console.error("NEAR didn't write the payment:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
