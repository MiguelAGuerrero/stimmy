// Where imported sounds are kept: IndexedDB, one record per sound, so they
// survive a reload and work offline in the installed app. The page asks for
// persistent storage so the browser does not clear them; if it may not, the
// Sounds panel says they may be cleared when space runs low. Where IndexedDB
// cannot be used, they are kept in memory, for this visit only.

import type { Mark } from "../sources/clip.ts";
import type { Fill } from "../sources/fill.ts";
import type { LevelLane } from "../sources/levels.ts";
import type { Phases } from "../sources/phases.ts";
import type { SoundPart } from "../sources/parts.ts";
import type { Part } from "../sources/trim.ts";
import type { Made } from "../sources/phrase.ts";
import type { DipPoint } from "../sources/tame.ts";
import type { Folder } from "../sources/folders.ts";
import { forgetUnwritten, withUnwritten } from "./unwritten.ts";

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
  /** What makes runs of its marks, each a stretch with its settings (web/sources/fill.ts); the marks it made are among `marks`. */
  readonly fills?: readonly Fill[];
  /** Automation: levels drawn over the sound, or following its loudness. Missing in sounds kept before step 50. */
  readonly levels?: readonly LevelLane[];
  /**
   * The part that plays, in the file's seconds; missing, all of it. Trim and
   * Trim silence set it and keep the rest, audio and marks, until Apply cuts
   * it for good (web/sources/trim.ts).
   */
  readonly part?: Part | undefined;
  /** Time markers, in the file's seconds, in order: reference lines to see where and to snap to (web/sources/markers.ts). */
  readonly markers?: readonly number[];
  /** Whether it plays round and round, its marks with it, until stopped (a pad then starts and stops it). Missing: once. */
  readonly loop?: boolean;
  /**
   * How much louder or quieter it plays than its file, in dB: Even out's gain
   * toward the set's middle (web/sources/loudness.ts). Applied as it plays,
   * to what is heard only, never to its marks. Missing: 0.
   */
  readonly gain?: number;
  /**
   * Its loud parts tamed (Even out): a dip in dB over the file's seconds,
   * applied to what is heard as it plays (web/sources/tame.ts). Missing: none.
   */
  readonly dip?: readonly DipPoint[];
  /** Its build-ups, hits and tails, in the file's seconds, as marked by hand (web/sources/parts.ts). Missing: found when asked for. */
  readonly parts?: readonly SoundPart[] | undefined;
  /** The same as kept before step 359: one of each, in turn. Read where there are no parts. */
  readonly phases?: Phases | undefined;
  /** What it was made from, if it was made in the synthesizer, or as a sequence of another sound, rather than imported: opened again to change it (docs/synth-plan.md). */
  readonly made?: Made;
  /** Whether the marks are the wand's, untouched. */
  readonly auto: boolean;
  /**
   * The one entity it drove, in sounds kept before step 54. Ignored: a sound
   * has no selector, so every entity that listens to its marks hears it
   * (docs/signals-plan.md).
   */
  readonly target?: string;
  /** When it was imported, for the list's order. */
  readonly added: number;
}

/**
 * A copy of `blob` held in memory. A sound's audio read from the store is, on
 * an iPhone, a reference to a file the store keeps, and the store deletes that
 * file when the sound is deleted or its audio replaced (a trim): kept for
 * Undo, it could then no longer be read, and putting it back failed. Audio
 * kept for Undo is copied first (step 73).
 */
export async function inMemory(blob: Blob): Promise<Blob> {
  return new Blob([await blob.arrayBuffer()], { type: blob.type });
}

export interface SoundStore {
  list(): Promise<SoundRecord[]>;
  put(record: SoundRecord): Promise<void>;
  remove(id: string): Promise<void>;
  /** Whether the browser keeps the store until the person clears it. */
  persistent(): boolean;
  /** Whether the sounds are kept in memory only, so they go when the page does. */
  readonly memory: boolean;
  /** The library's folders (web/sources/folders.ts), as stored: each is checked as it is read. */
  folders(): Promise<unknown[]>;
  putFolder(folder: Folder): Promise<void>;
  removeFolder(id: string): Promise<void>;
}

