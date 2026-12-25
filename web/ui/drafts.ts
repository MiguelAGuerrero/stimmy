// What is being made and is not kept yet: a sound in the synthesizer, a
// sequence in its editor. Left by any way out, the page's own end included, it
// is as it was when its editor is opened again. On the device, the latest few.

/** The most drafts held of one sort: the oldest is forgotten first. */
const MOST = 8;

/** Drafts by what they are of, the latest last; as text, so they are read the same from anywhere. */
export type Drafts = readonly (readonly [of: string, draft: unknown])[];

export const withDraft = (drafts: Drafts, of: string, draft: unknown): Drafts => [...withoutDraft(drafts, of), [of, draft] as const].slice(-MOST);
export const withoutDraft = (drafts: Drafts, of: string): Drafts => drafts.filter(([one]) => one !== of);
/** Drafts read back: anything else is none. */
export function draftsFrom(text: string | null): Drafts {
  try {
    const read: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(read) ? read.filter((it): it is [string, unknown] => Array.isArray(it) && typeof it[0] === "string" && typeof it[1] === "object" && it[1] !== null) : [];
  } catch {
    return [];
  }
}

export interface DraftBox<T> {
  of(what: string): T | undefined;
  keep(what: string, draft: T): void;
  forget(what: string): void;
}

/** The drafts of one sort, `key` in the device's storage. `save` keeps the one open, if any, as the page is put away. */
export function draftBox<T>(key: string, save: () => void): DraftBox<T> {
  // Storage refused, they last as long as the page.
  let drafts: Drafts = [];
  try { drafts = draftsFrom(localStorage.getItem(key)); } catch { /* none */ }
  const put = (next: Drafts) => {
    drafts = next;
    try { localStorage.setItem(key, JSON.stringify(drafts)); } catch { /* as above */ }
  };
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && save());
  return {
    of: (what) => drafts.find(([one]) => one === what)?.[1] as T | undefined,
    keep: (what, draft) => put(withDraft(drafts, what, draft)),
    forget: (what) => put(withoutDraft(drafts, what)),
  };
}
