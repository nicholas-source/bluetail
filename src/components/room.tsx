import type { Gold } from "@/lib/gold";

const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

function describe({ stacks, loose }: Gold): string {
  if (stacks) return `Gold coins in a warm room: ${stacks} stacks of ten${loose ? ` and ${loose} loose` : ""}.`;
  if (loose) return `${loose} gold ${loose === 1 ? "coin" : "coins"} on the floor, in the light from the doorway.`;
  return "An empty floor, in the light from the doorway.";
}

/** The gold at home. Used on the owner's pages and nowhere near a phone. */
export function Room({ money }: { money: Gold }) {
  // One finished picture per count, like the doorway. Under a dollar it's a closer look at the same floor.
  const picture = money.stacks || `near-${money.loose}`;
  return (
    <div className="picture picture-home mt-6">
      <picture>
        <source media={BESIDE} srcSet={`/room/wide-${picture}.avif`} />
        <img className="picture-plate" src={`/room/tall-${picture}.avif`} alt={describe(money)} />
      </picture>
      {money.stacks > 0 && money.loose > 0 && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="picture-loose" src={`/room/loose-${money.loose}.webp`} alt="" />
      )}
    </div>
  );
}