const DATABASE = "stimmy";
const SOUNDS = "sounds";
/** The folders, called kits when they came in version 2 (step 144). */
const KITS = "kits";

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** A write, settled when its transaction commits (or fails, as when storage is full), not when it is queued. */
const committed = (db: IDBDatabase, write: (store: IDBObjectStore) => void, name = SOUNDS) =>
  new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(name, "readwrite");
    write(transaction.objectStore(name));
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("not kept"));
  });

/** How long opening may take before the sounds are kept in memory instead (45.L2). */
const OPEN_FOR = 5000;

/** Open the database: rejects where IndexedDB cannot be used (some private windows), is blocked, or is slow. */
function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 2);
    const timer = window.setTimeout(() => reject(new Error("opening the sounds took too long")), OPEN_FOR);
    opening.onupgradeneeded = (event) => {
      // From nothing to version 1: the sounds' store. Later versions add their own steps here.
      if (event.oldVersion < 1) opening.result.createObjectStore(SOUNDS, { keyPath: "id" });
      // To version 2: the kits' store; the sounds stay as they are.
      if (event.oldVersion < 2) opening.result.createObjectStore(KITS, { keyPath: "id" });
    };
    // Another tab holds an older version open: wait for the timer rather than hang.
    opening.onblocked = () => undefined;
    opening.onsuccess = () => {
      window.clearTimeout(timer);
      const db = opening.result;
      // A newer version opened in another tab: let it upgrade; this tab opens again when it next writes.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    opening.onerror = () => {
      window.clearTimeout(timer);
      reject(opening.error);
    };
  });
}

/** Open the store. Rejects where IndexedDB cannot be used, so the page can keep sounds in memory. */
export async function openSoundStore(): Promise<SoundStore> {
  let db = await connect();
  /** Closed by the browser (storage cleared) or for another tab's upgrade: opened again on next use. */
  let closed = false;
  const watch = (opened: IDBDatabase) => {
    opened.onclose = () => (closed = true);
    const close = opened.onversionchange;
    opened.onversionchange = (event) => {
      closed = true;
      close?.call(opened, event);
    };
  };
  watch(db);
  const open = async () => {
    if (closed) {
      db = await connect();
      closed = false;
      watch(db);
    }
    return db;
  };
  // Asked only once something is kept: Firefox asks the person, and a
  // question on opening the page would come from nowhere.
  let persistent = (await navigator.storage?.persisted?.().catch(() => false)) ?? false;
  return {
    memory: false,
    persistent: () => persistent,
    async list() {
      const all = (await done((await open()).transaction(SOUNDS, "readonly").objectStore(SOUNDS).getAll())) as SoundRecord[];
      // What the page went away with before it was written is written now.
      const { sounds, late } = withUnwritten(all.sort((a, b) => a.added - b.added));
      for (const record of late) void committed(db, (sounds) => sounds.put(record)).then(() => forgetUnwritten(record.id), () => undefined);
      return sounds;
    },
    async put(record) {
      await committed(await open(), (sounds) => sounds.put(record));
      if (!persistent) persistent = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    },
    async remove(id) {
      await committed(await open(), (sounds) => sounds.delete(id));
    },
    async folders() {
      return (await done((await open()).transaction(KITS, "readonly").objectStore(KITS).getAll())) as unknown[];
    },
    async putFolder(folder) {
      await committed(await open(), (kits) => kits.put(folder), KITS);
    },
    async removeFolder(id) {
      await committed(await open(), (kits) => kits.delete(id), KITS);
    },
  };
}

/** A store in memory, for where IndexedDB cannot be used: kept for this visit only. */
export function memorySoundStore(): SoundStore {
  const records = new Map<string, SoundRecord>();
  const kits = new Map<string, Folder>();
  return {
    memory: true,
    persistent: () => false,
    list: async () => [...records.values()].sort((a, b) => a.added - b.added),
    put: async (record) => void records.set(record.id, record),
    remove: async (id) => void records.delete(id),
    folders: async () => [...kits.values()],
    putFolder: async (folder) => void kits.set(folder.id, folder),
    removeFolder: async (id) => void kits.delete(id),
  };
}
