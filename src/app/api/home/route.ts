import { readHome } from "@/lib/home";
import { atHome } from "@/lib/home-proof";

/** What's at home. The only route that answers with an owner's balance, and only to the home key's pass. */
export async function GET(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  try {
    return Response.json(await readHome(home.walletId));
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
