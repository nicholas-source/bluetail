import { near, paymentUrl } from "@/lib/near";
import { Paused, readToday } from "@/lib/today";

/**
 * All an owner's phone is ever told about its wallet: what's left today, where payments are signed to,
 * and our clock. Once the phone is cancelled, not even that. While home is changing the rules it's told
 * only that, because the rules for a payment from home would say how much. There is no balance here to leak.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/wallets/[id]/today">) {
  const { id } = await params;
  const phone = new URL(request.url).searchParams.get("phone") ?? "";
  if (!/^[0-9a-f]{64}$/.test(id) || !phone) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const [today, grants] = await Promise.all([
      readToday(id).catch((error: unknown) => {
        if (error instanceof Paused) return null;
        throw error;
      }),
      near().listGrants(id),
    ]);
    const mine = grants.find(({ grant_id }) => grant_id === phone);
    if (!mine || mine.revoked_at || Date.parse(mine.expires_at) <= Date.now()) return Response.json({ cancelled: true });
    if (!today) return Response.json({ paused: true });
    return Response.json({ today, payTo: paymentUrl(id), now: Date.now() });
  } catch (error) {
    console.error("Couldn't read what's left today:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
