// The phone's own key. It is made on the phone, can't be copied off it, and signs every payment.
//
// NEAR calls this a "public_key grant" and the signature an X-Grant-Proof:
// https://docs.near-intents.org/integration/agent-api/workload-identity#what-a-proof-signs
// The kit's createGrantProof does the same job, but it runs on a server with a key it can read.

export type PublicJwk = { kty: "EC"; crv: "P-256"; x: string; y: string };
export type PhoneKey = { privateKey: CryptoKey; publicJwk: PublicJwk };

export type RequestToSign = {
  /** The permission the home key gave this phone. */
  grantId: string;
  method: string;
  /** NEAR's URL, never ours. The query isn't signed. */
  url: string;
  /** The exact text that will be sent. Any change on the way breaks the signature. */
  body: string;
  idempotencyKey: string;
  /** Milliseconds, from our server: NEAR allows 30 seconds of clock error, and phones can be further out. */
  now?: number;
};

const LIFETIME_SECONDS = 60;
/** P-256's order. */
const CURVE_ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const EC = { name: "ECDSA", namedCurve: "P-256" } as const;

const utf8 = (text: string) => new TextEncoder().encode(text);

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(text)));

export async function createPhoneKey(): Promise<PhoneKey> {
  const pair = await crypto.subtle.generateKey(EC, false, ["sign", "verify"]);
  const { x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
  if (!x || !y) throw new Error("This browser made a key without a public half.");
  return { privateKey: pair.privateKey, publicJwk: { kty: "EC", crv: "P-256", x, y } };
}

/** The key's name in NEAR's records: its thumbprint (RFC 7638) as a URI (RFC 9278). */
export async function keyName({ crv, kty, x, y }: PublicJwk): Promise<string> {
  const hash = await sha256(`{"crv":"${crv}","kty":"${kty}","x":"${x}","y":"${y}"}`);
  return `urn:ietf:params:oauth:jwk-thumbprint:sha-256:${base64url(hash)}`;
}

/**
 * A signature has two valid forms, and browsers give either. NEAR's kit only makes the lower one and
 * its library refuses the other, so ours is always the lower.
 */
function lower(signature: Uint8Array): Uint8Array {
  const s = BigInt(`0x${Array.from(signature.subarray(32), (byte) => byte.toString(16).padStart(2, "0")).join("")}`);
  if (s <= CURVE_ORDER / 2n) return signature;
  const other = (CURVE_ORDER - s).toString(16).padStart(64, "0");
  return Uint8Array.from([...signature.subarray(0, 32), ...other.match(/../g)!.map((pair) => parseInt(pair, 16))]);
}

/** Signs one request. The result works once, so sign again for every attempt and keep the idempotency key. */
export async function signRequest(phone: PhoneKey, request: RequestToSign): Promise<string> {
  const { origin, pathname } = new URL(request.url);
  const name = await keyName(phone.publicJwk);
  const issuedAt = Math.floor((request.now ?? Date.now()) / 1000);
  const claims = {
    iss: name,
    sub: name,
    aud: `${origin}${pathname}`,
    iat: issuedAt,
    exp: issuedAt + LIFETIME_SECONDS,
    jti: crypto.randomUUID(),
    grant_id: request.grantId,
    htm: request.method.toUpperCase(),
    body_sha256: Array.from(await sha256(request.body), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    idempotency_key: request.idempotencyKey,
  };
  const part = (value: object) => base64url(utf8(JSON.stringify(value)));
  const signed = `${part({ alg: "ES256" })}.${part(claims)}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, phone.privateKey, utf8(signed));
  return `${signed}.${base64url(lower(new Uint8Array(signature)))}`;
}
