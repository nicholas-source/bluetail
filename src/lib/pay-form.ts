import { addressProblem } from "./address.ts";
import { parseUsdt } from "./usdt.ts";

// What an owner typed, before it's shown back to them to check. NEAR still decides.

export type Typed = { amount: string; address: string };
export type Problems = { amount?: string; address?: string };

/** A comma is a decimal point in much of the world, and phone keyboards offer whichever they like. */
export const plainAmount = (typed: string): string => {
  const text = typed.trim().replace(/^\$/, "").replace(",", ".");
  return text.startsWith(".") ? `0${text}` : text.replace(/\.$/, "");
};

/** With both cents, so what's checked reads the same as what's sent. */
export function checkedAmount(typed: string): string | null {
  const match = /^0*(\d{1,9})(?:\.(\d{1,2}))?$/.exec(plainAmount(typed));
  return match && parseUsdt(match[0]) ? `${match[1]}.${(match[2] ?? "").padEnd(2, "0")}` : null;
}

export function problemsIn({ amount, address }: Typed, left: string | null, from: "phone" | "home" = "phone"): Problems {
  const problems: Problems = {};
  const sum = checkedAmount(amount);
  if (!amount.trim()) problems.amount = "Type an amount, such as 2.50.";
  else if (/^\d*\.\d{3,}$/.test(plainAmount(amount))) problems.amount = "The smallest step is one cent.";
  else if (!sum) problems.amount = "That isn’t an amount. Type one such as 2.50.";
  else if (left !== null && parseUsdt(sum)! > parseUsdt(left)!) problems.amount = from === "home" ? `There’s $${left} at home.` : `This phone has $${left} left today.`;
  const wrong = address.trim() ? addressProblem(address.trim()) : null;
  if (!address.trim()) problems.address = "Paste the address you’re paying.";
  else if (wrong === "shape") problems.address = "That isn’t a whole BNB Chain address. It starts with 0x and has 42 characters.";
  else if (wrong === "typo") problems.address = "Something in that address was mistyped. Copy it again.";
  else if (wrong === "nobody") problems.address = "Nobody could ever spend money sent there. Check the address.";
  return problems;
}
