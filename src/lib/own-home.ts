import type { HomeAnswer, HomeKey, WhatToSign } from "./home-key.ts";
import type { Home } from "./home.ts";
import type { PublicJwk } from "./phone-key.ts";
import type { Receive } from "./receive.ts";
import type { Made, Rules } from "./set-up.ts";

// The computer at home talking to our server.

async function ask<Answer>(path: string, method: "GET" | "POST", body?: object): Promise<Answer> {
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

/** Sends the signature, and the same one again, until NEAR has put the limit in force or said no. */
export async function make(ticket: string, answer: HomeAnswer, pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))): Promise<Made> {
  let last: Made = { result: "working" };
  for (let attempt = 0; attempt < 12; attempt++) {
    // The signature is safe to repeat, so a dropped line is only a reason to ask again.
    last = await ask<Made>("/wallet", "POST", { ticket, answer }).catch(() => ({ result: "working" }) as const);
    if (last.result !== "working") return last;
    await pause(2_000);
  }
  return last;
}

export const askQuestion = async (): Promise<WhatToSign> => ({ challenge: (await ask<{ challenge: string }>("/session", "GET")).challenge, allowCredentials: [] });
export const openHome = (answer: HomeAnswer) => ask<{ home: true }>("/session", "POST", answer);
export const lockHome = () => fetch("/api/home/session", { method: "DELETE" });
export const readHome = () => ask<Home>("", "GET");
export const readHomeAddress = () => ask<Receive>("/address", "POST");
