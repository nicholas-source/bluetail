import { fromBase64url, toBase64url } from "./base64url.ts";
import type { PublicJwk } from "./phone-key.ts";

// Introducing a phone to the computer at home. The QR code carries a secret after the "#", which a
// browser never sends to a server. Both sides work out the same mailbox and the same lock from it,
// so our server passes on two sealed notes and can read neither.

/** What the phone leaves: the half of its key that anyone may know. */
export type FromPhone = { key: PublicJwk };
/** What home leaves once NEAR has made the wallet. No balance, and nothing that hints at one. */
export type FromHome = { walletId: string; grantId: string };

const text = new TextEncoder();
const SECRET = /^[\w-]{22}$/;

export const newSecret = (): string => toBase64url(crypto.getRandomValues(new Uint8Array(16)));
export const isSecret = (secret: string): boolean => SECRET.test(secret);

/** The QR code's text. */
export const pairingLink = (origin: string, secret: string): string => `${origin}/phone#${secret}`;

async function derive(secret: string, purpose: string): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", fromBase64url(secret), "HKDF", false, ["deriveBits"]);
  const settings = { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: text.encode(`bluetail pairing ${purpose}`) };
  return new Uint8Array(await crypto.subtle.deriveBits(settings, key, 256));
}

export type Room = {
  /** The mailbox's name. It says nothing about the secret. */
  name: string;
  /** `slot` is part of the seal, so one side's note can't be passed off as the other's. */
  seal: (slot: string, note: object) => Promise<string>;
  /** Throws if anyone changed it, or it was sealed with another secret. */
  open: (slot: string, sealed: string) => Promise<unknown>;
};

export async function openRoom(secret: string): Promise<Room> {
  const [name, lock] = await Promise.all([derive(secret, "mailbox"), derive(secret, "lock")]);
  const key = await crypto.subtle.importKey("raw", lock, "AES-GCM", false, ["encrypt", "decrypt"]);
  const settings = (slot: string, iv: Uint8Array<ArrayBuffer>) => ({ name: "AES-GCM", iv, additionalData: text.encode(slot) });
  return {
    name: toBase64url(name),
    async seal(slot, note) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = await crypto.subtle.encrypt(settings(slot, iv), key, text.encode(JSON.stringify(note)));
      return toBase64url(Uint8Array.from([...iv, ...new Uint8Array(sealed)]));
    },
    async open(slot, sealed) {
      const bytes = fromBase64url(sealed);
      const opened = await crypto.subtle.decrypt(settings(slot, bytes.slice(0, 12)), key, bytes.slice(12));
      return JSON.parse(new TextDecoder().decode(opened));
    },
  };
}

/** Four digits both screens show, so you can see that the phone that answered is yours. */
export async function checkNumber(secret: string, { x, y }: PublicJwk): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(`${secret}.${x}.${y}`)));
  return String(new DataView(hash.buffer).getUint32(0) % 10_000).padStart(4, "0");
}

const isText = (value: unknown): value is string => typeof value === "string";

export function readPhoneNote(note: unknown): FromPhone {
  const { kty, crv, x, y } = (note as Partial<FromPhone> | null)?.key ?? {};
  if (kty !== "EC" || crv !== "P-256" || !isText(x) || !isText(y) || ![x, y].every((part) => /^[\w-]{43}$/.test(part))) {
    throw new Error("That isn't a phone's key.");
  }
  return { key: { kty, crv, x, y } };
}

export function readHomeNote(note: unknown): FromHome {
  const { walletId, grantId } = (note ?? {}) as Partial<FromHome>;
  if (!isText(walletId) || !/^[0-9a-f]{64}$/.test(walletId) || !isText(grantId) || !grantId) throw new Error("That isn't a wallet.");
  return { walletId, grantId };
}
