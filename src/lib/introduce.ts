import { openRoom, readHomeNote, readPhoneNote, type FromHome, type FromPhone } from "./pair.ts";

// Leaving and collecting the sealed notes, in the browser. Both sides ask every two seconds.

const EVERY = 2_000;

export class CodeUsed extends Error {}

async function put(secret: string, slot: "phone" | "home", note: object): Promise<void> {
  const room = await openRoom(secret);
  const response = await fetch(`/api/pair/${room.name}/${slot}`, { method: "PUT", body: await room.seal(slot, note) });
  // Notes are sealed afresh each time, so one that's already there may still be ours.
  if (response.status === 409 && !(await same(secret, slot, note))) throw new CodeUsed();
  if (!response.ok && response.status !== 409) throw new Error("The note wasn't left.");
}

async function collect(secret: string, slot: "phone" | "home"): Promise<unknown> {
  const room = await openRoom(secret);
  const response = await fetch(`/api/pair/${room.name}/${slot}`, { cache: "no-store" });
  if (!response.ok) return null;
  const { note } = await response.json();
  return typeof note === "string" ? room.open(slot, note) : null;
}

const same = async (secret: string, slot: "phone" | "home", note: object) => JSON.stringify(await collect(secret, slot)) === JSON.stringify(note);

/** Throws CodeUsed if another phone got there first. */
export const leavePhone = (secret: string, note: FromPhone) => put(secret, "phone", note);
export const leaveHome = (secret: string, note: FromHome) => put(secret, "home", note);

async function wait<Note>(ask: () => Promise<Note | null>, signal: AbortSignal): Promise<Note> {
  for (;;) {
    const note = document.hidden ? null : await ask().catch(() => null);
    signal.throwIfAborted();
    if (note) return note;
    await new Promise((resolve) => setTimeout(resolve, EVERY));
    signal.throwIfAborted();
  }
}

export const waitForPhone = (secret: string, signal: AbortSignal) =>
  wait(async () => {
    const note = await collect(secret, "phone");
    return note ? readPhoneNote(note) : null;
  }, signal);

export const waitForHome = (secret: string, signal: AbortSignal) =>
  wait(async () => {
    const note = await collect(secret, "home");
    return note ? readHomeNote(note) : null;
  }, signal);
