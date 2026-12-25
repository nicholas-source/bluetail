// Stands in for the laptop's passkey, so the live test can run without a browser. The app never
// does this: there, the home key is made and kept by the device.
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import type { SignedData } from "@near-intents-agent-api/sdk";

export type HomeKey = { credentialId: string; publicKey: string; privateKey: string; rpId: string; origin: string };
type Credential = Extract<SignedData, { standard: "webauthn" }>["credential"];

const PRESENT_AND_VERIFIED = 0b101;
const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();

export function createHomeKey(origin: string): HomeKey {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return {
    credentialId: randomBytes(32).toString("base64url"),
    publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64url"),
    privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64url"),
    rpId: new URL(origin).hostname,
    origin,
  };
}

/** The answer a browser gives when a passkey signs: https://www.w3.org/TR/webauthn-3/#sctn-op-get-assertion */
export function signWithHomeKey(key: HomeKey, challenge: string, flags = PRESENT_AND_VERIFIED): Credential {
  const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin: key.origin, crossOrigin: false }));
  const authenticatorData = Buffer.concat([sha256(key.rpId), Buffer.from([flags]), Buffer.alloc(4)]);
  const signature = createSign("sha256")
    .update(Buffer.concat([authenticatorData, sha256(clientData)]))
    .sign({ key: Buffer.from(key.privateKey, "base64url"), format: "der", type: "pkcs8" });
  return {
    id: key.credentialId,
    rawId: key.credentialId,
    type: "public-key",
    response: {
      clientDataJSON: clientData.toString("base64url"),
      authenticatorData: authenticatorData.toString("base64url"),
      signature: signature.toString("base64url"),
    },
    clientExtensionResults: {},
  };
}
