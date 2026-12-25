const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

/** The doorway from the other side. The coin stands in it once the phone may pay. */
export function Inside({ coin }: { coin: boolean }) {
  const at = coin ? 1 : 0;
  return (
    <div className="picture picture-inside">
      <picture>
        <source media={BESIDE} srcSet={`/inside/wide-${at}.avif`} />
        {/* Already sized and compressed for each layout. */}
        <img
          className="picture-plate"
          src={`/inside/tall-${at}.avif`}
          alt={coin ? "A blue coin in a small doorway, on its way out of a warm room." : "A warm, empty room with one small doorway to the blue outside."}
          fetchPriority="high"
        />
      </picture>
    </div>
  );
}
