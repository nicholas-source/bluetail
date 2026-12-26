import { Title } from "../title";

/** The top of every view but the first: the way back, where you are, and what's left, beside the coin unless the view has it. */
export function Bar({ title, quiet, left, coin = true, onBack }: { title: string; quiet?: boolean; left: string | null; coin?: boolean; onBack: () => void }) {
  return (
    <header className="on-picture bar">
      <button type="button" className="bar-back" onClick={onBack} aria-label="Back">
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
          <path d="M14.5 5 8 12l6.5 7" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <Title quiet={quiet} className="font-display text-h2 font-bold tracking-tight">
        {title}
      </Title>
      {left && (
        <p className="ml-auto flex items-center gap-2 text-small leading-tight font-semibold">
          {coin && <span className="coin-small" aria-hidden />}
          <span>
            Left today <span className="money block text-body">${left}</span>
          </span>
        </p>
      )}
    </header>
  );
}
