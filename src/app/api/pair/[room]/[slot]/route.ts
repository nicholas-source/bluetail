import { SLOTS, leave, pick, type Slot } from "@/lib/mailbox";
import { setUpOpen } from "@/lib/set-up";

const isRoom = (room: string) => /^[\w-]{43}$/.test(room);
const isSlot = (slot: string): slot is Slot => (SLOTS as readonly string[]).includes(slot);

/** Two sealed notes, left by a phone and by home. This server can't read either: see src/lib/pair.ts. */
export async function GET(_: Request, { params }: RouteContext<"/api/pair/[room]/[slot]">) {
  const { room, slot } = await params;
  if (!setUpOpen() || !isRoom(room) || !isSlot(slot)) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ note: await pick(room, slot) });
}

export async function PUT(request: Request, { params }: RouteContext<"/api/pair/[room]/[slot]">) {
  const { room, slot } = await params;
  const note = await request.text();
  if (!setUpOpen() || !isRoom(room) || !isSlot(slot)) return Response.json({ error: "not_found" }, { status: 404 });
  if (!/^[\w-]{40,1024}$/.test(note)) return Response.json({ error: "bad_request" }, { status: 400 });
  return (await leave(room, slot, note)) ? Response.json({ left: true }) : Response.json({ error: "taken" }, { status: 409 });
}
