"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { waitForPhone } from "@/lib/introduce";
import { checkNumber, pairingLink } from "@/lib/pair";
import type { PublicJwk } from "@/lib/phone-key";
import site from "@/lib/site.json";
import { QrCode } from "../qr-code";
import { Spoken } from "../spoken";
import { Main } from "./parts";

export function PairPhone({ secret, phone, number, onFound, onYes, onNo }: { secret: string; phone?: PublicJwk; number?: string; onFound: (phone: PublicJwk, number: string) => void; onYes: () => void; onNo: () => void }) {
  const found = useEffectEvent(onFound);
  useEffect(() => {
    if (phone) return;
    const leaving = new AbortController();
    void waitForPhone(secret, leaving.signal)
      .then(async ({ key }) => found(key, await checkNumber(secret, key)))
      .catch(() => {});
    return () => leaving.abort();
  }, [secret, phone]);

  // The phone answered while nobody was pressing anything here, so the question is where to be.
  const question = useRef<HTMLParagraphElement>(null);
  const was = useRef(number);
  useEffect(() => {
    if (number && !was.current) question.current?.focus();
    was.current = number;
  }, [number]);

  if (number) {
    return (
      <div>
        <p ref={question} tabIndex={-1} className="outline-none">
          Does your phone show this number?
        </p>
        <p className="money text-figure mt-3 mb-1">
          <Spoken as={number.split("").join(" ")}>{number}</Spoken>
        </p>
        <Main onClick={onYes}>Yes, that’s my phone</Main>
        <button type="button" className="button-quiet mt-3" onClick={onNo}>
          No, make a new code
        </button>
      </div>
    );
  }
  return (
    <div className="pair">
      <div className="qr-frame">
        <QrCode text={pairingLink(site.origin, secret)} label="Code for your phone to scan" />
      </div>
      <div>
        <p className="text-pretty">Scan this with your phone’s camera and open the link. Your phone makes its own key, which can send up to today’s limit and nothing more.</p>
        <p className="mt-3 text-pretty">Don’t share the code. The first phone to scan it is the one you’d be letting in.</p>
        <p className="mt-4 flex items-center gap-2.5 font-semibold" role="status">
          <span className="waiting" aria-hidden /> Waiting for your phone
        </p>
      </div>
    </div>
  );
}
