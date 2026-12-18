// Where imported sounds are kept: IndexedDB, one record per sound, so they
// survive a reload and work offline in the installed app. The page asks for
// persistent storage so the browser does not clear them; if it may not, the
// Sounds panel says they are kept for this visit only.

import type { Mark } from "../sources/clip.ts";
import type { LevelLane } from "../sources/levels.ts";

export interface SoundRecord {
  readonly id: string;
  readonly name: string;
  /** The file as imported. */
  readonly bytes: Blob;
  /** Seconds played: the file's length, or 60 if only its first 60 s are used. */
  readonly length: number;
  /** The waveform, for drawing: the loudest sample of each of `PEAKS` stretches, from 0 to 1. */
  readonly peaks: readonly number[];
  readonly marks: readonly Mark[];
  /** Automation: levels drawn over the sound, or following its loudness. Missing in sounds kept before step 50. */
  readonly levels?: readonly LevelLane[];
  /** Whether the marks are the wand's, untouched. */
  readonly auto: boolean;
  /** The entity it drives. */
  readonly target: string;
  /** When it was imported, for the list's order. */
  readonly added: number;
}

export interface SoundStore {
  list(): Promise<SoundRecord[]>;
  put(record: SoundRecord): Promise<void>;
  remove(id: string): Promise<void>;
  /** Whether the browser keeps the store until the person clears it. */
  persistent(): boolean;
}

const DATABASE = "stimmy";
const SOUNDS = "sounds";

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** A write, settled when its transaction commits (or fails, as when storage is full), not when it is queued. */
const committed = (db: IDBDatabase, write: (store: IDBObjectStore) => void) =>
  new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(SOUNDS, "readwrite");
    write(transaction.objectStore(SOUNDS));
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("not kept"));
  });

/** Open the store. Rejects where IndexedDB cannot be used (some private windows). */
export async function openSoundStore(): Promise<SoundStore> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(SOUNDS, { keyPath: "id" });
  const db = await done(opening);
  // Asked only once something is kept: Firefox asks the person, and a
  // question on opening the page would come from nowhere.
  let persistent = (await navigator.storage?.persisted?.().catch(() => false)) ?? false;
  const store = (mode: IDBTransactionMode) => db.transaction(SOUNDS, mode).objectStore(SOUNDS);
  return {
    persistent: () => persistent,
    async list() {
      const all = (await done(store("readonly").getAll())) as SoundRecord[];
      return all.sort((a, b) => a.added - b.added);
    },
    async put(record) {
      await committed(db, (sounds) => sounds.put(record));
      if (!persistent) persistent = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    },
    async remove(id) {
      await committed(db, (sounds) => sounds.delete(id));
    },
  };
}

/** A store in memory, for where IndexedDB cannot be used: kept for this visit only. */
export function memorySoundStore(): SoundStore {
  const records = new Map<string, SoundRecord>();
  return {
    persistent: () => false,
    list: async () => [...records.values()].sort((a, b) => a.added - b.added),
    put: async (record) => void records.set(record.id, record),
    remove: async (id) => void records.delete(id),
  };
}
