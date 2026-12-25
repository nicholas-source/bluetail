import { makeChange } from "@/lib/changes";
import { atHome, readAnswer } from "@/lib/home-proof";

export const maxDuration = 60;

/** Takes a signed change to NEAR. The browser sends the same signature again while the answer is "working". */
export async function POST(request: Request) {
  const home = atHome(request);
  if (!home) return Response.json({ error: "locked" }, { status: 401 });
  const sent = await request.json().catch(() => null);
  const answer = readAnswer(sent?.answer);
  if (typeof sent?.ticket !== "string" || !answer) return Response.json({ error: "bad_request" }, { status: 400 });
  return Response.json(await makeChange(home.walletId, sent.ticket, answer));
}
