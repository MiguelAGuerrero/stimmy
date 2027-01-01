// What a level holds, as layers (docs/mockups/one-list.html,
// docs/layers-plan.md): front first, each a row with its eye, its picture, its
// name and how it is laid on, and a grip; those clipped marked, a mask a row
// under what it cuts. A row is gone into by a touch. Only DOM: what the rows
// are and what is done to them is the focus bar's (web/ui/focus.ts).
//
// Dragged by its grip, or held and then dragged, a row goes among those beside
// it, into a group it is let go of over, or, let go of over the trail above the
// list, out of the one it is in; held over either, that opens, and it goes on
// being dragged there. Held and let go of, it is chosen, and touches choose more.

import { calm, comes, EASE, PACE, pictureOf, redrawn, travels, type Spot } from "./motion.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import type { LayerAt, Place } from "./layer-edits.ts";

/** Layers beside each other: what `list` says is the same for all of them. */
export interface LayerList {
  readonly list: string;
  readonly place: Place | undefined;
  /** One place in it that holds one thing, by its key, or every place of a layout that holds nothing yet (none named): let go of there, it fills that. */
  readonly slot?: { readonly key?: string };
  /** In a tree of the whole scene, the entity they are in: a row never goes to another's. */
  readonly entity?: string;
}

export interface LayerRow {
  readonly id: string;
  readonly label: string;
  /** How it is laid on, where that was chosen. */
  readonly detail: string;
  readonly depth: number;
  readonly face: Node;
  readonly hidden: boolean;
  /** A group: its picture on others, as a stack. */
  readonly stack?: true;
  /** What is said over it: what it and those after it are to the first row. */
  readonly under?: string;
  /** The state whose view is open says something of it. */
  readonly said?: boolean;
  /** How it is tied to the row it goes with: clipped to the one beneath, or the mask of the one above. */
  readonly tie?: "inside" | "outside" | "mask" | undefined;
  /** What holds the others in the list, itself (a layout over its components): chosen by a touch, never gone into, and so are those under it, gone into by a second touch. */
  readonly whole?: true;
  /** In a tree: whether what it holds is listed under it, and opening it or closing it. */
  readonly open?: boolean;
  readonly toggle?: () => void;
  /** In a tree: it is what is chosen. */
  readonly here?: boolean;
  /** One of several chosen together. */
  readonly chosen?: boolean;
  /** Held, or with several being chosen touched, on a phone (`one`); pressed with Ctrl or ⌘ (`one`: it goes in or out of those chosen) or with Shift (`to`: all from the one chosen to it). */
  readonly pick?: (how: "one" | "to") => void;
  /** Which layer of its entity it is, where it is one. */
  readonly at?: LayerAt;
  /** It holds others, a level down. */
  readonly holds?: boolean;
  /** A slot, or what is in one: what fills it picked, first or again. */
  readonly fill?: { readonly label: "Fill" | "Change"; readonly run: () => void };
  /** A layout of several slots: held over, it opens to show them. */
  readonly slots?: true;
  /** Where what is dropped on it goes, if anything can. */
  readonly within?: LayerList | undefined;
  readonly go: () => void;
  /** What of the scene it is, for the scene to show while it is in the band: an entity, or these components of the one chosen. */
  readonly shows?: Pointed | undefined;
  readonly eye?: () => void;
  readonly remove?: () => void;
  /** Put in a group of its own, to add others to: offered on the row in the band, or the one chosen. */
  readonly group?: () => void;
  /** A group made a component: on the row in the band, or the one chosen. */
  readonly component?: () => void;
  /** An instance updated to its main, or a main put in the library: on the row in the band, or the one chosen. */
  readonly library?: { readonly label: string; readonly title: string; readonly run: () => void };
  /** Where it is, front first, among those beside it, and whether it can go anywhere else; none for what cannot be moved. */
  readonly spot?: LayerList & { readonly index: number; readonly free: boolean };
  /** Moved to `to`, with `above` of the others there in front of it. */
  readonly move?: (to: LayerList, above: number) => void;
  /** The same for all of `rows`, front first, together. */
  readonly moveWith?: (rows: readonly LayerRow[], to: LayerList, above: number) => void;
}

const button = (className: string, label: string, content: Node, run?: () => void): HTMLButtonElement => {
  const b = el("button", className, content);
  b.type = "button";
  b.title = b.ariaLabel = label;
  if (run !== undefined) b.addEventListener("click", run);
  return b;
};

/** Where a row goes when let go of over what is above the list. */
export interface LayerOut {
  readonly over: HTMLElement;
  /** What it is out of, for what is above the list to say while one is dragged. */
  readonly label: string;
  readonly to: LayerList;
  readonly above: number;
}

