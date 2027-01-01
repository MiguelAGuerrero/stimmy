// How the app itself moves, as against a scene: three speeds and one curve,
// the same in the styles (`--quick`, `--steady`, `--slow`, `--ease` in
// web/index.html), and nothing that travels where the device asks for less
// motion: it fades there instead. What a finger drags follows it either way.
//
//   quick    what answers a touch: a switch, a chevron, a note put up
//   steady   what goes from one place to another: a level, a row, the drawer
//   slow     what comes or goes as a whole: a picture over the page
//
// The styles have two more, `--go-quick` and `--go`, for what travels: nothing
// at all with less motion. Here `travels` is that for a style written by hand.
//
// A list that changes moves as one (`redrawn` for a list made again at each
// edit, `watched` for one whose rows stay the same elements): what stays goes
// to its new place, what is new comes in, and what is gone fades where it was.

export const PACE = { quick: 120, steady: 200, slow: 300 } as const;
export const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const less = typeof matchMedia === "undefined" ? undefined : matchMedia("(prefers-reduced-motion: reduce)");
/** Whether the device asks for less motion, now. */
export const calm = (): boolean => less?.matches === true;

/** The transition of `property`, which travels: none with less motion, or while a finger has it (`smooth` false). */
export const travels = (property: string, smooth = true): string => (smooth && !calm() ? `${property} ${PACE.steady}ms ${EASE}` : "none");

/** Comes in from `from`, a transform; with less motion, where it is, faded in. */
export function comes(element: Element, from: string, faded = true): void {
  const still = calm();
  element.animate([{ ...(faded || still ? { opacity: 0 } : {}), ...(still ? {} : { transform: from }) }, {}], { duration: PACE.steady, easing: EASE });
}

// ---------------------------------------------------------------- lists

/** Where a row is, in the window. */
export interface Spot {
  readonly left: number;
  readonly top: number;
}
/** What a change of a list comes to, by row: those to go from where they were (`by`, from where they are), those that are new, those gone. */
export interface Change {
  readonly goes: readonly { readonly id: string; readonly by: Spot }[];
  readonly comes: readonly string[];
  readonly gone: readonly string[];
}
/** `before` and `after`, each row's place. Nothing in common, it is another list: nothing moves. */
export function changeOf(before: ReadonlyMap<string, Spot>, after: ReadonlyMap<string, Spot>): Change {
  const none: Change = { goes: [], comes: [], gone: [] };
  if (before.size === 0 || (after.size > 0 && ![...after.keys()].some((id) => before.has(id)))) return none;
  return {
    goes: [...after].flatMap(([id, now]) => {
      const was = before.get(id);
      if (was === undefined) return [];
      const by = { left: was.left - now.left, top: was.top - now.top };
      return Math.abs(by.left) < 1 && Math.abs(by.top) < 1 ? [] : [{ id, by }];
    }),
    comes: [...after.keys()].filter((id) => !before.has(id)),
    gone: [...before.keys()].filter((id) => !after.has(id)),
  };
}

type Rows = ReadonlyMap<string, HTMLElement>;
const spotsOf = (rows: Rows): Map<string, Spot> => new Map([...rows].flatMap(([id, row]) => {
  if (!row.isConnected || row.offsetParent === null) return [];
  const { left, top } = row.getBoundingClientRect();
  return [[id, { left, top }] as const];
}));
/** A copy of `row` as it looks, its pictures too: a canvas is copied empty. */
export function pictureOf(row: HTMLElement): HTMLElement {
  const ghost = row.cloneNode(true) as HTMLElement;
  const [drawn, blank] = [row.querySelectorAll("canvas"), ghost.querySelectorAll("canvas")];
  drawn.forEach((canvas, k) => {
    try {
      blank[k]?.getContext("2d")?.drawImage(canvas, 0, 0);
    } catch {
      // Left empty.
    }
  });
  ghost.removeAttribute("id");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  return ghost;
}

