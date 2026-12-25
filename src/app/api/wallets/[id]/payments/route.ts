import { isPayment, near, passOn, whyNot } from "@/lib/near";
import { AgentApiError } from "@near-intents-agent-api/sdk";

// NEAR may take over a minute to answer. Stop after passOn does, never before.
export const maxDuration = 160;

const WALLET = /^[0-9a-f]{64}$/;
const KEY = /^[A-Za-z0-9._:-]{8,128}$/;
const PROOF = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const PAYMENT = /^op_[\w-]{43}$/;

/** The permission the phone says it's using. NEAR checks it; this is only for finding out why it said no. */
function permission(proof: string): string {
  try {
    return String(JSON.parse(Buffer.from(proof.split(".")[1]!, "base64url").toString()).grant_id);
  } catch {
    return "";
  }
}

/** The relay: takes a payment a phone signed, passes the same bytes to NEAR, and gives back one plain answer. */
export async function POST(request: Request, { params }: RouteContext<"/api/wallets/[id]/payments">) {
  const { id } = await params;
  const body = await request.text();
  const idempotencyKey = request.headers.get("idempotency-key") ?? "";
  const proof = request.headers.get("x-grant-proof") ?? "";
  if (!WALLET.test(id) || !KEY.test(idempotencyKey) || !PROOF.test(proof) || proof.length > 4096 || body.length > 2048 || !isPayment(body)) {
    return Response.json({ result: "not_sent" }, { status: 400 });
  }
  try {
    const accepted = await passOn({ walletId: id, body, idempotencyKey, proof });
    return Response.json(PAYMENT.test(accepted.correlation_id) ? { result: "sent", id: accepted.correlation_id } : { result: "unknown" });
  } catch (error) {
    // For our own log: NEAR's code, never its amounts.
    console.warn("Payment not taken:", error instanceof AgentApiError ? error.code : "no clear answer");
    return Response.json(await whyNot(error, id, permission(proof)));
  }
}

/** Finds a payment by its key, for a phone that never got an answer. "Not found" doesn't mean it wasn't sent. */
export async function GET(request: Request, { params }: RouteContext<"/api/wallets/[id]/payments">) {
  const { id } = await params;
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!WALLET.test(id) || !KEY.test(key)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { data } = await near().lookupOperations(id, key);
    return Response.json({ id: data.find(({ type }) => type === "withdraw")?.correlation_id ?? null });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