export interface Pointed {
  /** Several things, a box round each, in place of one. */
  readonly each?: readonly Pointed[];
  readonly entity?: string | undefined;
  readonly only?: ReadonlySet<string> | undefined;
}

/**
 * The list scrolled as a scrub (docs/mockups/scrub.html): its rows follow the finger, and the one that comes to the
 * band in its middle is pointed at, there and then. To the left, into it; to the right, back out; the level goes
 * aside with the finger. A touch on a row is the same move.
 */
export interface LayerScrub {
  /** The row to begin on, if it is still here; `NONE` for none of them. */
  readonly at?: string | undefined;
  /** The row in the band, as it changes: none when there are no rows. */
  readonly point: (row: LayerRow | undefined) => void;
  /** Out a level, where there is one above, asked as a drag begins. */
  readonly back: () => (() => void) | undefined;
  /** Several are being chosen: a touch on a row chooses it too, or no longer. */
  readonly picking?: boolean;
  /** What goes aside between levels. */
  readonly slide: HTMLElement;
  /** A level is gone to, `way` 1 into a row or -1 back out, let go of `from` px aside: what is drawn next arrives beside it, from the other side. */
  readonly leaving: (way: 1 | -1, from: number) => void;
}

/**
 * What `slide` shows, kept as a picture of itself where the finger left it (`from` px aside) and sent the rest of the
 * way off, while `slide` is drawn again as the next level and comes in beside it (`arrive`): one move, the two side by
 * side. With less motion, one fades into the other.
 */
export function carriedOff(slide: HTMLElement, from: number, way: 1 | -1): void {
  const ghost = pictureOf(slide);
  Object.assign(ghost.style, { position: "absolute", left: `${slide.offsetLeft}px`, top: `${slide.offsetTop}px`, width: `${slide.offsetWidth}px`, height: `${slide.offsetHeight}px`, margin: "0", pointerEvents: "none", transition: "none", opacity: "", transform: "" });
  slide.after(ghost);
  const at = `translateX(${from}px)`;
  const gone = ghost.animate(calm() ? [{ opacity: 1, transform: at }, { opacity: 0, transform: at }] : [{ transform: at }, { transform: `translateX(${-way * slide.offsetWidth}px)` }], { duration: PACE.steady, easing: EASE, fill: "forwards" });
  const off = () => ghost.remove();
  gone.addEventListener("finish", off);
  gone.addEventListener("cancel", off);
}

/** The level just drawn in `slide` comes in from the side the last did not leave by, beside it. */
export const arrive = (slide: HTMLElement, from: number, way: 1 | -1): void => comes(slide, `translateX(${from + way * slide.offsetWidth}px)`, false);

/** How far aside, in px, goes to another level once let go of. */
const GO = 24;
/** `LayerScrub.at` for no row in the band. */
export const NONE = "";

/** How high the words over a row are, in px (`.layer-under`). */
const UNDER = 24;

/** How long a row is held to be chosen, in ms, and how far a finger may stray in it, in px. */
const HOLD = 450;
const STRAY = 8;
/** The click a browser makes of a finger let go of is not one on the row now there: the list was made again under it. */
function noClick(): void {
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 150);
}

/** How much of the row before the one pointed at shows over the band, in px. */
const PEEK = 24;

