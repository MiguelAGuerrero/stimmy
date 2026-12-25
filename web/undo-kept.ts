// The undo history of each scene edited, kept on the device, so a reload (an
// installed app is reloaded by the system often) leaves ↶ and ↷ as they were.
// In a database of its own: a history is many copies of a scene, and must
// never take the room the scenes themselves are kept in (scenes/mine.ts).

/** A scene's history: how it was after each edit, as text, and which of those it is at. */
export interface History {
  readonly states: readonly string[];
  readonly at: number;
}

/** The most steps kept of a scene, and the most characters they come to together. */
const MOST = 100;
const ROOM = 4_000_000;
/** The most scenes whose history is kept: the one edited longest ago goes first. */
const SCENES = 12;

/** `history` with only as much of it as is kept: those nearest where it is at, going back first. */
export function kept({ states, at }: History): History {
  let [from, to] = [at, at];
  let room = ROOM - (states[at]?.length ?? 0);
  const fits = (k: number) => k >= 0 && k < states.length && to - from + 1 < MOST && states[k]!.length <= room;
  while (fits(from - 1)) room -= states[--from]!.length;
  while (fits(to + 1)) room -= states[++to]!.length;
  return { states: states.slice(from, to + 1), at: at - from };
}

/**
 * A history read back, for a scene that is now `now`: none where it is another's, or of something else. `asNow`
 * says a state as one of today is written. Where only what the scene names for itself was changed since (a
 * component of its own, edited on its page), that is one more step.
 */
export function readBack(read: unknown, now: string, asNow: (state: string) => string = (state) => state): History | undefined {
  const { states, at } = (typeof read === "object" && read !== null ? read : {}) as Partial<History>;
  if (!Array.isArray(states) || !states.every((it) => typeof it === "string") || typeof at !== "number" || states[at] === undefined) return undefined;
  if (states[at] === now) return { states, at };
  try {
    const was = asNow(states[at]);
    if (was === now) return { states: states.map((it, k) => (k === at ? now : it)), at };
    if (bare(was) === bare(now)) return { states: [...states.slice(0, at + 1), now], at: at + 1 };
  } catch { /* of something else */ }
  return undefined;
}
/** A scene as text, but for what it names for itself. */
function bare(state: string): string {
  const { components: _components, formulas: _formulas, ...rest } = JSON.parse(state) as Record<string, unknown>;
  return JSON.stringify(rest);
}

const STORE = "histories";
const db = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const opening = indexedDB.open("stimmy-undo", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onsuccess = () => {
      opening.result.onversionchange = () => opening.result.close();
      resolve(opening.result);
    };
    opening.onerror = () => reject(opening.error);
  });
let opened: Promise<IDBDatabase> | undefined;
/** Where nothing can be kept, a history lasts as long as the page. */
const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore | undefined> => {
  try {
    return (await (opened ??= db())).transaction(STORE, mode).objectStore(STORE);
  } catch {
    opened = undefined;
    return undefined;
  }
};

/** The history kept of `scene`, as it was written. */
export async function historyOf(scene: string): Promise<unknown> {
  const from = await store("readonly");
  return from === undefined ? undefined : new Promise((resolve) => {
    const got = from.get(scene);
    got.onsuccess = () => resolve(got.result);
    got.onerror = () => resolve(undefined);
  });
}

/** Keep `history` as `scene`'s. */
export async function keepHistory(scene: string, history: History): Promise<void> {
  // As it is now: it may have gone on by the time the store is open.
  const written = { ...kept(history), changed: Date.now() };
  const into = await store("readwrite");
  if (into === undefined) return;
  into.put(written, scene);
  const all: { key: IDBValidKey; changed: number }[] = [];
  into.openCursor().onsuccess = (event) => {
    const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
    if (cursor !== null) {
      all.push({ key: cursor.key, changed: (cursor.value as { changed?: number }).changed ?? 0 });
      return cursor.continue();
    }
    for (const { key } of all.sort((a, b) => b.changed - a.changed).slice(SCENES)) into.delete(key);
  };
}
