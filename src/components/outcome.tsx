import type { TakeState } from "@/lib/take";
import { nearestCent, parseUsdt, showUsdt } from "@/lib/usdt";
import type { CoinShape } from "./state-coin";

export type Outcome = { shape: CoinShape; word: string; text: string };

/** Who is reading: a visitor robbing the public phone, or an owner using theirs. */
export type Reader = "visitor" | "owner";

/** What the panel says about a payment. Only ever what NEAR has confirmed, and only one reason for a refusal (D-006). */
export function outcome(state: TakeState, reader: Reader = "visitor"): Outcome | null {
  const sum = `$${state.amount}`;
  switch (state.at) {
    case "asking":
      return null;
    case "checking":
      return { shape: "sent", word: "Checking", text: `The answer got lost, so we’re asking NEAR about the same ${sum} again. It can’t be sent twice.` };
    case "sent":
      return { shape: "sent", word: "Sent", text: `NEAR has the ${sum} payment. We’re waiting for it to reach BNB Chain.` };
    case "arrived":
      return { shape: "arrived", word: "Arrived", text: landed(state, reader) };
    case "refused":
      return { shape: "refused", word: "Refused", text: `NEAR won’t let this phone send ${sum} today. Nothing moved.` };
    case "failed": {
      const text = {
        back: `The ${sum} came back to the wallet, but it still counts today.`,
        unmoved: `NEAR couldn’t send the ${sum}. Nothing moved. You can try again.`,
        unproven: `NEAR couldn’t finish sending the ${sum}, and hasn’t said where it is. It still counts today.`,
      };
      return { shape: "failed", word: "Failed", text: text[state.money] };
    }
    case "unclear":
      return { shape: "sent", word: "Unclear", text: `NEAR hasn’t said how the ${sum} ended. If it went, it comes off what’s left today.` };
    case "not_sent":
      return { shape: "failed", word: "Not sent", text: `${reader === "owner" ? "Another payment may still be going through" : "Someone else may be taking money right now"}, or the line dropped. Nothing moved. Try again in a moment.` };
    case "cancelled":
      return { shape: "refused", word: "Refused", text: `NEAR no longer takes payments from this phone. Nothing moved.${reader === "owner" ? "" : " Only the home key can change that."}` };
    case "bad_address":
      return { shape: "failed", word: "Not sent", text: "That address can’t receive on BNB Chain. Check it and try again." };
    case "too_small":
      return { shape: "failed", word: "Not sent", text: `${sum} is too small to send on BNB Chain. Nothing moved.` };
  }
}

/** What reached the other end. It's less than was sent, because the fee comes out of it. */
function landed({ amount, got, own }: Extract<TakeState, { at: "arrived" }>, reader: Reader): string {
  const where = reader === "owner" ? "at that address" : own ? "at your address" : "at our test address";
  if (!got) return `The USDT landed ${where}.`;
  const there = nearestCent(BigInt(got));
  const fee = parseUsdt(amount)! - there;
  const about = there === BigInt(got) ? "" : "About ";
  return `${about}$${showUsdt(there)} of USDT landed ${where}${fee > 0n ? `, after a\u00a0$${showUsdt(fee)}\u00a0fee` : ""}.`;
}
