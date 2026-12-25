import { createHash, createHmac, createPublicKey, hkdfSync, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { canCopyItself, type HomeAnswer } from "./home-key.ts";
import site from "./site.json" with { type: "json" };

// How our server knows it's talking to home. A phone knows its wallet's ID, so an ID proves nothing:
// whatever shows the balance needs a fresh answer from the home key, and then a short pass that only
// this server can write. We keep no list of either.

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();
const PRESENT_AND_VERIFIED = 0b101;

function mark(text: string): Buffer {
  const partnerKey = process.env.NEAR_INTENTS_AGENT_API_KEY;
  if (!partnerKey) throw new Error("NEAR_INTENTS_AGENT_API_KEY is missing. See .env.example.");
  // Worked out from the partner key, so there's one secret to keep and changing it ends every pass.
  const key = Buffer.from(hkdfSync("sha256", partnerKey, "", "bluetail: what this server wrote", 32));
  return createHmac("sha256", key).update(text).digest();
}

/** Something this server wrote and will know again. `kind` keeps one sort from being used as another. */
export function write(kind: string, content: object, seconds: number, now = Date.now()): string {
  const text = Buffer.from(JSON.stringify({ kind, until: now + seconds * 1000, content })).toString("base64url");
  return `${text}.${mark(text).toString("base64url")}`;
}

/** Null if we didn't write it, it's another kind, or its time is up. */
export function read<Content>(kind: string, written: string | undefined, now = Date.now()): Content | null {
  const [text, claimed, ...rest] = (written ?? "").split(".");
  if (!text || !claimed || rest.length) return null;
  const [ours, theirs] = [mark(text), Buffer.from(claimed, "base64url")];
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return null;
  const found = JSON.parse(Buffer.from(text, "base64url").toString());
  return found.kind === kind && found.until > now ? found.content : null;
}

/** For signing in. It carries its own proof that we asked, and when. */
export const newQuestion = (now = Date.now()): string =>
  Buffer.from(write("question", { once: randomBytes(16).toString("base64url") }, 150, now)).toString("base64url");

/** The question an answer is to, if we asked it within the last two and a half minutes. */
export function questionIn(answer: HomeAnswer, now = Date.now()): string | null {
  try {
    const { challenge } = JSON.parse(Buffer.from(answer.response.clientDataJSON, "base64url").toString());
    return read("question", Buffer.from(challenge, "base64url").toString(), now) ? challenge : null;
  } catch {
    return null;
  }
}

/**
 * Did this home key sign this, here, with its owner present? https://www.w3.org/TR/webauthn-3/#sctn-verifying-assertion
 * A key that can copy itself is refused again here, whatever the browser said when it was made.
 */
export function signedByHome(answer: HomeAnswer, { publicKey, challenge }: { publicKey: string; challenge: string }): boolean {
  try {
    const [clientData, about, signature] = [answer.response.clientDataJSON, answer.response.authenticatorData, answer.response.signature].map((part) =>
      Buffer.from(part, "base64url"),
    ) as [Buffer, Buffer, Buffer];
    const said = JSON.parse(clientData.toString());
    return (
      said.type === "webauthn.get" &&
      said.challenge === challenge &&
      said.origin === site.origin &&
      said.crossOrigin !== true &&
      about.length >= 37 &&
      about.subarray(0, 32).equals(sha256(new URL(site.origin).hostname)) &&
      (about[32]! & PRESENT_AND_VERIFIED) === PRESENT_AND_VERIFIED &&
      !canCopyItself(about) &&
      verify(
        "sha256",
        Buffer.concat([about, sha256(clientData)]),
        createPublicKey({ key: Buffer.from(publicKey, "base64url"), format: "der", type: "spki" }),
        signature,
      )
    );
  } catch {
    return false;
  }
}

/** Reads what a browser sent as an answer from a home key. Null if it isn't shaped like one. */
export function readAnswer(sent: unknown): HomeAnswer | null {
  const { id, response } = (sent ?? {}) as Partial<HomeAnswer>;
  const { clientDataJSON, authenticatorData, signature } = (response ?? {}) as Partial<HomeAnswer["response"]>;
  const parts = [id, clientDataJSON, authenticatorData, signature];
  if (!parts.every((part): part is string => typeof part === "string" && /^[\w-]{1,4096}$/.test(part))) return null;
  const [key, data, about, signed] = parts as [string, string, string, string];
  return { id: key, rawId: key, type: "public-key", response: { clientDataJSON: data, authenticatorData: about, signature: signed }, clientExtensionResults: {} };
}

// The pass. `__Host-` makes the browser keep it to this site, over HTTPS, and scripts can't read it.
const PASS = "__Host-home";
const PASS_SECONDS = 30 * 60;

export type AtHome = { walletId: string };

export const givePass = (home: AtHome): string =>
  `${PASS}=${write("pass", home, PASS_SECONDS)}; Path=/; Max-Age=${PASS_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
export const takePass = `${PASS}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

/** Whose home this request comes from, or null. The only way in to anything that shows a balance. */
export function atHome(request: Request): AtHome | null {
  const cookies = (request.headers.get("cookie") ?? "").split(/;\s*/);
  return read<AtHome>("pass", cookies.find((cookie) => cookie.startsWith(`${PASS}=`))?.slice(PASS.length + 1));
}
