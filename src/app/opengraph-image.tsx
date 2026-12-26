import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the same doorway as the page.
export const alt = `${site.name}: ${site.thesis} Blue coins worth 10¢ each lie outside a small lit doorway.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const asset = (name: string) => readFile(join(process.cwd(), "src/app/preview-image", name));

export default async function Image() {
  const [doorway, font] = await Promise.all([asset("doorway.jpg"), asset("funnel-display-700.ttf")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", color: "#04123f", fontFamily: "Funnel Display" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img src={`data:image/jpeg;base64,${doorway.toString("base64")}`} width={1200} height={630} style={{ position: "absolute" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 56, width: 660 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 40, letterSpacing: "-0.02em" }}>
            <svg viewBox="6 3 52 58" width={45} height={50}>
              <path d="M7 60V16.5a12.5 12.5 0 0 1 25 0v5.28A21.4 21.4 0 0 0 27.43 60Z" fill="#04123f" />
              <circle cx="39" cy="42" r="18" fill="#0f46ff" />
            </svg>
            {site.name}
          </div>
          <div style={{ fontSize: 60, lineHeight: 1.05, letterSpacing: "-0.035em", paddingBottom: 170 }}>{site.thesis}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Funnel Display", data: font, weight: 700 }] },
  );
}
