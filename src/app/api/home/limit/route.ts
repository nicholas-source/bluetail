import { Same, changeLimit } from "@/lib/changes";
import { atHome } from "@/lib/home-proof";
import { isDailyLimit } from "@/lib/set-up";
import { parseUsdt } from "@/lib/usdt";

export const maxDuration = 60;

/** Has NEAR write down a new limit for the home key to sign. With `daily: null`, the one from before a payment from home. */
export async function POST(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  const sent = await request.json().catch(() => null);
  const daily = typeof sent?.daily === "string" ? parseUsdt(sent.daily) : null;
  if (sent?.daily !== null && (daily === null || !isDailyLimit(daily))) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    return Response.json(await changeLimit(home.walletId, daily));
  } catch (error) {
    if (error instanceof Same) return Response.json({ error: "same" }, { status: 409 });
    console.error("NEAR didn't write the limit:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
