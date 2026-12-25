import { getCache } from "@vercel/functions";

// Where a phone and a computer leave each other two sealed notes while they're being introduced.
// It's a cache, not a store: a note goes after an hour, or sooner. Losing one means scanning again.

export const SLOTS = ["phone", "home"] as const;
export type Slot = (typeof SLOTS)[number];

const SECONDS = 60 * 60;
const box = () => getCache({ namespace: "pairing" });

export const pick = async (room: string, slot: Slot): Promise<string | null> => {
  const note = await box().get(`${room}/${slot}`);
  return typeof note === "string" ? note : null;
};

/** The first note stays: whoever scans the code second is told so, and can't take the first one's place. */
export async function leave(room: string, slot: Slot, note: string): Promise<boolean> {
  const there = await pick(room, slot);
  if (there) return there === note;
  await box().set(`${room}/${slot}`, note, { ttl: SECONDS, name: "" });
  return true;
}
