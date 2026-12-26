// The live test: the real service, with real USDT. It uses the same code as the app, except that the
// home key is made in software and the phone key is kept in a file so the test can stop and carry on.
// Everything it sees goes to internal/live-test/, which is never committed.
//
//   pnpm live-test check                    is the service up, and is the partner key good?
//   pnpm live-test create                   what would the home key be signing? (signs nothing)
//   pnpm live-test create --accept-terms    sign it: makes the wallet and lets the phone pay
//     --daily 0.50 --hourly 0.10            other limits, for a wallet that will be public (D-024)
//   pnpm live-test demo                     write down the values the site needs to open this wallet to everyone
//   pnpm live-test fund                     where to send USDT, and has it arrived?
//   pnpm live-test pay 0.10 0x…             one payment, signed by the phone
//   pnpm live-test rob 0x…                  ask for too much, then take everything the limit allows
//   pnpm live-test forge                    is it the signature that NEAR checks? (moves nothing)
//   pnpm live-test phone-limit              can the phone's key raise the limit? (moves nothing)
//   pnpm live-test look                     what can a stranger find out?
//   pnpm live-test receipts                 check each receipt against NEAR's public log
//   pnpm live-test cancel-phone 0x…         end the phone's permission, then try to pay
//
// Put LIVE_TEST_DIR=internal/… in front to keep another wallet in a folder of its own.
//
// What home does after set-up, through the app's own src/lib/changes.ts:
//   pnpm live-test home-limit 0.22          sign another limit
//   pnpm live-test home-send 0.25 0x…       sign for one payment, see what the phone could do with it, send it
//   pnpm live-test home-phone               let in a second phone in the first one's place, then cancel it
import { createPrivateKey, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import {
  AgentApiError,
  createIdempotencyKey,
  fetchWitnessCheckpoint,
  logTileReader,
  verifyAgentCreateIntent,
  verifyPasskeyChallenge,
  verifyReceipt,
  type GenerateIntentResponse,
  type NetworkView,
  type SignedData,
  type StatusResponse,
  type TokenView,
} from "@near-intents-agent-api/sdk";
import { ALLOWED, TOO_MUCH } from "../../src/lib/amounts.ts";
import { cancelPhone as endPhone, changeLimit, forgetComputer, letIn, makeChange, openForPayment, type Change } from "../../src/lib/changes.ts";
import type { HomeAnswer } from "../../src/lib/home-key.ts";
import { readHome } from "../../src/lib/home.ts";
import { limitPolicy } from "../../src/lib/limit.ts";
import { near, passOn, paymentUrl, whyNot } from "../../src/lib/near.ts";
import { createPhoneKey, signRequest, type PhoneKey } from "../../src/lib/phone-key.ts";
import type { PhoneAnswer } from "../../src/lib/refusal.ts";
import site from "../../src/lib/site.json" with { type: "json" };
import { readToday } from "../../src/lib/today.ts";
import { BNB_CHAIN, USDT, parseUsdt, showUsdt } from "../../src/lib/usdt.ts";
import { createHomeKey, signWithHomeKey, type HomeKey } from "./home-key.ts";

// Small on purpose: two payments use up the day.
const DAILY = "0.20";
const EACH = ALLOWED;

type Payment = {
  key: string;
  body: string;
  sentAt: string;
  /** Missing until we know: a payment without one is sent again with the same key before any new one. */
  outcome?: "arrived" | "failed" | Exclude<PhoneAnswer["result"], "unknown">;
  code?: string;
  id?: string;
  seconds?: number;
  tx?: string;
};
type State = {
  home?: HomeKey;
  phone?: JsonWebKey;
  wallet?: { id: string; intentId: string; grantId?: string; account?: string };
  deposit?: { key: string; id?: string; address?: string };
  payments: Payment[];
  /** Kept apart: a payment must never be asked for again under another permission. */
  fromHome?: Payment[];
};

const FOLDER = process.env.LIVE_TEST_DIR ?? "internal/live-test";
const STATE = `${FOLDER}/state.json`;
mkdirSync(FOLDER, { recursive: true });
const state: State = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { payments: [] };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2), { mode: 0o600 });

const say = (...lines: string[]) => console.log(lines.join("\n"));
const record = (what: string, seen: unknown) =>
  appendFileSync(`${FOLDER}/log.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), what, seen })}\n`, { mode: 0o600 });

