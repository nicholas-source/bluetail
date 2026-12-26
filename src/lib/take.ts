import type { FailedMoney, PaymentState } from "./payment.ts";
import { signRequest, type PhoneKey } from "./phone-key.ts";
import type { PhoneAnswer } from "./refusal.ts";
import { BNB_CHAIN, USDT, parseUsdt } from "./usdt.ts";

// Sending money from a phone, in the browser: sign, send, then follow it until NEAR says how it
// ended. The payment is saved before it's sent, so a lost answer or a closed tab is picked up again
// with the same key, and NEAR runs it once.

type Settled = Exclude<PhoneAnswer["result"], "unknown">;

export type TakeState =
  | { at: "asking"; amount: string }
  /** The answer got lost. We're asking about the same payment again. */
  | { at: "checking"; amount: string }
  | { at: "sent"; amount: string }
  /** `own` is true when it went to an address the visitor gave. */
  | { at: "arrived"; amount: string; tx: string | null; got: string | null; own: boolean }
  | { at: "failed"; amount: string; money: FailedMoney }
  /** We stopped asking, and it may have gone. Never call this one safe. */
  | { at: "unclear"; amount: string }
  | { at: Settled; amount: string };

/** The phone paying. `clockError` is how far its clock is from our server's, in milliseconds. */
export type Picked = { phone: { walletId: string; grantId: string; payTo: string }; key: PhoneKey; clockError: number };
export type PickUp = () => Promise<Picked>;
export type Pending = {
  walletId: string;
  grantId: string;
  key: string;
  body: string;
  amount: string;
  own: boolean;
  /** More than this phone may ever send at once, so NEAR refuses every try of it alike. */
  tooMuch: boolean;
  id?: string;
};
export type Drawer = { load: () => Pending | null; save: (pending: Pending | null) => void };
type Tell = (state: TakeState) => void;

/** With the pauses between them, about three minutes. */
const TRIES = 9;
const ANSWERS: readonly unknown[] = ["refused", "not_sent", "cancelled", "bad_address", "too_small"] satisfies Settled[];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type DemoPhone = Picked["phone"] & { phoneKey: JsonWebKey; recipient: string; now: number };

/** The public page's phone: anyone may have its key (D-007). */
async function demoPhone(): Promise<Picked & { phone: DemoPhone }> {
  const response = await fetch("/api/demo/phone", { cache: "no-store" });
  if (!response.ok) throw new Error("The phone isn't answering.");
  const phone: DemoPhone = await response.json();
  const { x, y } = phone.phoneKey;
  const privateKey = await crypto.subtle.importKey("jwk", phone.phoneKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return { phone, key: { privateKey, publicJwk: { kty: "EC", crv: "P-256", x: x!, y: y! } }, clockError: phone.now - Date.now() };
}

/** On the public page. With no address of the visitor's own, the money goes to ours. */
export async function take(amount: string, recipient: string | null, drawer: Drawer, tell: Tell, pause = wait, tooMuch = false): Promise<void> {
  tell({ at: "asking", amount });
  const picked = await demoPhone().catch(() => null);
  if (!picked) return tell({ at: "not_sent", amount });
  await start({ amount, recipient: recipient ?? picked.phone.recipient, own: recipient !== null, tooMuch }, picked, demoPhone, drawer, tell, pause);
}

/** From an owner's phone. */
export async function pay(amount: string, recipient: string, pickUp: PickUp, drawer: Drawer, tell: Tell, pause = wait): Promise<void> {
  tell({ at: "asking", amount });
  const picked = await pickUp().catch(() => null);
  if (!picked) return tell({ at: "not_sent", amount });
  await start({ amount, recipient, own: true, tooMuch: false }, picked, pickUp, drawer, tell, pause);
}

type Asked = Pick<Pending, "amount" | "own" | "tooMuch"> & { recipient: string };

async function start({ amount, recipient, own, tooMuch }: Asked, picked: Picked, pickUp: PickUp, drawer: Drawer, tell: Tell, pause: typeof wait) {
  // One at a time: a second press, or another tab, joins the payment on its way. Nothing may wait
  // between this line and the save, or two presses could both get past it.
  if (drawer.load()) return resume(drawer, tell, pause, pickUp);
  const { walletId, grantId } = picked.phone;
  const body = JSON.stringify({
    asset: USDT,
    amount: String(parseUsdt(amount)),
    chain: BNB_CHAIN,
    recipient,
    async: true,
  });
  const pending: Pending = { walletId, grantId, key: crypto.randomUUID(), body, amount, own, tooMuch };
  drawer.save(pending);
  await send(pending, picked, pickUp, drawer, tell, pause);
}

/** Carries on with a payment from before a reload, if there is one. */
export async function resume(drawer: Drawer, tell: Tell, pause = wait, pickUp: PickUp = demoPhone): Promise<void> {
  const pending = drawer.load();
  if (!pending) return;
  if (pending.id) return follow(pending, drawer, tell, pause);
  tell({ at: "checking", amount: pending.amount });
  await send(pending, null, pickUp, drawer, tell, pause, true);
}

async function send(pending: Pending, picked: Picked | null, pickUp: PickUp, drawer: Drawer, tell: Tell, pause: typeof wait, unsure = false): Promise<void> {
  const { amount } = pending;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    picked ??= await pickUp().catch(() => null);
    const answer = picked && (await ask(pending, picked));
    if (answer?.result === "sent") return follow({ ...pending, id: answer.id }, drawer, tell, pause);
    // Every try of too much meets the same rule, so a refusal of this one goes for the lost one too.
    const settled = !unsure || (pending.tooMuch && answer?.result === "refused");
    if (answer && answer.result !== "unknown" && settled) {
      forget(pending, drawer);
      return tell({ at: answer.result, amount });
    }
    // Once an answer is lost, no other refusal of the repeat settles it: the first one may still be going
    // through. NEAR can look a payment up by its key, but finding nothing proves nothing.
    // https://docs.near-intents.org/integration/agent-api/status-and-errors
    unsure = true;
    tell({ at: "checking", amount });
    const id = await find(pending);
    if (id) return follow({ ...pending, id }, drawer, tell, pause);
    await pause(Math.min(3_000 * 2 ** attempt, 30_000));
  }
  forget(pending, drawer);
  tell({ at: "unclear", amount });
}

