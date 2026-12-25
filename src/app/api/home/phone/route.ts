import { cancelPhone, letIn } from "@/lib/changes";
import { atHome } from "@/lib/home-proof";
import { readPhoneNote } from "@/lib/pair";

export const maxDuration = 60;

/** Has NEAR write down a new phone's permission, for the home key to sign. It takes the last phone's place. */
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
    return Response.json(await letIn(home.walletId, "phone", key));
  } catch (error) {
    console.error("NEAR didn't write the permission:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}

/** Cancels the phone, at once. This only takes a permission away, so home needn't sign it. */
export async function DELETE(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  try {
    await cancelPhone(home.walletId);
    return Response.json({ cancelled: true });
  } catch (error) {
    console.error("The phone wasn't cancelled:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
