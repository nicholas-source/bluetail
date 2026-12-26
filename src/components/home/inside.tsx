import { BESIDE, load, shape } from "@/lib/picture";

const plate = (coin: boolean, shape: "wide" | "tall") => `/inside/${shape}-${coin ? 1 : 0}.avif`;
export const loadInside = (coin: boolean) => load(plate(coin, shape()));

/** The doorway from the other side. The coin stands in it once the phone may pay. */
export function Inside({ coin }: { coin: boolean }) {
  return (
    <div className="picture picture-inside">
      <picture>
        <source media={BESIDE} srcSet={plate(coin, "wide")} />
        {/* Already sized and compressed for each layout. */}
        <img
          className="picture-plate"
          src={plate(coin, "tall")}
          alt={coin ? "A blue coin in a small doorway, on its way out of a warm room." : "A warm, empty room with one small doorway to the blue outside."}
          fetchPriority="high"
        />
      </picture>
    </div>
  );
}
