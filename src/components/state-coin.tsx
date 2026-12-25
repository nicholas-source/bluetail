// One coin, four shapes: the state is readable without its colour.
const RING = <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" />;

const SHAPES = {
  /** An outline: on its way, not there yet. */
  sent: RING,
  /** Filled: there. */
  arrived: (
    <>
      <circle cx="12" cy="12" r="10.25" fill="currentColor" />
      <circle cx="12" cy="12" r="6.75" fill="none" stroke="var(--color-surface)" strokeWidth="1.5" />
    </>
  ),
  /** Up against a wall. */
  refused: (
    <>
      <circle cx="9" cy="12" r="7.25" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M20.5 2.5v19" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  /** Broken in two. */
  failed: (
    <path
      d="M10.5 2.5a8.5 8.5 0 0 0 0 17l-2-5.5 3.5-3-1.5-8.5ZM14.5 4.5a8.5 8.5 0 0 1 0 17l-2-5.5 3.5-3-1.5-8.5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
};

export type CoinShape = keyof typeof SHAPES;

export function StateCoin({ shape }: { shape: CoinShape }) {
  const colour = shape === "sent" || shape === "arrived" ? "text-today" : "text-text";
  return (
    <svg viewBox="0 0 24 24" className={`size-6 shrink-0 ${colour}`} aria-hidden>
      {SHAPES[shape]}
    </svg>
  );
}
