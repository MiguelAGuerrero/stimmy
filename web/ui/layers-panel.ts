// What a level holds, as layers (docs/mockups/one-list.html,
// docs/layers-plan.md): front first, each a row with its eye, its picture, its
// name and how it is laid on, and a grip; those clipped marked, a mask a row
// under what it cuts. A row is gone into by a touch. Only DOM: what the rows
// are and what is done to them is the focus bar's (web/ui/focus.ts).
//
// Dragged by its grip, a row goes among those beside it, into a group it is
// held over, or, held over the trail above the list, out of the one it is in.

import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import type { LayerAt, Place } from "./layer-edits.ts";

/** Layers beside each other: what `list` says is the same for all of them. */
export interface LayerList {
  readonly list: string;
  readonly place: Place | undefined;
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
  /** In a tree: one of several chosen together. */
  readonly chosen?: boolean;
  /** Pressed with Ctrl or ⌘ (`one`: it goes in or out of those chosen) or with Shift (`to`: all from the one chosen to it). */
  readonly pick?: (how: "one" | "to") => void;
  /** Which layer of its entity it is, where it is one. */
  readonly at?: LayerAt;
  /** It holds others, a level down. */
  readonly holds?: boolean;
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
  /** What goes aside between levels. */
  readonly slide: HTMLElement;
  /** A level is gone to, `way` 1 into a row or -1 back out, let go of `from` px aside: what is drawn next arrives beside it, from the other side. */
  readonly leaving: (way: 1 | -1, from: number) => void;
}

