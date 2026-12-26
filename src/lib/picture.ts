/** When the words and the picture are side by side. The same as `beside` in globals.css. */
export const BESIDE = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

/** Loads what's about to be shown, so it's there when the page changes. A slow line doesn't hold the page up for long. */
export async function load(...sources: string[]) {
  const pictures = sources.map((source) => {
    const picture = new Image();
    picture.src = source;
    return picture.decode();
  });
  await Promise.race([Promise.allSettled(pictures), new Promise((resolve) => setTimeout(resolve, 1500))]);
}

export const shape = () => (matchMedia(BESIDE).matches ? "wide" : "tall");
