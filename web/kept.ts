// What the person made, kept on this device: records of things by name, each
// under one key of the browser's storage (scenes, components, motions,
// formulas, state machines). Two things are promised of them, whatever the
// record holds:
//
//   One that cannot be read never costs the others. It is left out of what is
//   read, and left as it is in what is written.
//   Nothing is written but what changed. The record is read again just before,
//   so what another tab kept since this page read it stays.

type Raw = Record<string, unknown>;

export const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

/** The record under `key` as it is written; undefined where it is there and is no record. Throws where storage is refused. */
function rawOf(key: string): Raw | undefined {
  const text = localStorage.getItem(key);
  if (text === null) return {};
  try {
    const raw: unknown = JSON.parse(text);
    return raw === null ? {} : isRecord(raw) ? raw : undefined;
  } catch {
    return undefined;
  }
}

/** What is kept under `key`, in the order it was first kept, each as `asNow` reads it: without those it gives undefined for, or throws at. Nothing where storage is refused. */
export function readKept<T>(key: string, asNow: (value: unknown, name: string) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  let raw: Raw | undefined;
  try {
    raw = rawOf(key);
  } catch {
    return out;
  }
  for (const [name, value] of Object.entries(raw ?? {})) {
    try {
      const read = asNow(value, name);
      if (read !== undefined) out[name] = read;
    } catch { /* kept as it is (`writeKept`), and told of (`unreadIn`) */ }
  }
  return out;
}

/** Every name taken under `key`, those that cannot be read included: a new thing is given none of them. */
export function namesKept(key: string): ReadonlySet<string> {
  try {
    return new Set(Object.keys(rawOf(key) ?? {}));
  } catch {
    return new Set();
  }
}

/** How many things under `key` are kept and not among `read`; one where the whole of it cannot be read, or could not once (it was put aside). */
export function unreadIn(key: string, read: Readonly<Record<string, unknown>>): number {
  try {
    const raw = rawOf(key);
    return (raw === undefined ? 1 : Object.keys(raw).filter((name) => !Object.hasOwn(read, name)).length) + (localStorage.getItem(asideOf(key)) === null ? 0 : 1);
  } catch {
    return 0;
  }
}

/** Where a record that is no record is put before another is begun in its place. */
const asideOf = (key: string): string => `${key}.unread`;

/** Make what is kept under `key` what `next` has and `was` had not, and nothing else. Throws where storage is full or refused, and then nothing was changed. */
export function writeKept<T>(key: string, was: Readonly<Record<string, T>>, next: Readonly<Record<string, T>>): void {
  let raw = rawOf(key);
  if (raw === undefined) {
    localStorage.setItem(asideOf(key), localStorage.getItem(key)!);
    raw = {};
  }
  for (const name of Object.keys(was)) if (!Object.hasOwn(next, name)) delete raw[name];
  for (const [name, value] of Object.entries(next)) if (!Object.hasOwn(was, name) || was[name] !== value) raw[name] = value;
  localStorage.setItem(key, JSON.stringify(raw));
}

/** The same, as what is said where it could not be. */
export function triedToKeep<T>(key: string, was: Readonly<Record<string, T>>, next: Readonly<Record<string, T>>): string | undefined {
  try {
    writeKept(key, was, next);
    return undefined;
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** Call `again` when what is under `key` was changed by another page: in another tab, or while this one was left and is gone back to. */
export function onKeptElsewhere(key: string, again: () => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) again();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) again();
  });
}
