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
import type { Place } from "./layer-edits.ts";

/** Layers beside each other: what `list` says is the same for all of them. */
export interface LayerList {
  readonly list: string;
  readonly place: Place | undefined;
}

export interface LayerRow {
  readonly id: string;
  readonly label: string;
  /** How it is laid on, where that was chosen. */
  readonly detail: string;
  readonly depth: number;
  readonly face: Node;
  readonly hidden: boolean;
  /** How it is tied to the row it goes with: clipped to the one beneath, or the mask of the one above. */
  readonly tie?: "inside" | "outside" | "mask" | undefined;
  /** It holds others, a level down. */
  readonly holds?: boolean;
  /** Where what is dropped on it goes, if anything can. */
  readonly within?: LayerList | undefined;
  readonly go: () => void;
  readonly eye?: () => void;
  readonly remove?: () => void;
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

export function layerList(rows: readonly LayerRow[], out?: LayerOut): HTMLElement {
  const box = el("div", "layer-rows");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Layers");
  const cells = rows.map((row) => {
    const eye = row.eye === undefined ? el("span", "layer-eye") : button("layer-eye", `${row.hidden ? "Show" : "Hide"} ${row.label}`, icon(row.hidden ? "eyeOff" : "eye"), row.eye);
    const name = button("layer-name", row.label, el("span", "layer-face", row.face), row.go);
    name.append(el("span", "layer-words", el("b", "", row.label), ...(row.detail === "" ? [] : [el("small", "", row.detail)])));
    if (row.holds === true) name.append(icon("chev"));
    const cell = el("div", `layer-row${row.hidden ? " off" : ""}`, eye);
    cell.dataset.layer = row.id;
    if (row.depth > 0) cell.append(Object.assign(el("span", "layer-pad"), { style: `width:${row.depth * 14}px` }));
    if (row.tie !== undefined) {
      const mark = el("span", `layer-clip ${row.tie}`, icon(row.tie === "mask" ? "mask" : "clip"));
      mark.role = "img";
      mark.ariaLabel = { inside: "Clipped", outside: "Clipped outside", mask: "Mask" }[row.tie];
      cell.append(mark);
    }
    cell.append(name);
    if (row.remove !== undefined) cell.append(button("layer-bin", `Remove ${row.label}`, icon("trash"), row.remove));
    if (row.spot !== undefined && row.move !== undefined) cell.append(button("layer-grip", `Move ${row.label}`, icon("grip")));
    return cell;
  });
  rows.forEach((row, k) => {
    const grip = cells[k]!.querySelector<HTMLElement>(".layer-grip");
    if (grip !== null) movedBy(grip, rows, cells, k, box, row.spot!.free ? out : undefined);
  });
  box.append(...cells);
  return box;
}

/** Where row `from` would go, let go of between the `to`th of the others and the one before it. */
export function dropAt(rows: readonly LayerRow[], from: number, to: number, into?: number): { readonly to: LayerList; readonly above: number } | undefined {
  const moved = rows[from]!;
  const others = without(rows, from);
  const fits = (list: LayerList | undefined): list is LayerList => list !== undefined && (list.list === moved.spot!.list || (moved.spot!.free && !list.list.startsWith("in:")));
  /** How many of a list are in front of the row at `index` in it, the one moved not counted. */
  const beforeIt = (spot: LayerList & { readonly index: number }) => spot.index - (spot.list === moved.spot!.list && spot.index > moved.spot!.index ? 1 : 0);
  if (into !== undefined) {
    const within = others[into]?.within;
    return fits(within) ? { to: within, above: 0 } : undefined;
  }
  const [above, below] = [others[to - 1], others[to]];
  if (above?.spot !== undefined && fits(above.spot)) return { to: above.spot, above: beforeIt(above.spot) + 1 };
  if (below?.spot !== undefined && fits(below.spot)) return { to: below.spot, above: beforeIt(below.spot) };
  // Under a mask, or what is nested in another: after what that goes with.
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
