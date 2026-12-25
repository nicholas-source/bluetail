import { atHome } from "@/lib/home-proof";
import { addressFor } from "@/lib/receive";

/** Where to send money for this home. */
export async function POST(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  try {
    return Response.json(await addressFor(home.walletId));
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
