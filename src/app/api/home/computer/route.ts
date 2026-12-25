import { forgetComputer, letIn } from "@/lib/changes";
import { atHome } from "@/lib/home-proof";
import { paymentUrl } from "@/lib/near";
import { readPhoneNote } from "@/lib/pair";

export const maxDuration = 60;

/** What this computer needs to sign a payment: where it goes, and our clock. */
export async function GET(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  return Response.json({ walletId: home.walletId, payTo: paymentUrl(home.walletId), now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}

/** Has NEAR write down an hour's permission for this computer, for the home key to sign. */
export async function POST(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  const sent = await request.json().catch(() => null);
  let key;
  try {
    key = readPhoneNote(sent).key;
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    return Response.json(await letIn(home.walletId, "computer", key));
  } catch (error) {
    console.error("NEAR didn't write the permission:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}

/** Ends this computer's permission as soon as its payment is over. */
export async function DELETE(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  try {
    await forgetComputer(home.walletId);
    return Response.json({ forgotten: true });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
