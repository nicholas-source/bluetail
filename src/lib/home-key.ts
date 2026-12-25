import { fromBase64url, toBase64url } from "./base64url.ts";
import site from "./site.json" with { type: "json" };

// The home key: a passkey this computer makes and keeps. It signs the rules and nothing else can
// change them, so it has to stay here. One that copies itself to other devices would end up on the
// phone, and is refused (D-005). It also belongs to one web address for good (D-010).

export type HomeKey = { credentialId: string; publicKey: string };
export type HomeAnswer = {
  id: string;
  rawId: string;
  type: "public-key";
  response: { clientDataJSON: string; authenticatorData: string; signature: string };
  clientExtensionResults: Record<string, never>;
};
export type WhatToSign = { challenge: string; allowCredentials: { id: string }[] };

export type NoKey =
  /** It would copy itself to other devices. */
  | "copies"
  /** It was made on a phone or tablet, not on this computer. */
  | "elsewhere"
  /** The person closed the prompt, or it ran out of time. The browser doesn't say which. */
  | "stopped"
  /** This browser or computer can't make one. */
  | "unable";

export class HomeKeyError extends Error {
  readonly why: NoKey;
  constructor(why: NoKey) {
    super(why);
    this.why = why;
  }
}

const ES256 = -7;
const COPIES = 0b1000;
/** Byte 32 of what the key's keeper reports, in every answer: https://www.w3.org/TR/webauthn-3/#authdata-flags-be */
export const canCopyItself = (authenticatorData: Uint8Array): boolean => (authenticatorData[32]! & COPIES) !== 0;

const bytes = (buffer: ArrayBuffer) => new Uint8Array(buffer);
const RP_ID = new URL(site.origin).hostname;

function explain(error: unknown): HomeKeyError {
  if (error instanceof HomeKeyError) return error;
  const name = error instanceof DOMException ? error.name : "";
  return new HomeKeyError(name === "NotAllowedError" || name === "AbortError" ? "stopped" : "unable");
}

export async function makeHomeKey(): Promise<HomeKey> {
  if (typeof PublicKeyCredential === "undefined") throw new HomeKeyError("unable");
  try {
    const made = (await navigator.credentials.create({
      publicKey: {
        rp: { id: RP_ID, name: site.name },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: `${site.name} home key`, displayName: `${site.name} home key` },
        // Nothing is being signed yet, so nobody has to check this one.
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        pubKeyCredParams: [{ type: "public-key", alg: ES256 }],
        authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
        hints: ["client-device", "security-key"],
      } as PublicKeyCredentialCreationOptions,
    })) as PublicKeyCredential | null;
    const answer = made?.response as AuthenticatorAttestationResponse | undefined;
    const publicKey = answer?.getPublicKey();
    if (!made || !answer || !publicKey) throw new HomeKeyError("unable");
    const why = canCopyItself(bytes(answer.getAuthenticatorData())) ? "copies" : answer.getTransports().includes("hybrid") ? "elsewhere" : null;
    if (why) {
      await tidyUp(made.id);
      throw new HomeKeyError(why);
    }
    return { credentialId: made.id, publicKey: toBase64url(bytes(publicKey)) };
  } catch (error) {
    throw explain(error);
  }
}

/** Asks the password manager to drop a key we won't use. Not every browser can. */
async function tidyUp(credentialId: string): Promise<void> {
  type Signals = { signalUnknownCredential?: (key: { rpId: string; credentialId: string }) => Promise<void> };
  await (PublicKeyCredential as unknown as Signals).signalUnknownCredential?.({ rpId: RP_ID, credentialId }).catch(() => {});
}

/** Has the home key sign one thing. With no key named, the computer offers the ones it has for us. */
export async function askHomeKey({ challenge, allowCredentials }: WhatToSign): Promise<HomeAnswer> {
  if (typeof PublicKeyCredential === "undefined") throw new HomeKeyError("unable");
  try {
    const signed = (await navigator.credentials.get({
      publicKey: {
        rpId: RP_ID,
        challenge: fromBase64url(challenge),
        allowCredentials: allowCredentials.map(({ id }) => ({ type: "public-key", id: fromBase64url(id) })),
        userVerification: "required",
        timeout: 120_000,
      },
    })) as PublicKeyCredential | null;
    if (!signed) throw new HomeKeyError("stopped");
    const { clientDataJSON, authenticatorData, signature } = signed.response as AuthenticatorAssertionResponse;
    return {
      id: signed.id,
      rawId: signed.id,
      type: "public-key",
      response: {
        clientDataJSON: toBase64url(bytes(clientDataJSON)),
        authenticatorData: toBase64url(bytes(authenticatorData)),
        signature: toBase64url(bytes(signature)),
      },
      clientExtensionResults: {},
    };
  } catch (error) {
    throw explain(error);
  }
}
