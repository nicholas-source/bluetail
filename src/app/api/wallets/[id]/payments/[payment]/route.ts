import { near } from "@/lib/near";
import { paymentState } from "@/lib/payment";

export const maxDuration = 30;

/** Where a payment has got to. Waits up to 10 seconds for news. A question can hang (it did on our
 *  first real payment), so it's dropped after 15 and the page asks again. */
export async function GET(_: Request, { params }: RouteContext<"/api/wallets/[id]/payments/[payment]">) {
  const { id, payment } = await params;
  if (!/^op_[\w-]{43}$/.test(payment)) return Response.json({ error: "unknown_payment" }, { status: 404 });
  try {
    const status = await near().getStatus(payment, { waitMs: 10_000, signal: AbortSignal.timeout(15_000) });
    if (status.agent_id !== id) return Response.json({ error: "unknown_payment" }, { status: 404 });
    return Response.json(paymentState(status), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