async function ask(pending: Pending, { phone, key, clockError }: Picked): Promise<PhoneAnswer | { result: "sent"; id: string }> {
  // The same key under another permission would be a second payment, so that one is only looked up.
  if (phone.grantId !== pending.grantId || phone.walletId !== pending.walletId) return { result: "unknown" };
  try {
    // A signature works once, so each attempt gets its own. The payment's key stays the same.
    const request = { grantId: phone.grantId, method: "POST", url: phone.payTo, body: pending.body, idempotencyKey: pending.key };
    const proof = await signRequest(key, { ...request, now: Date.now() + clockError });
    const response = await fetch(`/api/wallets/${pending.walletId}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": pending.key, "X-Grant-Proof": proof },
      body: pending.body,
    });
    const answer = await response.json();
    if (answer?.result === "sent" && typeof answer.id === "string") return { result: "sent", id: answer.id };
    if (ANSWERS.includes(answer?.result)) return { result: answer.result };
  } catch {
    // The line dropped, or something between us answered in our place. It may have been sent.
  }
  return { result: "unknown" };
}

async function find({ walletId, key }: Pending): Promise<string | null> {
  const response = await fetch(`/api/wallets/${walletId}/payments?key=${key}`, { cache: "no-store" }).catch(() => null);
  if (!response?.ok) return null;
  const found = await response.json().catch(() => null);
  return typeof found?.id === "string" ? found.id : null;
}

async function follow(pending: Pending, drawer: Drawer, tell: Tell, pause: typeof wait): Promise<void> {
  const { amount, own } = pending;
  drawer.save(pending);
  tell({ at: "sent", amount });
  for (let missing = 0; missing < 3; ) {
    const started = Date.now();
    try {
      const response = await fetch(`/api/wallets/${pending.walletId}/payments/${pending.id}`, { cache: "no-store" });
      missing = response.status === 404 ? missing + 1 : 0;
      if (response.ok) {
        const news: PaymentState = await response.json();
        if (news.state === "unclear") break;
        if (news.state !== "sent") {
          forget(pending, drawer);
          return tell(news.state === "arrived" ? { at: "arrived", amount, tx: news.tx, got: news.got, own } : { at: "failed", amount, money: news.money });
        }
      }
    } catch {
      // Still sent, as far as anyone knows. Ask again.
    }
    await pause(Math.max(2_000 - (Date.now() - started), 0));
  }
  forget(pending, drawer);
  tell({ at: "unclear", amount });
}

/** Only this payment: a newer one may have been saved since. */
function forget({ key }: Pending, drawer: Drawer): void {
  if (drawer.load()?.key === key) drawer.save(null);
}
