import type { Gold } from "@/lib/gold";
import { BESIDE, load, shape } from "@/lib/picture";

/** From this many stacks on, the room is seen from above, so they all fit. */
const FROM_ABOVE = 10;

function describe({ stacks, loose }: Gold): string {
  const coins = `${loose} gold ${loose === 1 ? "coin" : "coins"}`;
  const where = stacks < FROM_ABOVE ? "in the light from the doorway, with the day outside" : "in a warm room";
  if (stacks) return `${stacks === 1 ? "One stack" : `${stacks} stacks`} of ten gold coins${loose ? ` and ${loose} loose` : ""}, ${where}.`;
  return loose ? `${coins} on the floor, ${where}.` : `An empty floor, ${where}.`;
}

/** One finished picture per count, and the loose coins that stand in front of a stack. */
function pictures({ stacks, loose }: Gold) {
  // Under ten dollars it's the first page's own doorway, seen from inside.
  const inside = stacks < FROM_ABOVE;
  const room = inside ? (stacks || !loose ? `home-${stacks}` : `home-0-${loose}`) : stacks;
  return {
    inside,
    plate: (shape: "wide" | "tall") => `/room/${shape}-${room}.avif`,
    front: stacks > 0 && loose > 0 ? `/room/${inside ? `home-front-${Math.min(stacks, 2)}` : "loose"}-${loose}.webp` : null,
  };
}

/** Before the gold is shown, or changes. */
export function loadRoom(money: Gold) {
  const { plate, front } = pictures(money);
  return load(plate(shape()), ...(front ? [front] : []));
}

/** The gold at home. Used on the owner's pages and nowhere near a phone. */
export function Room({ money }: { money: Gold }) {
  const { inside, plate, front } = pictures(money);
  return (
    <div className={`picture picture-home mt-6 beside:mt-0 ${inside ? "picture-in" : ""}`}>
      <picture>
        <source media={BESIDE} srcSet={plate("wide")} />
        <img className="picture-plate" src={plate("tall")} alt={describe(money)} fetchPriority="high" />
      </picture>
      {front && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="picture-loose" src={front} alt="" />
      )}
      {inside && <span className="picture-door" />}
    </div>
  );
}
