import { createHash, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createHomeKey, signWithHomeKey } from "./home-key.ts";

const key = createHomeKey("https://home.example");
const challenge = Buffer.from("thirty-two bytes, like NEAR's own").toString("base64url");
const bytes = (text: string) => Buffer.from(text, "base64url");
const sha256 = (data: Buffer) => createHash("sha256").update(data).digest();

describe("the stand-in home key", () => {
  it("has a public key in the only form NEAR takes", () => {
    // The pattern is from NEAR's spec, https://api.agentsonintents.com/openapi.json (OwnerWallet), 2026-12-25.
    expect(key.publicKey).toMatch(/^MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE[A-Za-z0-9_-]{85}[AQgw]$/);
    expect(key.rpId).toBe("home.example");
  });

  it("signs a challenge the way a passkey does", () => {
    const { id, response } = signWithHomeKey(key, challenge);
    const authenticatorData = bytes(response.authenticatorData);
    const clientData = bytes(response.clientDataJSON);

    expect(id).toBe(key.credentialId);
    expect(JSON.parse(clientData.toString())).toMatchObject({ type: "webauthn.get", challenge, origin: "https://home.example" });
    expect(authenticatorData.subarray(0, 32)).toEqual(sha256(Buffer.from("home.example")));
    expect(authenticatorData[32]! & 0b101, "user present and verified").toBe(0b101);

    const publicKey = createPublicKey({ key: bytes(key.publicKey), format: "der", type: "spki" });
    const signed = Buffer.concat([authenticatorData, sha256(clientData)]);
    expect(verify("sha256", signed, publicKey, bytes(response.signature))).toBe(true);
  });
});
