"use client";

import { useImperativeHandle, useRef, type Ref } from "react";
import { CoinRoller } from "./coin-roller";

// The picture: a wall, one lit doorway, and today's money outside it. Each blue coin is 10¢ and each
// count is its own finished picture, so what's drawn is always exactly what's left. The only thing
// that ever moves is one coin, and only when NEAR has answered.

export type DoorwayHandle = {
  /** Fetch what the next move needs, so it can start the moment NEAR answers. */
  prepare: (coins: number) => Promise<void>;
  /** The front coin rolls away. Call it as the count drops. */
  leave: (from: number) => void;
  /** A gold coin comes to the doorway and stops dead. */
  refuse: () => void;
  clear: () => void;
};

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const plate = (coins: number, shape: "wide" | "tall") => `/scene/${shape}-${coins}.avif`;
const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

export function Doorway({ coins, ref }: { coins: number | null; ref?: Ref<DoorwayHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const roller = useRef<CoinRoller>(null);
  const shown = coins ?? 0;

  useImperativeHandle(ref, () => {
    const roll = () => (roller.current ??= new CoinRoller(canvas.current!));
    return {
      prepare: async (from) => {
        const next = new Image();
        next.src = plate(Math.max(0, from - 1), matchMedia(BESIDE).matches ? "wide" : "tall");
        await Promise.allSettled([next.decode(), still() ? null : roll().load("roll", from - 1)]);
      },
      leave: (from) => (still() ? roll().clear() : void roll().leave(from - 1)),
      refuse: () => void roll().stop(still()),
      clear: () => roller.current?.clear(),
    };
  }, []);

  return (
    <div className="picture">
      <picture>
        <source media={BESIDE} srcSet={plate(shown, "wide")} />
        {/* A picture per count, already sized and compressed for each layout. */}
        <img
          className="picture-plate"
          src={plate(shown, "tall")}
          alt={
            coins === null
              ? "A small lit doorway in a blue wall."
              : `${COUNT[coins]} blue ${coins === 1 ? "coin" : "coins"} worth 10¢ each outside a small lit doorway in a blue wall. You can’t see into the room.`
          }
          fetchPriority="high"
        />
      </picture>
      <canvas ref={canvas} className="picture-coin" aria-hidden />
      <span className="picture-door" />
    </div>
  );
}
