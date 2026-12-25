import type { CSSProperties, ReactNode } from "react";

const NOTCHES = 72;
/** The picture is square, and the coin's edge is this far out from its middle, as a share of half its width. */
const EDGE = 0.628;
const HALF = 1 / EDGE;

const points = Array.from({ length: NOTCHES }, (_, index) => {
  const turn = ((index + 0.5) / NOTCHES) * 2 * Math.PI;
  const at = (radius: number) => `${(Math.sin(turn) * radius).toFixed(4)} ${(-Math.cos(turn) * radius).toFixed(4)}`;
  return `M${at(0.862)}L${at(0.932)}`;
});

/**
 * The phone's one object. The notches round its rim are the day's limit, and the lit ones are what's
 * left of it. `part` is from 0 to 1, or null when there's nothing to measure.
 */
export function Coin({ part, children }: { part: number | null; children?: ReactNode }) {
  const lit = part === null ? 0 : Math.ceil(Math.min(1, Math.max(0, part)) * NOTCHES);
  return (
    <div className="coin">
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
      <img src="/coin/blank-1080.avif" srcSet="/coin/blank-720.avif 720w, /coin/blank-1080.avif 1080w" sizes="(min-width: 30rem) 34rem, 125vw" width={1080} height={1080} alt="" fetchPriority="high" />
      {part !== null && (
        <svg viewBox={`${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`} aria-hidden>
          {points.map((path, index) => (
            <path key={index} d={path} data-lit={index < lit || undefined} style={{ "--turn": NOTCHES - index } as CSSProperties} />
          ))}
        </svg>
      )}
      <div className="coin-face">{children}</div>
    </div>
  );
}