function wallet() {
  if (!state.wallet?.grantId) throw new Error("There's no wallet yet. Run: pnpm live-test create");
  return { ...state.wallet, grantId: state.wallet.grantId };
}

async function phoneKey(): Promise<PhoneKey> {
  const curve = { name: "ECDSA", namedCurve: "P-256" } as const;
  if (!state.phone) {
    const pair = await crypto.subtle.generateKey(curve, true, ["sign", "verify"]);
    state.phone = await crypto.subtle.exportKey("jwk", pair.privateKey);
    save();
  }
  const { x, y } = state.phone;
  if (!x || !y) throw new Error("The saved phone key is damaged.");
  return { privateKey: await crypto.subtle.importKey("jwk", state.phone, curve, false, ["sign"]), publicJwk: { kty: "EC", crv: "P-256", x, y } };
}

/** Follows something to its end. UNCERTAIN isn't an end: NEAR says to keep asking about the same one. */
async function settled(id: string, minutes = 5): Promise<StatusResponse> {
  const giveUp = Date.now() + minutes * 60_000;
  for (;;) {
    // One question can hang (the first real payment, 2026-12-25). That says nothing about the payment, so ask again.
    const status = await near().getStatus(id, { waitMs: 10_000, signal: AbortSignal.timeout(15_000) }).catch((error: unknown) => {
      if (error instanceof AgentApiError || Date.now() > giveUp) throw error;
    });
    if (!status) continue;
    if (!["PROCESSING", "QUEUED", "PENDING_DEPOSIT", "UNCERTAIN"].includes(status.status)) return status;
    if (Date.now() > giveUp) return status;
    await sleep(1_000);
  }
}

/** The home key signs only what its readable preview says. */
function sign(home: HomeKey, generated: GenerateIntentResponse): SignedData {
  if (generated.intent.standard !== "webauthn") throw new Error(`Expected a passkey request, got ${generated.intent.standard}`);
  if (!verifyPasskeyChallenge(generated)) throw new Error("NEAR's request doesn't match its own preview. Nothing was signed.");
  return { ...generated.intent, credential: signWithHomeKey(home, generated.intent.payload.challenge) };
}

async function check() {
  // Public, so this half works before there's a partner key.
  const read = async (path: string) => (await fetch(`https://api.agentsonintents.com/v1/${path}`)).json();
  const [network, tokens] = (await Promise.all([read("network"), read("tokens")])) as [NetworkView, { data: TokenView[] }];
  const usdt = tokens.data.find((token) => token.asset_id === USDT);
  if (usdt?.blockchain !== BNB_CHAIN || usdt.decimals !== 18) throw new Error("NEAR no longer lists USDT on BNB Chain the way we expect.");
  say(`NEAR is ${network.status.overall}. It takes these home keys: ${network.supported_owner_types.join(", ")}. USDT on BNB Chain is listed.`);

  const quota = await near().getPartnerQuota();
  record("quota", quota);
  say(`The partner key works: ${quota.limits.daily_agents} wallets a day, ${quota.limits.requests_per_minute} requests a minute.`);
}

/** The limits asked for on the command line, or this test's small ones. */
function limitsAsked(args: string[]) {
  const asked = (name: string) => {
    const at = args.indexOf(`--${name}`);
    if (at < 0) return undefined;
    const units = parseUsdt(args[at + 1] ?? "");
    if (!units) throw new Error(`Say how much: --${name} 0.10`);
    return units;
  };
  return { daily: asked("daily") ?? parseUsdt(DAILY)!, hourly: asked("hourly"), each: parseUsdt(EACH)! };
}

