import { describe, expect, it } from "vitest";
import { checkNumber, isSecret, newSecret, openRoom, pairingLink, readHomeNote, readPhoneNote } from "./pair.ts";
import { createPhoneKey } from "./phone-key.ts";

const note = { walletId: "a".repeat(64), grantId: "b".repeat(64) };

describe("introducing a phone to home", () => {
  it("both sides reach the same mailbox and can read each other's notes", async () => {
    const secret = newSecret();
    const [home, phone] = await Promise.all([openRoom(secret), openRoom(secret)]);
    expect(isSecret(secret)).toBe(true);
    expect(phone.name).toBe(home.name);
    expect(readHomeNote(await phone.open("home", await home.seal("home", note)))).toEqual(note);
  });

  it("keeps the secret out of everything a server sees", async () => {
    const secret = newSecret();
    const link = new URL(pairingLink("https://bluetail.test", secret));
    expect(link.pathname + link.search).toBe("/phone");
    const room = await openRoom(secret);
    const sealed = await room.seal("home", note);
    expect(`${room.name} ${sealed} ${Buffer.from(sealed, "base64url").toString("latin1")}`).not.toMatch(new RegExp(`${secret}|aaaa|bbbb|walletId`));
  });

  it("won't open with another secret, in another slot, or after a change", async () => {
    const room = await openRoom(newSecret());
    const sealed = await room.seal("phone", note);
    const changed = sealed.slice(0, 30) + (sealed[30] === "A" ? "B" : "A") + sealed.slice(31);
    await expect((await openRoom(newSecret())).open("phone", sealed)).rejects.toThrow();
    await expect(room.open("home", sealed)).rejects.toThrow();
    await expect(room.open("phone", changed)).rejects.toThrow();
  });

  it("shows the same four digits on both sides, and others for another phone", async () => {
    const secret = newSecret();
    const phones = await Promise.all(Array.from({ length: 8 }, createPhoneKey));
    const numbers = await Promise.all(phones.map(({ publicJwk }) => checkNumber(secret, publicJwk)));
    expect(await checkNumber(secret, phones[0]!.publicJwk)).toBe(numbers[0]);
    for (const number of numbers) expect(number).toMatch(/^\d{4}$/);
    expect(new Set(numbers).size).toBeGreaterThan(4);
  });

  it("takes only a phone's public key from a phone, and only a wallet from home", async () => {
    const { publicJwk } = await createPhoneKey();
    expect(readPhoneNote({ key: { ...publicJwk, d: "private" } })).toEqual({ key: publicJwk });
    expect(readHomeNote({ ...note, balance: "41.20" })).toEqual(note);
    for (const wrong of [null, {}, { key: { ...publicJwk, crv: "P-384" } }, { key: { ...publicJwk, x: "short" } }]) expect(() => readPhoneNote(wrong)).toThrow();
    for (const wrong of [null, {}, { ...note, walletId: "../demo" }, { walletId: note.walletId }]) expect(() => readHomeNote(wrong)).toThrow();
  });
});
