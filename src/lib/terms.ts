// NEAR asks us to show an owner two sets of terms before they sign, and to keep proof that they
// accepted them (the kit's README, "Create an agent"). Without both links nobody can make a wallet.

/** `asOf` is the day we last read them, so a wallet can say which version its owner saw. */
export type Terms = { near: string; outlayer: string; asOf: string };

const link = (text = ""): string | null => (URL.canParse(text) && new URL(text).protocol === "https:" ? text : null);

export function terms(): Terms | null {
  const near = link(process.env.OWNER_TERMS_URL);
  const outlayer = link(process.env.OUTLAYER_TERMS_URL);
  const asOf = process.env.TERMS_AS_OF ?? "";
  return near && outlayer && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? { near, outlayer, asOf } : null;
}