async function create(acceptTerms: boolean, limits: Parameters<typeof limitPolicy>[0]) {
  if (state.wallet?.grantId) return say(`There's already a wallet: ${state.wallet.id}`);
  if (!state.wallet) {
    const home = (state.home ??= createHomeKey("https://live-test.example"));
    save();
    const phone = await phoneKey();
    const grant = {
      label: "Phone",
      credential: { type: "public_key" as const, jwk: phone.publicJwk },
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };
    const generated = await near().generateIntent({
      type: "agent_create",
      name: "Live test",
      owner: { type: "passkey", credential_id: home.credentialId, public_key: home.publicKey, rp_id: home.rpId, origin: home.origin },
      policy: limitPolicy(limits),
      grant,
    });
    verifyAgentCreateIntent(generated, { grant });
    record("create: preview", generated.preview);
    say(generated.preview.summary, "", JSON.stringify(generated.preview.policy, null, 2));
    if (!acceptTerms) return say("", "Nothing was signed. If you accept the terms above, run it again with --accept-terms.");

    const signed_data = sign(home, generated);
    state.wallet = { id: generated.agent_id, intentId: generated.correlation_id };
    save();
    await near().submitIntent({ type: "agent_create", correlation_id: generated.correlation_id, signed_data });
  }

  const status = await settled(state.wallet.intentId);
  record("create: result", status);
  if (status.type !== "agent_create" || status.status !== "SUCCESS" || status.details.grant_install !== "installed") {
    delete state.wallet;
    save();
    throw new Error(`The wallet wasn't made: ${status.failure_code ?? status.status}`);
  }
  const [agent, policy] = await Promise.all([near().getAgent(state.wallet.id), near().getPolicy(state.wallet.id)]);
  record("create: wallet", { agent, policy });
  Object.assign(state.wallet, { grantId: status.details.grant?.grant_id, account: agent.wallet?.near_account_id });
  save();
  say(`Wallet ${state.wallet.id}`, `The limit is ${policy.status}, enforced by the wallet provider: ${policy.provider_policy_synced}`);
}

/** This wallet's phone key is made to be public (D-007). Its home key stays in state.json and never goes to a server. */
async function demo() {
  const { id, grantId } = wallet();
  await phoneKey();
  const { x, y, d } = state.phone!;
  const values = (name: string) => [`${name}_WALLET_ID=${id}`, `${name}_GRANT_ID=${grantId}`, `${name}_PHONE_KEY=${JSON.stringify({ x, y, d })}`].join("\n");
  writeFileSync(`${FOLDER}/demo.env`, `# As the first wallet. DEMO_RECIPIENT is ours to choose.\n${values("DEMO")}\n\n# Or as the spare\n${values("DEMO_SPARE")}\n`, { mode: 0o600 });
  say(`Written to ${FOLDER}/demo.env. Nothing was sent anywhere.`);
}

async function fund() {
  const { id } = wallet();
  state.deposit ??= { key: createIdempotencyKey() };
  save();
  const deposit = await near().deposit(id, { origin_asset: USDT }, { idempotencyKey: state.deposit.key });
  if (deposit.type !== "deposit" || !deposit.details.deposit_address) throw new Error("NEAR gave no address. Send nothing.");
  Object.assign(state.deposit, { id: deposit.correlation_id, address: deposit.details.deposit_address });
  save();
  record("fund: address", deposit);
  say(
    `Send USDT on BNB Chain (BEP20) to ${deposit.details.deposit_address}`,
    `At least ${showUsdt(BigInt(deposit.details.min_amount ?? 0) + 10n ** 16n - 1n)} USDT, before ${deposit.details.expires_at}. Waiting up to 5 minutes for it…`,
  );
  const status = await settled(deposit.correlation_id);
  record("fund: result", status);
  const { balances } = await near().getBalances(id, { asset: USDT });
  record("fund: balance", balances);
  say(`${status.status}. The home view would now show ${showUsdt(BigInt(balances[0]?.balance_raw ?? 0))} USDT.`);
}

/** Sends a payment, or sends the same one again. Either way NEAR runs it once: the key decides. */
async function send(payment: Payment, by?: { grantId: string; key: PhoneKey }): Promise<Payment> {
  const { id } = wallet();
  const { grantId, key } = by ?? { grantId: wallet().grantId, key: await phoneKey() };
  const started = Date.now();
  delete payment.code;
  const proof = await signRequest(key, { grantId, method: "POST", url: paymentUrl(id), body: payment.body, idempotencyKey: payment.key });
  try {
    const accepted = await passOn({ walletId: id, body: payment.body, idempotencyKey: payment.key, proof });
    record("payment: accepted", { ms: Date.now() - started, accepted });
    payment.id = accepted.correlation_id;
    save();
    const end = await settled(accepted.correlation_id);
    record("payment: result", end);
    payment.seconds = Math.round((Date.now() - started) / 1000);
    if (end.type === "withdraw" && end.status === "SUCCESS") {
      payment.outcome = "arrived";
      payment.tx = end.details.destination_tx_hash ?? undefined;
    } else if (end.status === "FAILED" || end.status === "REFUNDED") {
      payment.outcome = "failed";
      payment.code = end.failure_code ?? undefined;
    }
  } catch (error) {
    const { result } = await whyNot(error, id, grantId);
    payment.code = error instanceof AgentApiError ? error.code : String(error);
    record("payment: refused", error instanceof AgentApiError ? { status: error.status, errors: error.errors } : String(error));
    if (result !== "unknown") payment.outcome = result;
  }
  save();
  return payment;
}