/** Move the rows `now` from where they were; `fade` leaves a picture of one that is gone. */
function settle(before: ReadonlyMap<string, Spot>, now: Rows, fade: (id: string, was: Spot) => void): void {
  const change = changeOf(before, spotsOf(now));
  if (!calm()) for (const { id, by } of change.goes) now.get(id)!.animate([{ transform: `translate(${by.left}px, ${by.top}px)` }, {}], { duration: PACE.steady, easing: EASE });
  for (const id of change.comes) comes(now.get(id)!, "translateY(-8px)");
  for (const id of change.gone) fade(id, before.get(id)!);
}
/** `ghost` in `box` where a row was, until it has faded; it is no row of it, to a finger or a reader. */
function fades(ghost: HTMLElement, box: HTMLElement, width: number, { left, top }: Spot): void {
  ghost.classList.add("row-gone");
  Object.assign(ghost.style, { width: `${width}px`, left: "0", top: "0" });
  box.append(ghost);
  // From wherever its place in the box is measured.
  const at = ghost.getBoundingClientRect();
  Object.assign(ghost.style, { left: `${left - at.left}px`, top: `${top - at.top}px` });
  const faded = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PACE.quick, easing: "ease-out", fill: "forwards" });
  const off = () => ghost.remove();
  faded.addEventListener("finish", off);
  faded.addEventListener("cancel", off);
}

/** The rows of each list as last on the page, by the list. */
const lists = new Map<string, Rows>();
/** Where they were before the change now being drawn: kept over its being drawn twice. */
const waiting = new Map<string, { readonly before: Map<string, Spot>; readonly pictures: ReadonlyMap<string, HTMLElement>; readonly wide: number }>();

/** Where the rows of the lists on the page were as the panel they are in began to be drawn again. */
const noted = new Map<string, { readonly before: Map<string, Spot>; readonly wide: number }>();
const whereIn = (rows: Rows) => ({ before: spotsOf(rows), wide: [...rows.values()].find((row) => row.isConnected)?.offsetWidth ?? 0 });
/** A panel is about to be emptied and drawn again: its lists are remembered as they are on the page, for this frame. */
export function note(): void {
  if (noted.size === 0) requestAnimationFrame(() => noted.clear());
  for (const [list, rows] of lists) {
    const [first] = rows.values();
    if (first?.isConnected === true) noted.set(list, whereIn(rows));
  }
}

/**
 * The list `list` is made again, as `rows`, each under its id: called as they are made,
 * before they take the last ones' place on the page. `from` says where a row comes from
 * that is not where it was, such as under a finger that let go of it.
 */
export function redrawn(list: string, rows: Rows, from?: ReadonlyMap<string, Spot>): void {
  const last = lists.get(list);
  if (last !== undefined && !waiting.has(list)) {
    const ids = [...rows.keys()];
    const same = last.size === rows.size && [...last.keys()].every((id, i) => id === ids[i]);
    if (!same || from !== undefined) {
      const { before, wide } = noted.get(list) ?? whereIn(last);
      const pictures = new Map([...before.keys()].filter((id) => !rows.has(id) && from?.has(id) !== true).map((id) => [id, pictureOf(last.get(id)!)] as const));
      for (const [id, spot] of from ?? []) if (before.has(id)) rows.has(id) ? before.set(id, spot) : before.delete(id);
      waiting.set(list, { before, pictures, wide });
      // Not drawn after all: forgotten.
      requestAnimationFrame(() => requestAnimationFrame(() => waiting.delete(list)));
    }
  }
  // Once it is in the page and in its place there, before it is seen.
  requestAnimationFrame(() => {
    const [first] = rows.values();
    // One made only to be read is never on the page.
    if (first !== undefined && !first.isConnected) return;
    const was = waiting.get(list);
    waiting.delete(list);
    if (first === undefined) return void lists.delete(list);
    lists.set(list, rows);
    if (was === undefined) return;
    settle(was.before, rows, (id, spot) => {
      const ghost = was.pictures.get(id);
      if (ghost !== undefined) fades(ghost, first.parentElement!, was.wide, spot);
    });
  });
}

/** `box` is about to change, its rows the same elements: call what this gives once it has. */
export function watched(box: HTMLElement): () => void {
  const ids = new Map<HTMLElement, string>();
  const rows = (): Rows => new Map(([...box.children] as HTMLElement[]).filter((row) => !row.hidden && !row.classList.contains("row-gone")).map((row) => {
    if (!ids.has(row)) ids.set(row, String(ids.size));
    return [ids.get(row)!, row];
  }));
  if (box.offsetParent === null) return () => {};
  const was = rows();
  const before = spotsOf(was);
  // One taken away has no width to read after.
  const wide = new Map([...was].map(([id, row]) => [id, row.offsetWidth]));
  return () => {
    if (box.offsetParent === null) return;
    settle(before, rows(), (id, spot) => {
      const ghost = pictureOf(was.get(id)!);
      ghost.hidden = false;
      fades(ghost, box, wide.get(id)!, spot);
    });
  };
}
