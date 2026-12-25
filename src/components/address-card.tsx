import type { Receive } from "@/lib/receive";
import { Address, CopyButton } from "./address-to-copy";
import { QrCode } from "./qr-code";

export type Shown = Receive | "asking" | "unreadable";

/** Where to send USDT. Used on the phone and at home, so it says only what both may know. */
export function AddressCard({ shown, onRetry }: { shown: Shown; onRetry: () => void }) {
  if (shown === "unreadable") {
    return (
      <div role="alert">
        <p className="text-pretty">
          <strong className="font-bold">NEAR isn’t giving out an address right now.</strong> Send nothing to an old one.
        </p>
        <button type="button" className="button-quiet mt-4" onClick={onRetry}>
          Ask again
        </button>
      </div>
    );
  }
  const ready = shown === "asking" ? null : shown;
  return (
    <div className="address-card" aria-busy={!ready || undefined}>
      <div className="qr-frame">{ready ? <QrCode text={ready.address} label="The address below, as a code to scan" /> : <span className="waiting" aria-hidden />}</div>
      <div>
        <p className="min-h-[3em]" aria-live="polite">
          {ready ? <Address address={ready.address} className="text-lede" /> : <span className="opacity-70">Getting an address from NEAR…</span>}
        </p>
        <p className="mt-3 text-small text-pretty">
          <strong className="font-bold">Only USDT on BNB Chain (BEP20).</strong> Anything else sent here may be lost. It’s for one payment
          {ready && (
            <>
              , before <time dateTime={ready.until}>{new Date(ready.until).toLocaleString(undefined, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</time>
            </>
          )}
          .
        </p>
        {ready && (
          <div className="mt-4">
            <CopyButton text={ready.address}>Copy the address</CopyButton>
          </div>
        )}
      </div>
    </div>
  );
}