async function pay(amount: string, recipient: string): Promise<Payment> {
  wallet();
  const units = parseUsdt(amount);
  if (!units || !/^0x[0-9a-fA-F]{40}$/.test(recipient)) throw new Error("Say how much and to whom: 0.10 0x…");
  for (const open of state.payments.filter((payment) => !payment.outcome)) {
    say("An earlier payment never got a clear answer. Asking about that one first.");
    if (!(await send(open)).outcome) throw new Error(`It's still unclear (${open.code ?? open.id}). Nothing new was sent.`);
  }
  const body = JSON.stringify({ asset: USDT, amount: String(units), chain: BNB_CHAIN, recipient, async: true });
  const payment: Payment = { key: createIdempotencyKey(), body, sentAt: new Date().toISOString() };
  state.payments.push(payment);
  save(); // before it's sent, so a crash can't lose the key
  await send(payment);
  const link = payment.tx ? ` https://bscscan.com/tx/${payment.tx}` : "";
  say(`$${amount} → ${payment.outcome ?? "unknown"}${payment.code ? ` (${payment.code})` : ""}${payment.seconds ? ` in ${payment.seconds} s` : ""}${link}`);
  return payment;
}

async function rob(recipient: string) {
  for (const tooMuch of TOO_MUCH) {
    const { outcome } = await pay(tooMuch, recipient);
    if (outcome !== "refused") throw new Error(`$${tooMuch} should have been refused, and wasn't.`);
  }
  for (let taken = 0; taken <= 3; taken++) {
    const { outcome, code } = await pay(EACH, recipient);
    if (outcome === "refused") {
      const { limit, left, hour } = await readToday(wallet().id);
      return say(`The thief stops here with ${taken} × $${EACH}. The limit is $${limit} a day${hour ? ` and $${hour.limit} an hour` : ""}, with $${left} left today.`);
    }
    if (outcome === "not_sent" && code === "wallet_busy") {
      taken--;
      await sleep(5_000);
    } else if (outcome !== "arrived") throw new Error("Stopped: that payment didn't arrive.");
  }
  throw new Error("The limit didn't hold.");
}

/** The same signature in its other valid form, which browsers also give and NEAR's kit never makes. */
function otherForm(proof: string): string {
  const order = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const [head, claims, signature] = proof.split(".") as [string, string, string];
  const bytes = Buffer.from(signature, "base64url");
  const s = order - BigInt(`0x${bytes.subarray(32).toString("hex")}`);
  const flipped = Buffer.concat([bytes.subarray(0, 32), Buffer.from(s.toString(16).padStart(64, "0"), "hex")]);
  return `${head}.${claims}.${flipped.toString("base64url")}`;
}

/** Asks for $50 five ways. Every one is over the limit, so none can move money: what differs is NEAR's reason. */
async function forge() {
  const { id, grantId } = wallet();
  const recipient = `0x${"0".repeat(36)}dEaD`;
  const payment = (amount: string) => JSON.stringify({ asset: USDT, amount: String(parseUsdt(amount)), chain: BNB_CHAIN, recipient, async: true });
  const phone = await phoneKey();
  const ask = async (what: string, from: PhoneKey, change: { body?: string; proof?: (proof: string) => string } = {}) => {
    const body = payment("50");
    const idempotencyKey = createIdempotencyKey();
    const proof = await signRequest(from, { grantId, method: "POST", url: paymentUrl(id), body, idempotencyKey });
    const answer = await passOn({ walletId: id, body: change.body ?? body, idempotencyKey, proof: change.proof?.(proof) ?? proof }).then(
      (accepted) => `ACCEPTED ${accepted.correlation_id}`,
      (error: unknown) => (error instanceof AgentApiError ? `${error.status} ${error.code}` : String(error)),
    );
    record(`forge: ${what}`, answer);
    say(`${what}: ${answer}`);
  };
  await ask("Signed by the phone", phone);
  await ask("Signed by another key", await createPhoneKey());
  await ask("Amount changed after signing", phone, { body: payment("49") });
  await ask("Address changed after signing", phone, { body: payment("50").replace("dEaD", "bEEF") });
  await ask("The signature's other form", phone, { proof: otherForm });
}

