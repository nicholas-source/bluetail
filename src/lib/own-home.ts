import type { Change, Changed } from "./changes.ts";
import type { HomeAnswer, HomeKey, WhatToSign } from "./home-key.ts";
import type { Home } from "./home.ts";
import { drawerFor } from "./own-phone.ts";
import type { PublicJwk } from "./phone-key.ts";
import type { FromComputer } from "./phone-store.ts";
import type { Receive } from "./receive.ts";
import type { Made, Rules } from "./set-up.ts";
import type { Picked } from "./take.ts";

// The computer at home talking to our server.

async function ask<Answer>(path: string, method: "GET" | "POST" | "DELETE", body?: object): Promise<Answer> {
  const response = await fetch(`/api/home${path}`, {
    method,
    cache: "no-store",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Refusal(response.status);
  return response.json();
}

export class Refusal extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Our server answered ${status}.`);
    this.status = status;
  }
}

export const askForRules = (home: HomeKey, daily: string, phone: PublicJwk) => ask<Rules>("/wallet/rules", "POST", { home, daily, phone });

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sends the signature, and the same one again, until NEAR has done it or said no. */
async function until<Answer extends { result: string }>(path: string, ticket: string, answer: HomeAnswer, pause: typeof wait): Promise<Answer | { result: "working" }> {
  for (let attempt = 0; attempt < 12; attempt++) {
    // The signature is safe to repeat, so a dropped line is only a reason to ask again.
    const last = await ask<Answer>(path, "POST", { ticket, answer }).catch((error: unknown) => {
      if (error instanceof Refusal && error.status === 401) throw error; // home locked itself meanwhile
      return { result: "working" } as const;
    });
    if (last.result !== "working") return last;
    await pause(2_000);
  }
  return { result: "working" };
}

/** Makes the wallet, and is ready once the limit is in force. */
export const make = (ticket: string, answer: HomeAnswer, pause = wait) => until<Made>("/wallet", ticket, answer, pause);
/** Makes a change to a wallet that exists. */
export const makeChange = (ticket: string, answer: HomeAnswer, pause = wait) => until<Changed>("/signed", ticket, answer, pause);

/** Null puts back the limit from before a payment from home. */
export const askForLimit = (daily: string | null) => ask<Change>("/limit", "POST", { daily });
export const askForPayment = (amount: string, to: string) => ask<Change>("/payment", "POST", { amount, to });
export const askToLetIn = (who: "phone" | "computer", key: PublicJwk) => ask<Change & { until: string }>(`/${who}`, "POST", { key });
export const cancelPhone = () => ask<{ cancelled: true }>("/phone", "DELETE");
export const forgetComputer = () => ask<{ forgotten: true }>("/computer", "DELETE");

/** This computer's own payment, apart from any phone this browser may also be. */
export const homeDrawer = drawerFor("paying-from-home");
export const pickUpAtHome = ({ grantId, key }: FromComputer) => async (): Promise<Picked> => {
  const { walletId, payTo, now } = await ask<{ walletId: string; payTo: string; now: number }>("/computer", "GET");
  return { phone: { walletId, grantId, payTo }, key, clockError: now - Date.now() };
};

export const askQuestion = async (): Promise<WhatToSign> => ({ challenge: (await ask<{ challenge: string }>("/session", "GET")).challenge, allowCredentials: [] });
export const openHome = (answer: HomeAnswer) => ask<{ home: true }>("/session", "POST", answer);
export const lockHome = () => fetch("/api/home/session", { method: "DELETE" });
export const readHome = () => ask<Home>("", "GET");
export const readHomeAddress = () => ask<Receive>("/address", "POST");
