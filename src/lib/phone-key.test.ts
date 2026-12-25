import { createHash, createPublicKey, verify, webcrypto } from "node:crypto";
import { createGrantProof, createWorkloadKey, jwkThumbprintUri, localJwkSigner } from "@near-intents-agent-api/sdk";
import { describe, expect, it } from "vitest";
import { createPhoneKey, keyName, signRequest } from "./phone-key";

const GRANT = "a".repeat(64);
const URL_ = `https://api.agentsonintents.com/v1/agents/${"b".repeat(64)}/withdraw`;
const BODY = JSON.stringify({ amount: "100000000000000000", chain: "bsc" });

const read = (proof: string) => {
  const [header, claims, signature] = proof.split(".");
  const json = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
  return { header: json(header), claims: json(claims), signed: `${header}.${claims}`, signature: Buffer.from(signature, "base64url") };
};

describe("the phone key", () => {
  it("can't be copied off the phone", async () => {
    const { privateKey } = await createPhoneKey();
    expect(privateKey.extractable).toBe(false);
    for (const format of ["jwk", "pkcs8"] as const) {
      await expect(webcrypto.subtle.exportKey(format, privateKey as webcrypto.CryptoKey)).rejects.toThrow();
    }
  });

  it("hands over only the public half", async () => {
    const { publicJwk } = await createPhoneKey();
    expect(Object.keys(publicJwk).sort()).toEqual(["crv", "kty", "x", "y"]);
  });

  it("is named the way NEAR names it", async () => {
    const { publicJwk } = await createPhoneKey();
    expect(await keyName(publicJwk)).toBe(jwkThumbprintUri(publicJwk));
  });
});

describe("a signed request", () => {
  const request = { grantId: GRANT, method: "post", url: `${URL_}?x=1`, body: BODY, idempotencyKey: "bluetail-0001" };

  it("carries exactly what NEAR's own kit puts in one", async () => {
    const phone = await createPhoneKey();
    const ours = read(await signRequest(phone, request));

    // The kit signs with a key it can read, so only the shape and the request's own claims are compared.
    const kitKey = createWorkloadKey("P-256");
    const theirs = read(await createGrantProof(localJwkSigner(kitKey.privateJwk), request));

    expect(ours.header).toEqual(theirs.header);
    expect(Object.keys(ours.claims).sort()).toEqual(Object.keys(theirs.claims).sort());
    for (const claim of ["aud", "htm", "grant_id", "body_sha256", "idempotency_key"]) {
      expect(ours.claims[claim]).toBe(theirs.claims[claim]);
    }
    expect(ours.claims.iss).toBe(jwkThumbprintUri(phone.publicJwk));
    expect(ours.claims.sub).toBe(ours.claims.iss);
  });

  it("verifies against the public key, in the raw 64-byte form", async () => {
    const phone = await createPhoneKey();
    const { signed, signature } = read(await signRequest(phone, request));
    const key = createPublicKey({ key: { ...phone.publicJwk }, format: "jwk" });
    expect(signature).toHaveLength(64);
    expect(verify("sha256", Buffer.from(signed), { key, dsaEncoding: "ieee-p1363" }, signature)).toBe(true);
  });

  it("always uses the lower of a signature's two forms, as NEAR's kit does", async () => {
    const phone = await createPhoneKey();
    const key = createPublicKey({ key: { ...phone.publicJwk }, format: "jwk" });
    const half = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n / 2n;
    for (let i = 0; i < 60; i++) {
      const { signed, signature } = read(await signRequest(phone, request));
      expect(BigInt(`0x${signature.subarray(32).toString("hex")}`) <= half).toBe(true);
      expect(signature).toHaveLength(64);
      expect(verify("sha256", Buffer.from(signed), { key, dsaEncoding: "ieee-p1363" }, signature)).toBe(true);
    }
  });

  it("commits to the exact body, so nobody on the way can change the amount", async () => {
    const phone = await createPhoneKey();
    const { claims } = read(await signRequest(phone, request));
    const hash = (body: string) => createHash("sha256").update(body).digest("hex");
    expect(claims.body_sha256).toBe(hash(BODY));
    expect(claims.body_sha256).not.toBe(hash(BODY.replace("100000000000000000", "900000000000000000")));
  });

  it("is new every time, and short-lived", async () => {
    const phone = await createPhoneKey();
    const [first, second] = await Promise.all([signRequest(phone, request), signRequest(phone, request)]).then((p) => p.map(read));
    expect(first.claims.jti).not.toBe(second.claims.jti);
    expect(first.claims.exp - first.claims.iat).toBeLessThanOrEqual(300);
  });

  it("uses the time it's given, because a phone's own clock can be wrong", async () => {
    const phone = await createPhoneKey();
    const { claims } = read(await signRequest(phone, { ...request, now: Date.UTC(2027, 0, 1) }));
    expect(claims.iat).toBe(Date.UTC(2027, 0, 1) / 1000);
  });
});
