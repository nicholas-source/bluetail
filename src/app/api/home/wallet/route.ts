import { givePass, readAnswer } from "@/lib/home-proof";
import { makeWallet, setUpOpen } from "@/lib/set-up";

export const maxDuration = 60;

/** Takes the signed rules to NEAR. The browser sends the same signature again while the answer is "working". */
export async function POST(request: Request) {
  if (!setUpOpen()) return Response.json({ error: "not_open" }, { status: 404 });
  const sent = await request.json().catch(() => null);
  const answer = readAnswer(sent?.answer);
  if (typeof sent?.ticket !== "string" || !answer) return Response.json({ error: "bad_request" }, { status: 400 });
  const made = await makeWallet(sent.ticket, answer);
  // The key has just answered, so home doesn't have to ask it again to see the wallet it made.
  return Response.json(made, made.result === "ready" ? { headers: { "Set-Cookie": givePass({ walletId: made.walletId }) } } : undefined);
}
