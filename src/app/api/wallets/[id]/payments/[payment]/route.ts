import { near } from "@/lib/near";
import { paymentState } from "@/lib/payment";

export const maxDuration = 60;

/** Where a payment has got to. Waits up to 20 seconds for news, so the page doesn't have to keep asking. */
export async function GET(_: Request, { params }: RouteContext<"/api/wallets/[id]/payments/[payment]">) {
  const { id, payment } = await params;
  if (!/^op_[\w-]{43}$/.test(payment)) return Response.json({ error: "unknown_payment" }, { status: 404 });
  try {
    const status = await near().getStatus(payment, { waitMs: 20_000 });
    if (status.agent_id !== id) return Response.json({ error: "unknown_payment" }, { status: 404 });
    return Response.json(paymentState(status), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
