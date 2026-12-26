import type { Metadata, Viewport } from "next";
import { Funnel_Display, Hanken_Grotesk } from "next/font/google";
import site from "@/lib/site.json";
import "./globals.css";

const funnel = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: `${site.thesis} ${site.what}`,
  openGraph: { title: site.name, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.name, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor };

// A page is on screen before its code is. A press in between is marked on its form, which shows it and carries it out
// once it can. Without this the browser would load the page again, and nothing would be asked for.
const KEEP_EARLY_PRESS = `addEventListener("submit",e=>{if(!e.defaultPrevented){e.preventDefault();e.target.dataset.pressed=""}})`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${funnel.variable} ${hanken.variable}`}>
      <body className="antialiased">
        <script dangerouslySetInnerHTML={{ __html: KEEP_EARLY_PRESS }} />
        {children}
      </body>
    </html>
  );
}
