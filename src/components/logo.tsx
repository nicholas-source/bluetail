import site from "@/lib/site.json";

// A doorway you can't see into, with today's coin outside it: together, the "b". The door takes the colour of the text around it.
// The same drawing is in src/app/icon.svg, favicon.ico, apple-icon.png and the link preview.
export const Mark = ({ className }: { className: string }) => (
  <svg viewBox="7 4 50 56" className={className} aria-hidden="true">
    <path d="M7 60V16.5a12.5 12.5 0 0 1 25 0v5.28A21.4 21.4 0 0 0 27.43 60Z" fill="currentColor" />
    <circle cx="39" cy="42" r="18" className="fill-today" />
  </svg>
);

export function Logo() {
  return (
    <p className="font-display text-h2 font-bold tracking-tight whitespace-nowrap">
      <Mark className="mr-[0.3em] inline-block h-[1.2em] w-auto overflow-visible align-[-0.25em]" />
      {site.name}
    </p>
  );
}