/** How long a level takes to go aside and the next to come in, in ms: one move, the two side by side. */
export const HANDOVER = { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" } as const;

/**
 * What `slide` shows, kept as a picture of itself where the finger left it (`from` px aside) and sent the rest of the
 * way off, while `slide` is drawn again as the next level and comes in beside it (`arrive`).
 */
export function carriedOff(slide: HTMLElement, from: number, way: 1 | -1): void {
  const ghost = slide.cloneNode(true) as HTMLElement;
  // A canvas is copied empty: its picture is drawn over.
  const [drawn, blank] = [slide.querySelectorAll("canvas"), ghost.querySelectorAll("canvas")];
  drawn.forEach((canvas, k) => {
    try {
      blank[k]?.getContext("2d")?.drawImage(canvas, 0, 0);
    } catch {
      // Left empty.
    }
  });
  ghost.removeAttribute("id");
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, { position: "absolute", left: `${slide.offsetLeft}px`, top: `${slide.offsetTop}px`, width: `${slide.offsetWidth}px`, height: `${slide.offsetHeight}px`, margin: "0", pointerEvents: "none", transition: "none", opacity: "", transform: "" });
  slide.after(ghost);
  const gone = ghost.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${-way * slide.offsetWidth}px)` }], { ...HANDOVER, fill: "forwards" });
  const off = () => ghost.remove();
  gone.addEventListener("finish", off);
  gone.addEventListener("cancel", off);
}

/** The level just drawn in `slide` comes in from the side the last did not leave by, beside it. */
export function arrive(slide: HTMLElement, from: number, way: 1 | -1): void {
  slide.animate([{ transform: `translateX(${from + way * slide.offsetWidth}px)` }, { transform: "none" }], HANDOVER);
}

/** How far aside, in px, goes to another level once let go of. */
const GO = 24;
/** `LayerScrub.at` for no row in the band. */
export const NONE = "";

/** How high the words over a row are, in px (`.layer-under`). */
const UNDER = 24;

/** How much of the row before the one pointed at shows over the band, in px. */
const PEEK = 24;

function scrubbed(box: HTMLElement, track: HTMLElement, rows: readonly LayerRow[], cells: readonly HTMLElement[], scrub: LayerScrub): void {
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
  let none = scrub.at === NONE;
  let pointed = -2;
  let busy = false;
  // The band is at the list's top: what is pointed at first, what follows it under it.
  // Past the first, it is half a row lower and the one before shows over it: a row gone by is never out of sight with no sign of it.
  const band = () => (none ? 2 : 2 + Math.min(Math.max(pos, 0), 1) * PEEK);
  const frame = box.querySelector<HTMLElement>(".layer-band");
  const place = (smooth: boolean) => {
    track.style.transition = smooth ? "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    track.style.transform = `translateY(${band() - down(pos)}px)`;
    if (frame !== null) {
      frame.style.transition = smooth ? "top 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
      frame.style.top = `${band()}px`;
      frame.style.opacity = none ? "0" : "";
    }
    box.classList.toggle("none", none);
    const now = none ? -1 : Math.max(0, Math.min(last, Math.round(pos)));
    if (now === pointed) return;
    pointed = now;
    cells.forEach((cell, k) => cell.classList.toggle("pointed", k === now));
    scrub.point(rows[now]);
  };
  let shift = 0;
  const aside = (x: number, smooth: boolean) => {
    shift = x;
    scrub.slide.style.transition = smooth ? "transform 0.18s ease-out" : "none";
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
  const into = (k: number) => {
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
  box.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (busy || (event.target instanceof Element && event.target.closest(".layer-grip") !== null) || (event.pointerType === "mouse" && event.button !== 0)) return;
    const [x0, y0, p0] = [event.clientX, event.clientY, pos];
    let lock: "along" | "across" | undefined;
    let across = 0;
    let speed = 0;
    let seen = { t: performance.now(), p: pos };
    const back = scrub.back();
    const can = (way: number) => (way > 0 ? rows[pointed] !== undefined && rows[pointed]!.whole !== true : back !== undefined);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const [dx, dy] = [e.clientX - x0, e.clientY - y0];
      if (lock === undefined && Math.hypot(dx, dy) > 8) {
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
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (lock === "along") {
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
}

export function layerList(rows: readonly LayerRow[], out?: LayerOut, scrub?: LayerScrub): HTMLElement {
  const box = el("div", "layer-rows");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Layers");
  const cells = rows.map((row) => {
    const eye = row.eye === undefined ? el("span", "layer-eye") : button("layer-eye", `${row.hidden ? "Show" : "Hide"} ${row.label}`, icon(row.hidden ? "eyeOff" : "eye"), row.eye);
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
    if (row.library !== undefined) cell.append(button("layer-library", row.library.title, el("span", "", el("b", "", row.library.label), icon(row.library.label === "Update" ? "reset" : row.library.label === "Edit" ? "edit" : "keep")), row.library.run));
    if (row.component !== undefined) cell.append(button("layer-group", `Make ${row.label} a component`, icon("component"), row.component));
    if (row.group !== undefined) cell.append(button("layer-group", `Group ${row.label}`, icon("groupAdd"), row.group));
    if (row.remove !== undefined) cell.append(button("layer-bin", `Remove ${row.label}`, icon("trash"), row.remove));
    if (row.spot !== undefined && row.move !== undefined) cell.append(button("layer-grip", `Move ${row.label}`, icon("grip")));
    return cell;
  });
  rows.forEach((row, k) => {
    const grip = cells[k]!.querySelector<HTMLElement>(".layer-grip");
    if (grip !== null) movedBy(grip, rows, cells, k, box, row.spot!.free ? out : undefined);
  });
  if (scrub === undefined) {
    box.append(...cells);
    return box;
  }
  const track = el("div", "layer-track", ...cells.flatMap((cell, k) => (rows[k]!.under === undefined ? [cell] : [el("div", "layer-under", rows[k]!.under), cell])));
  box.classList.add("scrub");
  box.append(track, el("div", "layer-band"));
  if (rows.length === 0) scrub.point(undefined);
  else scrubbed(box, track, rows, cells, scrub);
  return box;
}

/** Where row `from` would go, let go of between the `to`th of the others and the one before it. */
export function dropAt(rows: readonly LayerRow[], from: number, to: number, into?: number): { readonly to: LayerList; readonly above: number } | undefined {
  const moved = rows[from]!;
  const others = without(rows, from);
  const fits = (list: LayerList | undefined): list is LayerList => list !== undefined && list.entity === moved.spot!.entity && (list.list === moved.spot!.list || (moved.spot!.free && !list.list.startsWith("in:")));
  /** How many of a list are in front of the row at `index` in it, the one moved not counted. */
  const beforeIt = (spot: LayerList & { readonly index: number }) => spot.index - (spot.list === moved.spot!.list && spot.index > moved.spot!.index ? 1 : 0);
  if (into !== undefined) {
    const within = others[into]?.within;
    return fits(within) ? { to: within, above: 0 } : undefined;
  }
  const [above, below] = [others[to - 1], others[to]];
  if (above?.spot !== undefined && fits(above.spot)) return { to: above.spot, above: beforeIt(above.spot) + 1 };
  if (below?.spot !== undefined && fits(below.spot)) return { to: below.spot, above: beforeIt(below.spot) };
  // Under a mask: after what it goes with.
  for (let k = to - 1; k >= 0; k--) {
    const spot = others[k]!.spot;
    if (spot !== undefined && fits(spot)) return { to: spot, above: beforeIt(spot) + 1 };
  }
  return undefined;
}
/** The rows without one and what is shown in it. */
const sizeOf = (rows: readonly LayerRow[], from: number): number => {
  let size = 1;
  while (rows[from + size] !== undefined && rows[from + size]!.depth > rows[from]!.depth) size++;
  return size;
};
const without = <T extends LayerRow>(rows: readonly T[], from: number): T[] => [...rows.slice(0, from), ...rows.slice(from + sizeOf(rows, from))];

function movedBy(grip: HTMLElement, rows: readonly LayerRow[], cells: readonly HTMLElement[], from: number, box: HTMLElement, out: LayerOut | undefined): void {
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
    event.preventDefault();
    grip.setPointerCapture?.(event.pointerId);
    const size = sizeOf(rows, from);
    const mine = cells.slice(from, from + size);
    const others = [...cells.slice(0, from), ...cells.slice(from + size)];
    const list = without(rows, from);
    const high = cells[from]!.offsetHeight;
    const scroller = box.closest<HTMLElement>(".sheet-scroll") ?? box;
    const start = scroller.scrollTop;
    let [to, into, dragged, leaving]: [number, number | undefined, boolean, boolean] = [from, undefined, false, false];
    let y = event.clientY;
    let scrolling = 0;
    const place = () => {
      const by = y - event.clientY + scroller.scrollTop - start;
      if (!dragged && Math.abs(by) < 4) return;
      dragged = true;
      const at = from + by / high;
      to = Math.min(others.length, Math.max(0, Math.round(at)));
      // Held over a closed group, not between two rows: into it.
      const over = Math.round(at - 0.5);
      into = Math.abs(at - 0.5 - over) > 0.25 && list[over]?.within !== undefined && dropAt(rows, from, to, over) !== undefined ? over : undefined;
      leaving = out !== undefined && y < scroller.getBoundingClientRect().top;
      out?.over.classList.toggle("into", leaving);
      if (leaving) [to, into] = [from, undefined];
      for (const cell of mine) {
        cell.classList.add("dragged");
        cell.style.transform = `translateY(${by}px)`;
      }
      others.forEach((cell, k) => {
        cell.classList.toggle("into", k === into);
        const [was, is] = [k < from, k < to];
        cell.style.transform = was === is ? "" : `translateY(${(was ? 1 : -1) * high * size}px)`;
      });
    };
    // Held at an end of the list, it scrolls on.
    const onward = () => {
      const seen = scroller.getBoundingClientRect();
      const by = y < seen.top + 20 ? -4 : y > seen.bottom - 20 ? 4 : 0;
      if (dragged && !leaving && by !== 0) {
        scroller.scrollTop += by;
        place();
      }
      scrolling = requestAnimationFrame(onward);
    };
    scrolling = requestAnimationFrame(onward);
    const moved = (e: PointerEvent) => {
      y = e.clientY;
      place();
    };
    const done = (e: PointerEvent) => {
      cancelAnimationFrame(scrolling);
      grip.removeEventListener("pointermove", moved);
      grip.removeEventListener("pointerup", done);
      grip.removeEventListener("pointercancel", done);
      for (const cell of cells) {
        cell.classList.remove("dragged", "into");
        cell.style.transform = "";
      }
      out?.over.classList.remove("into");
      if (!dragged || e.type === "pointercancel") return;
      if (leaving) return void row.move!(out!.to, out!.above);
      const drop = dropAt(rows, from, to, into);
      if (drop === undefined || (drop.to.list === row.spot!.list && drop.above === row.spot!.index)) return;
      row.move!(drop.to, drop.above);
    };
    grip.addEventListener("pointermove", moved);
    grip.addEventListener("pointerup", done);
    grip.addEventListener("pointercancel", done);
  });
}
