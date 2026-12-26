import type { Gold } from "@/lib/gold";

const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";
/** From this many stacks on, the room is seen from above, so they all fit. */
const FROM_ABOVE = 10;

function describe({ stacks, loose }: Gold): string {
  const coins = `${loose} gold ${loose === 1 ? "coin" : "coins"}`;
  const where = stacks < FROM_ABOVE ? "in the light from the doorway, with the day outside" : "in a warm room";
  if (stacks) return `${stacks === 1 ? "One stack" : `${stacks} stacks`} of ten gold coins${loose ? ` and ${loose} loose` : ""}, ${where}.`;
  return loose ? `${coins} on the floor, ${where}.` : `An empty floor, ${where}.`;
}

/** The gold at home. Used on the owner's pages and nowhere near a phone. */
export function Room({ money: { stacks, loose, ...money } }: { money: Gold }) {
  // One finished picture per count, like the first page. Under ten dollars it's that page's own doorway, seen from inside.
  const inside = stacks < FROM_ABOVE;
  const picture = inside ? (stacks || !loose ? `home-${stacks}` : `home-0-${loose}`) : stacks;
  return (
    <div className={`picture picture-home mt-6 ${inside ? "picture-in" : ""}`}>
      <picture>
        <source media={BESIDE} srcSet={`/room/wide-${picture}.avif`} />
        <img className="picture-plate" src={`/room/tall-${picture}.avif`} alt={describe({ stacks, loose, ...money })} fetchPriority="high" />
      </picture>
      {stacks > 0 && loose > 0 && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="picture-loose" src={`/room/${inside ? `home-front-${Math.min(stacks, 2)}` : "loose"}-${loose}.webp`} alt="" />
      )}
      {inside && <span className="picture-door" />}
    </div>
  );
}