function scrubbed(box: HTMLElement, track: HTMLElement, rows: readonly LayerRow[], cells: readonly HTMLElement[], scrub: LayerScrub, out: LayerOut | undefined): Under {
  const high = 44;
  const last = rows.length - 1;
  // Words over a row take room above it: how far down a place in the list is, and back.
  const worded = rows.findIndex((row) => row.under !== undefined);
  const down = (at: number) => at * high + (worded < 1 ? 0 : UNDER * Math.min(1, Math.max(0, at - worded + 1)));
  const placeAt = (y: number) => {
    const from = (worded - 1) * high;
    if (worded < 1 || y <= from) return y / high;
    return y >= from + high + UNDER ? (y - UNDER) / high : worded - 1 + (y - from) / (high + UNDER);
  };
  const begun = rows.findIndex((row) => row.id === scrub.at);
  let pos = Math.max(0, begun);
  // None in the band once it was let go of (`at` given as none), until one is brought to it: the level itself is what is chosen (the owner, step 295).
  let none = scrub.at === NONE && scrub.picking !== true;
  let pointed = -2;
  let busy = false;
  // The band is at the list's top: what is pointed at first, what follows it under it.
  // Past the first, it is half a row lower and the one before shows over it: a row gone by is never out of sight with no sign of it.
  const band = () => (none ? 2 : 2 + Math.min(Math.max(pos, 0), 1) * PEEK);
  const frame = box.querySelector<HTMLElement>(".layer-band");
  const place = (smooth: boolean) => {
    track.style.transition = travels("transform", smooth);
    track.style.transform = `translateY(${band() - down(pos)}px)`;
    if (frame !== null) {
      frame.style.transition = travels("top", smooth);
      frame.style.top = `${band()}px`;
      frame.style.opacity = none ? "0" : "";
    }
    box.classList.toggle("none", none);
    const now = none ? -1 : Math.max(0, Math.min(last, Math.round(pos)));
    if (now === pointed) return;
    // Scrolled under what is dragged, no row is pointed at.
    if (carrying()) return;
    pointed = now;
    cells.forEach((cell, k) => cell.classList.toggle("pointed", k === now && scrub.picking !== true));
    scrub.point(rows[now]);
  };
  let shift = 0;
  const aside = (x: number, smooth: boolean) => {
    shift = x;
    scrub.slide.style.transition = travels("transform", smooth);
    scrub.slide.style.transform = x === 0 ? "" : `translateX(${x}px)`;
  };
  /** To another level, in one move: this one goes on off to the side from where it is, and the other, drawn at once, comes in beside it. */
  const leave = (way: 1 | -1, then: () => void) => {
    busy = true;
    const from = shift;
    carriedOff(scrub.slide, from, way);
    scrub.leaving(way, from);
    aside(0, false);
    then();
  };
  const under: Under = {
    box, track, rows, cells, out,
    scroll: (by) => {
      pos = Math.max(0, Math.min(last, pos + by / high));
      place(false);
    },
    rest: () => {
      pos = Math.round(pos);
      place(true);
    },
    enter: (row) => leave(1, row.go),
    leave: out === undefined ? undefined : () => {
      const back = scrub.back();
      if (back !== undefined) leave(-1, back);
    },
  };
  const into = (k: number) => {
    if (scrub.picking === true) return rows[k]!.pick?.("one");
    // Under what holds them, a touch chooses, and goes into what is chosen already.
    const chosen = pointed === k;
    none = false;
    pos = k;
    place(true);
    if (rows[k]!.whole === true || (rows[0]!.whole === true && !chosen)) return;
    leave(1, rows[k]!.go);
  };
  // The list is made again at every edit: its place in the band is found once it is in the page.
  requestAnimationFrame(() => {
    if (box.isConnected) place(false);
  });
  box.addEventListener("wheel", (event) => {
    event.preventDefault();
    pos = none ? 0 : Math.max(0, Math.min(last, Math.round(pos) + Math.sign(event.deltaY)));
    none = false;
    place(true);
  }, { passive: false });
  let dragged = false;
  box.addEventListener("click", (event) => {
    // A drag is not a touch on what it ended over.
    if (dragged) {
      event.stopPropagation();
      event.preventDefault();
    }
  }, true);
  // Held, a row is chosen: never what a browser offers for a long press.
  box.addEventListener("contextmenu", (event) => event.preventDefault());
  box.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (busy || (event.target instanceof Element && event.target.closest(".layer-grip") !== null) || (event.pointerType === "mouse" && event.button !== 0)) return;
    const [x0, y0, p0] = [event.clientX, event.clientY, pos];
    let lock: "along" | "across" | "held" | undefined;
    // Held still, a row is chosen as it is let go of, or, dragged on from there, picked up.
    const on = event.target instanceof Element ? cells.findIndex((cell) => cell.querySelector(".layer-name")!.contains(event.target as Element)) : -1;
    let last_ = { x: x0, y: y0 };
    const hold = on < 0 || rows[on]!.pick === undefined ? undefined : window.setTimeout(() => {
      if (lock !== undefined || busy || !box.isConnected) return;
      lock = "held";
      dragged = true;
      cells[on]!.classList.add("held");
      navigator.vibrate?.(10);
    }, HOLD);
    let across = 0;
    let speed = 0;
    let seen = { t: performance.now(), p: pos };
    const back = scrub.picking === true ? undefined : scrub.back();
    const can = (way: number) => (way > 0 ? scrub.picking !== true && rows[pointed] !== undefined && rows[pointed]!.whole !== true : back !== undefined);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const [dx, dy] = [e.clientX - x0, e.clientY - y0];
      if (lock === "held") {
        if (Math.hypot(e.clientX - last_.x, e.clientY - last_.y) <= STRAY || rows[on]!.move === undefined) return;
        off();
        cells[on]!.classList.remove("held");
        return pickUp(under, on, e, scrub.slide);
      }
      last_ = { x: e.clientX, y: e.clientY };
      if (lock === undefined && Math.hypot(dx, dy) > STRAY) {
        lock = Math.abs(dy) >= Math.abs(dx) ? "along" : "across";
        dragged = true;
        if (lock === "along") none = false;
      }
      if (lock === "along") {
        pos = Math.max(-0.4, Math.min(last + 0.4, placeAt(down(p0) - dy)));
        const now = performance.now();
        if (now - seen.t > 16) {
          speed = 0.6 * speed + 0.4 * ((pos - seen.p) / (now - seen.t)) * 1000;
          seen = { t: now, p: pos };
        }
        place(false);
      } else if (lock === "across") {
        // From where it began to go aside, so it does not jump as it starts.
        across = dx - Math.sign(dx) * 8;
        // Nowhere to go that way: it stays where it is (the owner: "lock the drag for only when there is something next").
        aside(can(-across) ? across : 0, false);
      }
    };
    const off = () => {
      window.clearTimeout(hold);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      off();
      if (lock === "held") {
        cells[on]!.classList.remove("held");
        if (e.type !== "pointerup") return;
        noClick();
        rows[on]!.pick!("one");
      } else if (lock === "along") {
        // Let go moving, it carries a little and comes to rest on a row.
        pos = Math.max(0, Math.min(last, Math.round(pos + (performance.now() - seen.t < 80 ? speed * 0.18 : 0))));
        place(true);
      } else if (lock === "across") {
        // To the left goes in, to the right back out, as pages are pushed and popped.
        const way = across < 0 ? 1 : -1;
        if (e.type === "pointerup" && Math.abs(across) > GO - 8 && can(way)) {
          if (way > 0) leave(1, rows[pointed]!.go);
          else leave(-1, back!);
        } else aside(0, true);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
  // A touch on a row brings it to the band and goes into it, as a drag to the left does.
  cells.forEach((cell, k) => cell.querySelector<HTMLElement>(".layer-name")!.addEventListener("click", (event) => {
    event.stopImmediatePropagation();
    if (!busy) into(k);
  }, true));
  return under;
}

/** The rows let go of after a drag, each from where the finger had them: for the list drawn by what letting go does. */
let letGo: ReadonlyMap<string, Spot> | undefined;

/** `place`, which list it is: drawn again with other rows or in another order, they go to their places (`redrawn`). */
export function layerList(rows: readonly LayerRow[], place: string, out?: LayerOut, scrub?: LayerScrub): HTMLElement {
  const box = el("div", "layer-rows");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Layers");
  const cells = rows.map((row) => {
    const picking = scrub?.picking === true;
    const eye = picking ? el("span", `layer-tick${row.pick === undefined ? " none" : ""}`, icon("check")) : row.eye === undefined ? el("span", "layer-eye") : button("layer-eye", `${row.hidden ? "Show" : "Hide"} ${row.label}`, icon(row.hidden ? "eyeOff" : "eye"), row.eye);
    const name = button("layer-name", row.label, el("span", `layer-face loads${row.stack === true ? " stack" : ""}`, row.face));
    name.addEventListener("click", (event) => (row.pick !== undefined && (event.shiftKey || event.ctrlKey || event.metaKey) ? row.pick(event.shiftKey ? "to" : "one") : row.go()));
    name.append(el("span", "layer-words", el("b", "", row.label), ...(row.detail === "" ? [] : [el("small", "", row.detail)])));
    if (row.holds === true) name.append(icon("chev"));
    const cell = el("div", `layer-row${row.hidden ? " off" : ""}${row.said === true ? " said" : ""}`, eye);
    cell.dataset.layer = row.id;
    if (row.whole === true) cell.classList.add("whole");
    if (row.depth > 0) cell.append(Object.assign(el("span", "layer-pad"), { style: `width:${row.depth * 14}px` }));
    if (row.toggle !== undefined) {
      const twist = button("layer-twist", row.label, icon("chev"), row.toggle);
      twist.title = "";
      twist.setAttribute("aria-expanded", String(row.open === true));
      cell.append(twist);
    }
    if (row.here === true) {
      cell.classList.add("here");
      name.setAttribute("aria-current", "true");
    }
    if (row.chosen === true) {
      cell.classList.add("chosen");
      name.setAttribute("aria-pressed", "true");
    }
    if (row.tie !== undefined) {
      const mark = el("span", `layer-clip ${row.tie}`, icon(row.tie === "mask" ? "mask" : "clip"));
      mark.role = "img";
      mark.ariaLabel = { inside: "Clipped", outside: "Clipped outside", mask: "Mask" }[row.tie];
      cell.append(mark);
    }
    cell.append(name);
    if (picking && row.pick !== undefined) name.setAttribute("aria-pressed", String(row.chosen === true));
    if (row.fill !== undefined && !picking) cell.append(button(`layer-fill${row.fill.label === "Fill" ? " first" : ""}`, `${row.fill.label} ${row.label}`, el("span", "", row.fill.label), row.fill.run));
    if (row.library !== undefined && !picking) cell.append(button("layer-library", row.library.title, el("span", "", el("b", "", row.library.label), icon(row.library.label === "Update" ? "reset" : row.library.label === "Edit" ? "edit" : "keep")), row.library.run));
    if (row.component !== undefined && !picking) cell.append(button("layer-group", `Make ${row.label} a component`, icon("component"), row.component));
    if (row.group !== undefined && !picking) cell.append(button("layer-group", `Group ${row.label}`, icon("groupAdd"), row.group));
    if (row.remove !== undefined && !picking) cell.append(button("layer-bin", `Remove ${row.label}`, icon("trash"), row.remove));
    if (row.spot !== undefined && row.move !== undefined) cell.append(button("layer-grip", `Move ${row.label}`, icon("grip")));
    return cell;
  });
  redrawn(`layers ${place}`, new Map(rows.map((row, k) => [row.id, cells[k]!])), letGo);
  const grips = (under: Under, keeper: () => Element) => {
    cells.forEach((cell, k) => {
      const grip = cell.querySelector<HTMLElement>(".layer-grip");
      if (grip !== null) gripped(grip, under, k, keeper);
    });
    carry?.join(under);
  };
  if (scrub === undefined) {
    box.append(...cells);
    const scroller = () => box.closest(".sheet-scroll") ?? box;
    grips({
      box, track: box, rows, cells, out: undefined,
      scroll: (by) => void (scroller().scrollTop += by),
      enter: (row) => row.toggle?.(),
      leave: undefined,
    }, scroller);
    // On a tablet, held: one more of those chosen.
    cells.forEach((cell, k) => {
      const [row, name] = [rows[k]!, cell.querySelector<HTMLElement>(".layer-name")!];
      if (row.pick === undefined) return;
      let held = false;
      name.addEventListener("contextmenu", (event) => (event as PointerEvent).pointerType !== "mouse" && event.preventDefault());
      name.addEventListener("pointerdown", (event) => {
        held = false;
        if (event.pointerType === "mouse") return;
        const timer = window.setTimeout(() => {
          held = true;
          cell.classList.add("held");
          navigator.vibrate?.(10);
        }, HOLD);
        const move = (e: PointerEvent) => void (!held && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > STRAY && window.clearTimeout(timer));
        const up = (e: PointerEvent) => {
          window.clearTimeout(timer);
          name.removeEventListener("pointermove", move);
          name.removeEventListener("pointerup", up);
          name.removeEventListener("pointercancel", up);
          cell.classList.remove("held");
          if (!held || e.type !== "pointerup") return;
          noClick();
          row.pick!("one");
        };
        name.addEventListener("pointermove", move);
        name.addEventListener("pointerup", up);
        name.addEventListener("pointercancel", up);
      });
    });
    return box;
  }
  const track = el("div", "layer-track", ...cells.flatMap((cell, k) => (rows[k]!.under === undefined ? [cell] : [el("div", "layer-under", rows[k]!.under), cell])));
  box.classList.add("scrub");
  if (scrub.picking === true) box.classList.add("picking");
  box.append(track, el("div", "layer-band"));
  if (rows.length === 0) scrub.point(undefined);
  else grips(scrubbed(box, track, rows, cells, scrub, out), () => scrub.slide);
  return box;
}

/** Where row `from` would go, let go of between the `to`th of the others and the one before it, or on the `into`th. */
export function dropAt(rows: readonly LayerRow[], from: number, to: number, into?: number): { readonly to: LayerList; readonly above: number } | undefined {
  const drop = landing(without(rows, new Set([rows[from]!.id])), [rows[from]!], to, into);
  return drop === undefined ? undefined : { to: drop.to, above: drop.above };
}
/**
 * Where `moved` would go, let go of between the `to`th of `others`, the rows without them, and the one before it, or
 * on the `into`th. Under the last of an open group it is in that or beside it, whichever is nearest `depth`.
 */
export function landing(others: readonly LayerRow[], moved: readonly LayerRow[], to: number, into?: number, depth = Infinity): { readonly to: LayerList; readonly above: number; readonly depth: number } | undefined {
  const fits = (list: LayerList | undefined): list is LayerList => list !== undefined && moved.every(({ spot }) => list.entity === spot!.entity && (list.slot === undefined || moved.length === 1) && (list.list === spot!.list || (spot!.free && !list.list.startsWith("in:"))));
  /** How many of a list are in front of the row at `index` in it, those moved not counted. */
  const beforeIt = (spot: LayerList & { readonly index: number }) => spot.index - moved.filter((it) => it.spot!.list === spot.list && it.spot!.index < spot.index).length;
  if (into !== undefined) {
    const row = others[into];
    return fits(row?.within) ? { to: row!.within!, above: 0, depth: row!.depth + 1 } : undefined;
  }
  const [above, below] = [others[to - 1], others[to]];
  if (above?.open === true && above.within?.slot === undefined && fits(above.within)) return { to: above.within, above: 0, depth: above.depth + 1 };
  // Under a mask: after what it goes with. Under the last in a group: after it, or after the group.
  let found: { readonly to: LayerList; readonly above: number; readonly depth: number } | undefined;
  let seen = Infinity;
  for (let k = to - 1; k >= 0 && seen > (below?.depth ?? 0); k--) {
    const { spot, depth: its } = others[k]!;
    if (its >= seen || (below !== undefined && its < below.depth)) continue;
    seen = its;
    if (fits(spot) && (found === undefined || Math.abs(its - depth) < Math.abs(found.depth - depth))) found = { to: spot, above: beforeIt(spot) + 1, depth: its };
  }
  if (found !== undefined) return found;
  if (below?.spot !== undefined && fits(below.spot)) return { to: below.spot, above: beforeIt(below.spot), depth: below.depth };
  for (let k = to - 1; k >= 0; k--) {
    const { spot, depth: its } = others[k]!;
    if (spot !== undefined && fits(spot)) return { to: spot, above: beforeIt(spot) + 1, depth: its };
  }
  return undefined;
}
/** The rows without some and what is shown in them. */
function without<T extends LayerRow>(rows: readonly T[], ids: ReadonlySet<string>): T[] {
  let inside: number | undefined;
  return rows.filter((row) => {
    if (inside !== undefined && row.depth > inside) return false;
    inside = ids.has(row.id) ? row.depth : undefined;
    return inside === undefined;
  });
}

/** A list as it is dragged over. */
interface Under {
  readonly box: HTMLElement;
  readonly track: HTMLElement;
  readonly rows: readonly LayerRow[];
  readonly cells: readonly HTMLElement[];
  readonly out: LayerOut | undefined;
  /** Scrolled on by this many px. */
  readonly scroll: (by: number) => void;
  /** Let go of with nothing moved: it comes to rest on a row. */
  readonly rest?: () => void;
  /** Into a group held over, or out of this one: what is drawn next is dragged over in its place. */
  readonly enter: (row: LayerRow) => void;
  readonly leave: (() => void) | undefined;
}
/** Held over a group, or over what is above the list, this long, in ms, it opens. */
const OPENS = 650;
/** How far aside is a level in the tree, in px (`.layer-pad`). */
const STEP = 14;

/** The one drag there can be: it goes on over whichever list is drawn next (`join`). */
let carry: { readonly join: (under: Under) => void } | undefined;
/** Whether a layer is being dragged. */
export const carrying = (): boolean => carry !== undefined;

/**
 * Row `from` picked up, with the others chosen where it is one of them, by the pointer `event` has down. It is drawn
 * under the finger, over the page, so it goes on while the list under it becomes another: a group held over opens.
 */
function pickUp(under: Under, from: number, event: { readonly pointerId: number; readonly clientX: number; readonly clientY: number }, keeper: Element): void {
  if (carry !== undefined) return;
  const held = under.rows[from]!;
  const all = held.chosen === true ? under.rows.filter((row, k) => row.chosen === true && row.spot !== undefined && row.move !== undefined && !under.rows.slice(0, k).some((over, j) => over.chosen === true && over.depth < row.depth && under.rows.slice(j + 1, k).every((it) => it.depth > over.depth))) : [held];
  const ids = new Set(all.map(({ id }) => id));
  const start = { x: event.clientX, y: event.clientY };
  let at = start;
  let dragged = false;
  let ghost: HTMLElement | undefined;
  let grabbed = 0;
  let others: readonly LayerRow[] = [];
  let left: readonly HTMLElement[] = [];
  let [to, into, leaving]: [number, number | undefined, boolean] = [0, undefined, false];
  let drop: ReturnType<typeof landing>;
  let over: { readonly what: string; readonly since: number } | undefined;
  let frame = 0;
  const slot = el("div", "layer-slot");
  // A list under words has them over its second row.
  const worded = () => under.rows.findIndex((row) => row.under !== undefined);
  let high = 44;
  const topOf = (k: number) => k * high + (worded() > 0 && k >= worded() ? UNDER : 0);
  const lay = (next: Under) => {
    under = next;
    others = without(under.rows, ids);
    const stay = new Set(others.map(({ id }) => id));
    left = under.cells.filter((_, k) => stay.has(under.rows[k]!.id));
    under.cells.forEach((cell, k) => cell.classList.toggle("carried", !stay.has(under.rows[k]!.id)));
        const first = under.rows.findIndex((row) => ids.has(row.id));
    to = first < 0 ? others.length : under.rows.slice(0, first).filter((row) => stay.has(row.id)).length;
    [into, leaving, over] = [undefined, false, undefined];
    under.box.classList.add("carrying");
    under.track.append(slot);
    under.out?.over.setAttribute("data-out", under.out.label);
  };
  const lift = () => {
    dragged = true;
    const cell = under.cells[from]!;
    const box = cell.getBoundingClientRect();
    grabbed = start.y - box.top;
    ghost = pictureOf(cell);
    ghost.classList.remove("held", "chosen", "here", "pointed");
    ghost.classList.add("dragged");
    if (all.length > 1) ghost.append(el("span", "layer-many", String(all.length)));
    Object.assign(ghost.style, { position: "fixed", left: `${box.left}px`, top: "0", width: `${box.width}px`, zIndex: "60", pointerEvents: "none", transform: `translateY(${box.top}px)` });
    (cell.closest(".layers-tree") ?? document.body).append(ghost);
    lay(under);
  };
  /** The lists made since this one: some only to be read (`peeked` in ui/focus.ts), one of them on the page in its place. */
  const drawn: Under[] = [];
  const follow = () => {
    if (under.box.isConnected) return true;
    const next = drawn.reverse().find(({ box }) => box.isConnected);
    drawn.length = 0;
    if (next === undefined) return false;
    settle();
    lay(next);
    return true;
  };
  const place = () => {
    if (dragged && !follow()) return;
    if (!dragged) {
      if (Math.hypot(at.x - start.x, at.y - start.y) < 4) return;
      lift();
    }
    high = under.cells[0]?.offsetHeight || high;
    const seen = (under.box.closest(".layers-tree .sheet-scroll") ?? under.box).getBoundingClientRect();
    leaving = under.out !== undefined && at.y < seen.top;
    under.out?.over.classList.toggle("into", leaving);
    const by = leaving ? 0 : at.y < seen.top + 24 ? -5 : at.y > seen.bottom - 24 ? 5 : 0;
    if (by !== 0) under.scroll(by);
    // Which row of those shown the finger is on, the gap one of them, and how far down it.
    const y = at.y - under.track.getBoundingClientRect().top;
    let on = Math.max(0, Math.min(others.length, Math.floor(y / high)));
    if (worded() > 0 && on >= worded()) on = Math.max(worded(), Math.min(others.length, Math.floor((y - UNDER) / high)));
    const part = (y - topOf(on)) / high;
    into = undefined;
    if (!leaving && on !== to) {
      const row = on < to ? on : on - 1;
      const opens = (others[row]?.slots === true && others[row]?.open !== true && all.length === 1 && held.spot!.free) || ((others[row]?.open !== true || others[row]?.within?.slot !== undefined) && landing(others, all, 0, row) !== undefined);
      // Between slots there is nowhere to go: all of a row is the slot.
      const between = landing(others, all, on) !== undefined;
      if (opens && (!between || (part > 0.25 && part < 0.75))) into = row;
      else if (between && others[row]?.whole !== true && (on < to ? part < (opens ? 0.25 : 0.5) : part > (opens ? 0.75 : 0.5))) to = on;
    }
    // Never over the layout's own row.
    if (others[0]?.whole === true) to = Math.max(1, to);
    drop = leaving ? { to: under.out!.to, above: under.out!.above, depth: 0 } : landing(others, all, to, into, held.depth + Math.round((at.x - start.x) / STEP));
    const within = into ?? (drop === undefined ? -1 : others.findIndex((row) => row.within?.list === drop!.to.list && row.within.entity === drop!.to.entity));
    left.forEach((cell, k) => {
      cell.classList.toggle("into", !leaving && k === within);
      const full = under.cells.indexOf(cell);
      const by_ = topOf(k < to ? k : k + 1) - topOf(full);
      cell.style.transform = by_ === 0 ? "" : `translateY(${by_}px)`;
    });
    slot.hidden = leaving || into !== undefined || drop === undefined;
    slot.style.transform = `translateY(${topOf(to)}px)`;
    slot.style.height = `${high}px`;
    slot.style.paddingLeft = `${(drop?.depth ?? 0) * STEP}px`;
    // Over what it would go in or out by, only its picture, beside the finger: that is to be seen.
    const small = leaving || into !== undefined;
    ghost!.classList.toggle("over", small);
    ghost!.style.transform = small ? `translate(${at.x - ghost!.offsetLeft - 78}px, ${at.y - 22}px)` : `translateY(${at.y - grabbed}px)`;
    // Held still over a group, or over the way out, it opens.
    const what = into !== undefined ? others[into]!.id : leaving && under.leave !== undefined ? "out" : undefined;
    if (what === undefined) over = undefined;
    else if (over?.what !== what) over = { what, since: performance.now() };
    else if (performance.now() - over.since > OPENS) {
      over = undefined;
      navigator.vibrate?.(10);
      const [row, up] = [into === undefined ? undefined : others[into]!, under.leave];
      settle();
      if (row !== undefined) under.enter(row);
      else up!();
      if (under.box.isConnected) lay(under);
    }
  };
  /** The list as it was before it was dragged over. */
  const settle = () => {
    under.box.classList.remove("carrying");
    slot.remove();
    for (const cell of under.cells) {
      cell.classList.remove("carried", "into");
      cell.style.transform = "";
    }
    under.out?.over.classList.remove("into");
    under.out?.over.removeAttribute("data-out");
  };
  const onward = () => {
    frame = requestAnimationFrame(onward);
    if (dragged) place();
  };
  frame = requestAnimationFrame(onward);
  const moved = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    at = { x: e.clientX, y: e.clientY };
    place();
  };
  const end = (kept: boolean) => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", moved);
    window.removeEventListener("pointerup", done);
    window.removeEventListener("pointercancel", done);
    window.removeEventListener("keydown", key, { capture: true });
    over = undefined;
    if (dragged && kept) place();
    carry = undefined;
    const spot = ghost?.getBoundingClientRect();
    ghost?.remove();
    if (!dragged) return;
    settle();
    /** Back where it was: from under the finger. */
    const back = () => {
      if (spot === undefined || calm() || all.length > 1) return;
      const cell = under.cells.find((_, k) => under.rows[k]!.id === held.id);
      if (cell?.isConnected === true) cell.animate([{ transform: `translateY(${spot.top - cell.getBoundingClientRect().top}px)` }, {}], { duration: PACE.steady, easing: EASE });
    };
    if (!kept || drop === undefined || !under.box.isConnected) {
      under.rest?.();
      return back();
    }
    const [{ to: where, above }, one] = [drop, all[0]!];
    // Where it was already.
    if (all.length === 1 && where.list === one.spot!.list && above === one.spot!.index) return back();
    letGo = spot === undefined ? undefined : new Map(all.map(({ id }, k) => [id, { left: under.box.getBoundingClientRect().left, top: spot.top + k * high }]));
    try {
      if (all.length > 1 && one.moveWith !== undefined) one.moveWith(all, where, above);
      else held.move!(where, above);
    } finally {
      letGo = undefined;
    }
  };
  const done = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    if (e.type === "pointerup") at = { x: e.clientX, y: e.clientY };
    if (dragged) noClick();
    end(e.type === "pointerup");
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    end(false);
  };
  // Heard by the page: the row it began on may be gone before it is let go of.
  try {
    keeper.setPointerCapture(event.pointerId);
  } catch {
    // Let go already.
  }
  window.addEventListener("pointermove", moved);
  window.addEventListener("pointerup", done);
  window.addEventListener("pointercancel", done);
  window.addEventListener("keydown", key, { capture: true });
  carry = { join: (next) => void drawn.push(next) };
}

/** A row's grip: dragged, or moved by the arrow keys. */
function gripped(grip: HTMLElement, under: Under, from: number, keeper: () => Element): void {
  const { rows } = under;
  const row = rows[from]!;
  grip.addEventListener("keydown", (event) => {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    const { spot } = row;
    if (spot!.index + by < 0 || !rows.some((other) => other.spot?.list === spot!.list && other.spot.index === spot!.index + by)) return;
    row.move!(spot!, spot!.index + by);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`.layer-rows [data-layer="${CSS.escape(row.id)}"] .layer-grip`)?.focus());
  });
  grip.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    pickUp(under, from, event, keeper());
  });
}