/** Has the phone's key sign a limit of $50 in the home key's place. It goes straight to NEAR, past our server's own check. */
async function phoneLimit() {
  const { id } = wallet();
  const { home } = state;
  if (!home) throw new Error("This wallet has no home key.");
  await phoneKey();
  const privateKey = createPrivateKey({ key: state.phone!, format: "jwk" }).export({ format: "der", type: "pkcs8" }).toString("base64url");
  const rules = async () => {
    const { policy, revision } = await near().getPolicy(id);
    if (!policy || revision === null) throw new Error("This wallet has no rules.");
    return { limit: showUsdt(BigInt(policy.limits.daily?.[USDT] ?? 0)), revision };
  };
  const before = await rules();
  say(`The limit is $${before.limit} a day, in version ${before.revision} of the rules. The phone's key signs for $50:`);

  const fifty = parseUsdt("50")!;
  for (const [what, credentialId] of [
    ["Under the home key's name", home.credentialId],
    ["Under a name of its own", randomBytes(32).toString("base64url")],
  ] as const) {
    const generated = await near().generateIntent({ type: "policy_update", agent_id: id, policy: limitPolicy({ daily: fifty, each: fifty }), expected_revision: before.revision });
    const signed_data = sign({ ...home, credentialId, privateKey }, generated);
    const answer = await near()
      .submitIntent({ type: "policy_update", correlation_id: generated.correlation_id, signed_data })
      .then(
        async () => `TAKEN, then ${(await settled(generated.correlation_id)).status}`,
        (error: unknown) => (error instanceof AgentApiError ? `${error.status} ${error.code}. ${error.detail ?? error.title}` : String(error)),
      );
    record(`phone-limit: ${what}`, answer);
    say(`${what}: ${answer}`);
  }

  const after = await rules();
  record("phone-limit: rules after", after);
  say(`Afterwards the limit is $${after.limit} a day, in version ${after.revision}.`);
  if (after.limit !== before.limit || after.revision !== before.revision) throw new Error("The rules changed.");
}

