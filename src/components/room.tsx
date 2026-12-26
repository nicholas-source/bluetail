import type { Gold } from "@/lib/gold";
import { BESIDE, load, shape } from "@/lib/picture";

function describe({ coin, stacks, loose }: Gold): string {
  const where = "in the light from the doorway, with the day outside";
  if (stacks) return `${stacks === 1 ? "One stack" : `${stacks} stacks`} of ten gold ${coin} coins${loose ? ` and ${loose} loose` : ""}, ${where}.`;
  return loose ? `${loose} gold ${coin} ${loose === 1 ? "coin" : "coins"} on the floor, ${where}.` : `An empty floor, ${where}.`;
}

/** One finished picture per count of stacks, and one of the loose coins that lie in front of them. */
function pictures({ coin, stacks, loose }: Gold) {
  const worth = coin === "$1" ? "d-" : "";
  const room = stacks || !loose ? `home-${worth}${stacks}` : `home-0-${loose}`;
  return {
    plate: (shape: "wide" | "tall") => `/room/${shape}-${room}.avif`,
    front: stacks > 0 && loose > 0 ? `/room/home-front-${worth}${Math.min(stacks, 2)}-${loose}.webp` : null,
  };
}

/** Before the gold is shown, or changes. */
export function loadRoom(money: Gold) {
  const { plate, front } = pictures(money);
  return load(plate(shape()), ...(front ? [front] : []));
}

/** The gold at home: the first page's own doorway, seen from inside. Used on the owner's pages and nowhere near a phone. */
export function Room({ money }: { money: Gold }) {
  const { plate, front } = pictures(money);
  return (
    <div className="picture picture-home mt-6 beside:mt-0">
      <picture>
        <source media={BESIDE} srcSet={plate("wide")} />
        <img className="picture-plate" src={plate("tall")} alt={describe(money)} fetchPriority="high" />
      </picture>
      {front && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="picture-loose" src={front} alt="" />
      )}
      <span className="picture-door" />
    </div>
  );
}
