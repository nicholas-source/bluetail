import type { FromHome } from "./pair.ts";
import type { PhoneKey } from "./phone-key.ts";

// What this phone keeps. The key goes into the browser's database as it is, a key that can sign and
// can't be read, so it never passes through text. Clearing the site's data deletes it (D-003).

export type SavedPhone = {
  /** Once home has let this phone in. */
  wallet?: FromHome & { key: PhoneKey };
  /** While it's being introduced: survives a closed tab. */
  pairing?: { secret: string; key: PhoneKey };
};

const STORE = "phone";
const THIS = "this";
const COMPUTER = "computer";

const done = <Result>(request: IDBRequest<Result>) =>
  new Promise<Result>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function store<Result>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<Result>): Promise<Result> {
  const opening = indexedDB.open("bluetail", 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const db = await done(opening);
  try {
    const transaction = db.transaction(STORE, mode);
    const kept = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const result = await done(work(transaction.objectStore(STORE)));
    await kept; // written for good, not just asked for
    return result;
  } finally {
    db.close();
  }
}

export const loadPhone = async (): Promise<SavedPhone> => ((await store("readonly", (phone) => phone.get(THIS))) as SavedPhone | undefined) ?? {};

export async function savePhone(phone: SavedPhone): Promise<void> {
  await store("readwrite", (saved) => saved.put(phone, THIS));
  // Asks the browser not to clear this when it's short of room. It may say no.
  await navigator.storage?.persist?.().catch(() => false);
}

/** A payment being sent from home. Kept so a closed tab can carry on, and deleted when it's over. `sent` once it may have gone, so it's never offered twice. */
export type FromComputer = { grantId: string; key: PhoneKey; amount: string; to: string; sent?: boolean };

export const loadComputer = async (): Promise<FromComputer | null> => ((await store("readonly", (kept) => kept.get(COMPUTER))) as FromComputer | undefined) ?? null;
export const saveComputer = async (computer: FromComputer): Promise<void> => void (await store("readwrite", (kept) => kept.put(computer, COMPUTER)));
export const dropComputer = async (): Promise<void> => void (await store("readwrite", (kept) => kept.delete(COMPUTER)));
