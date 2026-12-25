import type { Metadata } from "next";
import { PhoneScreen } from "@/components/phone/phone-screen";
import site from "@/lib/site.json";

// Says nothing about how the wallet works: the person reading it may not be its owner.
export const metadata: Metadata = {
  title: site.name,
  description: "A USDT wallet for BNB Chain.",
  robots: { index: false },
  openGraph: null,
  twitter: null,
};

export default function PhonePage() {
  return (
    <main className="phone">
      <PhoneScreen />
    </main>
  );
}
