import type { Gold } from "@/lib/gold";

const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

/** The gold at home. Used on the owner's pages and nowhere near a phone. */
export function Room({ money }: { money: Gold }) {
  return (
    <div className="picture picture-home mt-6">
      <picture>
        <source media={BESIDE} srcSet={`/room/wide-${money.stacks}.avif`} />
        {/* One finished picture per count of stacks, like the doorway. */}
        <img
          className="picture-plate"
          src={`/room/tall-${money.stacks}.avif`}
          alt={`Gold coins in a warm room: ${money.stacks} stacks of ten${money.loose ? ` and ${money.loose} loose` : ""}.`}
        />
      </picture>
      {money.loose > 0 && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="picture-loose" src={`/room/loose-${money.loose}.webp`} alt="" />
      )}
    </div>
  );
}
