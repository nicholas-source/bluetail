import type { HomeKey } from "@/lib/home-key";
import { readPhoneNote } from "@/lib/pair";
import { isDailyLimit, isFull, setUpOpen, writeRules } from "@/lib/set-up";
import { parseUsdt } from "@/lib/usdt";

export const maxDuration = 60;

/** An ES256 key as WebAuthn gives it: 26 fixed bytes, the 0x04 of an uncompressed point, then the point. */
const isHomeKey = (home: unknown): home is HomeKey => {
  const { credentialId, publicKey } = (home ?? {}) as Partial<HomeKey>;
  return typeof credentialId === "string" && /^[\w-]{16,1364}$/.test(credentialId) && typeof publicKey === "string" && /^MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE[\w-]{86}$/.test(publicKey);
};

/** Has NEAR write down the rules for a new wallet, for the home key to sign. Nothing is made yet. */
export async function POST(request: Request) {
  if (!setUpOpen()) return Response.json({ error: "not_open" }, { status: 404 });
  const sent = await request.json().catch(() => null);
  const daily = typeof sent?.daily === "string" ? parseUsdt(sent.daily) : null;
  let phone;
  try {
    phone = readPhoneNote({ key: sent?.phone }).key;
  } catch {
    // Said below, with the rest.
  }
  if (!isHomeKey(sent?.home) || daily === null || !isDailyLimit(daily) || !phone) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { credentialId, publicKey } = sent.home;
    return Response.json(await writeRules({ home: { credentialId, publicKey }, daily, phone }));
  } catch (error) {
    if (isFull(error)) return Response.json({ error: "full" }, { status: 409 });
    console.error("NEAR didn't write the rules:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "unreadable" }, { status: 503 });
  }
}