async function bnbChain(method: string, params: unknown[]) {
  const response = await fetch("https://bsc-dataseed.bnbchain.org", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return ((await response.json()) as { result: unknown }).result;
}

/** Everything here is public: no partner key, and nothing a stranger couldn't fetch. */
async function look() {
  const { id, account } = wallet();
  const chain = await bnbChain("eth_chainId", []);
  if (chain !== "0x38") throw new Error("That isn't BNB Chain.");
  if (state.deposit?.address) {
    const response = await fetch(`https://1click.chaindefuser.com/v0/status?depositAddress=${state.deposit.address}`);
    const seen = await response.text();
    record("look: deposit address", { status: response.status, seen });
    if (!response.ok || !account) say(`1Click says nothing about the deposit address (HTTP ${response.status}). That proves nothing either way.`);
    else say(`From the deposit address, a stranger ${seen.includes(account) ? "CAN" : "can't"} find the wallet's account.`);
  }
  for (const { tx } of state.payments.filter((payment) => payment.tx)) {
    const receipt = (await bnbChain("eth_getTransactionReceipt", [tx])) as { from: string; to: string } | null;
    record("look: payout", receipt);
    if (!receipt) {
      say(`Payout ${tx}: BNB Chain doesn't know it.`);
      continue;
    }
    // Everything BNB Chain keeps about it, the input included. An account can be written as bytes or as text.
    const text = (JSON.stringify(receipt) + JSON.stringify(await bnbChain("eth_getTransactionByHash", [tx]))).toLowerCase();
    const ours = { "deposit address": state.deposit?.address?.toLowerCase().replace("0x", ""), "wallet's account": account, wallet: id };
    const named = Object.entries(ours).filter(([, value]) => value && (text.includes(value) || text.includes(Buffer.from(value).toString("hex"))));
    say(`Payout ${tx}: from ${receipt.from}, through ${receipt.to}. It ${named.length ? `NAMES the ${named.map(([name]) => name).join(" and the ")}` : "names neither the wallet, its account nor its deposit address"}.`);
  }
}

async function receipts() {
  const { id } = wallet();
  const origin = "api.agentsonintents.com/log";
  // NEAR's published witness key. Pinned here so the service can't vouch for itself.
  const witness = "598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101";
  const trusted = await fetchWitnessCheckpoint("https://api.agentsonintents.com", origin, witness);
  const { data } = await near().listReceipts(id);
  say(`NEAR's public log is signed and readable: ${trusted.size} entries. Receipts for this wallet: ${data.length}.`);
  for (const item of data) {
    record("receipt", item);
    if (!item.receipt) say(`${item.type} ${item.correlation_id}: ${item.status}`);
    else {
      const checked = await verifyReceipt(item.receipt, { origin, trusted, readTile: logTileReader("https://log.agentsonintents.com/") });
      writeFileSync(`${FOLDER}/receipt-${item.correlation_id}.json`, JSON.stringify(item.receipt, null, 2));
      say(`${item.type} ${item.correlation_id}: checked, settled ${checked.settledAt}, entry ${checked.leafIndex} in the log`);
    }
  }
}

async function cancelPhone(recipient: string) {
  const { id, grantId } = wallet();
  const generated = await near().generateIntent({ type: "grant_revoke", agent_id: id, grant_id: grantId });
  say(generated.preview.summary);
  await near().submitIntent({ type: "grant_revoke", correlation_id: generated.correlation_id, signed_data: sign(state.home!, generated) });
  const status = await settled(generated.correlation_id);
  record("cancel: result", status);
  say(`${status.status}. Trying to pay with the cancelled phone:`);
  if ((await pay(EACH, recipient)).outcome !== "cancelled") throw new Error("A cancelled phone should be told so.");
}

/** Signs a change and waits until NEAR has made it, asking with the same signature each time. */
async function changed(what: string, change: Change) {
  record(`${what}: written`, change.summary);
  say(change.summary);
  const answer = signWithHomeKey(state.home!, change.toSign.challenge) as unknown as HomeAnswer;
  const started = Date.now();
  for (;;) {
    const made = await makeChange(wallet().id, change.ticket, answer);
    const seconds = Math.round((Date.now() - started) / 1000);
    record(`${what}: answer`, { seconds, made });
    if (made.result === "ready") {
      say(`Done in ${seconds} s.`);
      return made;
    }
    if (made.result !== "working" || seconds > 300) throw new Error(`${what}: ${JSON.stringify(made)} after ${seconds} s.`);
    await sleep(2_000);
  }
}

/** NEAR takes one change of rules every few minutes, and says when the next one may be. */
async function turn() {
  for (;;) {
    const { changeAt } = await readHome(wallet().id);
    if (!changeAt) return;
    say(`NEAR takes the next change at ${changeAt}. Waiting…`);
    await sleep(Math.max(Date.parse(changeAt) - Date.now(), 0) + 2_000);
  }
}

async function homeLimit(amount: string) {
  const daily = parseUsdt(amount);
  if (!daily) throw new Error("Say the limit: 0.22");
  await turn();
  await changed("limit", await changeLimit(wallet().id, daily));
  const home = await readHome(wallet().id);
  record("limit: home", home);
  say(`Home shows a limit of $${home.today?.limit}, with $${home.today?.left} left today. Next change: ${home.changeAt ?? "now"}.`);
}

/** Asks as the phone what a payment would come to. A preview runs nothing, and lists the rules a real one would break. */
async function preview(amount: string, recipient: string): Promise<string[]> {
  const { id, grantId } = wallet();
  const body = JSON.stringify({ asset: USDT, amount: String(parseUsdt(amount)), chain: BNB_CHAIN, recipient, dry: true });
  const idempotencyKey = createIdempotencyKey();
  const proof = await signRequest(await phoneKey(), { grantId, method: "POST", url: paymentUrl(id), body, idempotencyKey });
  const answer = (await passOn({ walletId: id, body, idempotencyKey, proof })) as unknown as { dry?: boolean; warnings?: { code: string }[] };
  record("preview", answer);
  if (!answer.dry) throw new Error("That wasn't a preview.");
  return (answer.warnings ?? []).map(({ code }) => code);
}

async function homeSend(amount: string, recipient: string) {
  const units = parseUsdt(amount);
  if (!units || !/^0x[0-9a-fA-F]{40}$/.test(recipient)) throw new Error("Say how much and to whom: 0.25 0x…");
  if (state.fromHome?.some(({ outcome }) => !outcome)) throw new Error("An earlier payment from home never got a clear answer. Look at that one first.");
  const { id } = wallet();
  const to = recipient.toLowerCase();
  await turn();
  const computer = await createPhoneKey();
  const { grant } = await changed("this computer", await letIn(id, "computer", computer.publicJwk));
  if (!grant) throw new Error("NEAR didn't say which permission it made.");
  await changed("payment", await openForPayment(id, { amount: units, to }));
  const home = await readHome(id);
  record("payment: home", home);
  say(`Home shows: ${JSON.stringify(home.rules)}`);
  const warnings = await preview(ALLOWED, `0x${"ab".repeat(20)}`);
  say(`If the phone sent $${ALLOWED} anywhere else, NEAR would say: ${warnings.join(", ") || "NOTHING, IT WOULD GO"}`);
  if (!warnings.includes("policy_destination_denied")) throw new Error("The phone could send elsewhere. Nothing was paid.");

  const body = JSON.stringify({ asset: USDT, amount: String(units), chain: BNB_CHAIN, recipient: to, async: true });
  const payment: Payment = { key: createIdempotencyKey(), body, sentAt: new Date().toISOString() };
  (state.fromHome ??= []).push(payment);
  save();
  await send(payment, { grantId: grant.grantId, key: computer });
  say(`$${amount} from home → ${payment.outcome ?? "unknown"}${payment.code ? ` (${payment.code})` : ""} in ${payment.seconds} s ${payment.tx ? `https://bscscan.com/tx/${payment.tx}` : ""}`);
  await forgetComputer(id);
  const after = await readHome(id);
  record("payment: after", after);
  say(`This computer's permission is over. $${showUsdt(BigInt(after.units))} left at home.`);
}

async function homePhone() {
  const { id } = wallet();
  const second = await createPhoneKey();
  const { grant } = await changed("second phone", await letIn(id, "phone", second.publicJwk));
  if (!grant) throw new Error("NEAR didn't say which permission it made.");
  // $50 is far over the limit, so none of these can move money. What differs is NEAR's reason.
  const ask = async (who: string, grantId: string, key: PhoneKey) => {
    const body = JSON.stringify({ asset: USDT, amount: String(parseUsdt("50")), chain: BNB_CHAIN, recipient: `0x${"ab".repeat(20)}`, async: true });
    const idempotencyKey = createIdempotencyKey();
    const proof = await signRequest(key, { grantId, method: "POST", url: paymentUrl(id), body, idempotencyKey });
    const error = await passOn({ walletId: id, body, idempotencyKey, proof }).then(() => null, (reason: unknown) => reason);
    const code = error instanceof AgentApiError ? `${error.status} ${error.code}` : String(error);
    const told = error ? (await whyNot(error, id, grantId)).result : "TAKEN";
    record(`phones: ${who}`, { code, told });
    say(`${who} asks for $50: ${code}. It's told "${told}".`);
  };
  await ask("The second phone", grant.grantId, second);
  await ask("The first phone", wallet().grantId, await phoneKey());
  const started = Date.now();
  await endPhone(id);
  say(`The second phone was cancelled in ${Date.now() - started} ms, without a signature.`);
  await ask("The second phone", grant.grantId, second);
  const home = await readHome(id);
  record("phones: home", home);
  say(`Phones that can send now: ${home.phone ? "ONE" : "none"}.`);
}

const [command = "check", ...rest] = process.argv.slice(2);
const commands: Record<string, () => Promise<unknown>> = {
  check,
  create: () => create(rest.includes("--accept-terms"), limitsAsked(rest)),
  demo,
  fund,
  pay: () => pay(rest[0] ?? "", rest[1] ?? ""),
  rob: () => rob(rest[0] ?? ""),
  forge,
  "phone-limit": phoneLimit,
  look,
  receipts,
  "cancel-phone": () => cancelPhone(rest[0] ?? ""),
  "home-limit": () => homeLimit(rest[0] ?? ""),
  "home-send": () => homeSend(rest[0] ?? "", rest[1] ?? ""),
  "home-phone": homePhone,
};
// A home key belongs to one web address, and this wallet's was made for another one than the app's.
if (state.home) site.origin = state.home.origin;
try {
  if (!commands[command]) throw new Error(`Unknown step "${command}". Steps: ${Object.keys(commands).join(", ")}`);
  await commands[command]();
} catch (error) {
  console.error(error instanceof AgentApiError ? `NEAR said no: ${error.code}. ${error.title}` : error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
