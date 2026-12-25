import { near } from "@/lib/near";
import { addressFor } from "@/lib/receive";

/** Somewhere for others to pay this wallet. An address and nothing else: a phone is never told what came in. */
export async function POST(request: Request, { params }: RouteContext<"/api/wallets/[id]/address">) {
  const { id } = await params;
  const phone = new URL(request.url).searchParams.get("phone") ?? "";
  if (!/^[0-9a-f]{64}$/.test(id) || !phone) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const mine = (await near().listGrants(id)).find(({ grant_id }) => grant_id === phone);
    if (!mine || mine.revoked_at || Date.parse(mine.expires_at) <= Date.now()) return Response.json({ cancelled: true });
    return Response.json(await addressFor(id));
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
