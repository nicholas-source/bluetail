import { findHome } from "@/lib/home";
import { givePass, newQuestion, readAnswer, takePass } from "@/lib/home-proof";
import { setUpOpen } from "@/lib/set-up";

/** Something for the home key to sign, to show it's here. */
export async function GET(request: Request) {
  void request.headers; // written at request time, never at build time
  if (!setUpOpen()) return Response.json({ error: "not_open" }, { status: 404 });
  return Response.json({ challenge: newQuestion() });
}

export async function POST(request: Request) {
  if (!setUpOpen()) return Response.json({ error: "not_open" }, { status: 404 });
  const answer = readAnswer(await request.json().catch(() => null));
  if (!answer) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const walletId = await findHome(answer);
    if (!walletId) return Response.json({ error: "no_wallet" }, { status: 403 });
    return Response.json({ home: true }, { headers: { "Set-Cookie": givePass({ walletId }) } });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}

export async function DELETE() {
  return Response.json({ home: false }, { headers: { "Set-Cookie": takePass } });
}
