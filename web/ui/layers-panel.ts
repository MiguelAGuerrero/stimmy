// The layers as a photo editor lists them (docs/mockups/layers-panel.html,
// docs/layers-plan.md): front first, each a row with its eye, its picture, its
// name and how it is laid on, and a grip; those clipped marked, a group opened
// where it is, a mask's picture beside what it cuts. Only DOM: what the rows
// are and what is done to them is the focus bar's (web/ui/focus.ts).
//
// Dragged by its grip, a row goes among those beside it, or into a group that
// is open or that it is held over, or out of one.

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
  readonly on: boolean;
  readonly hidden: boolean;
  readonly clip: "inside" | "outside" | undefined;
  readonly mask?: { readonly face: Node; readonly go: () => void };
  readonly folder?: { readonly open: boolean; readonly toggle: () => void; /** What is put in it goes here, if anything can be. */ readonly holds?: LayerList | undefined };
  readonly go: () => void;
  /** Its values, once it is chosen. */
  readonly values?: () => void;
  readonly eye?: () => void;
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

export function layerList(rows: readonly LayerRow[]): HTMLElement {
  const box = el("div", "layer-rows");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Layers");
  const cells = rows.map((row) => {
    const eye = row.eye === undefined ? el("span", "layer-eye") : button("layer-eye", `${row.hidden ? "Show" : "Hide"} ${row.label}`, icon(row.hidden ? "eyeOff" : "eye"), row.eye);
    const fold = row.folder === undefined ? [] : [button(`layer-fold${row.folder.open ? " open" : ""}`, `${row.folder.open ? "Close" : "Open"} ${row.label}`, icon("chev"), row.folder.toggle)];
    if (row.folder !== undefined) fold[0]!.setAttribute("aria-expanded", String(row.folder.open));
    const name = button("layer-name", row.label, el("span", "layer-face", row.face), row.go);
    name.append(el("span", "layer-words", el("b", "", row.label), ...(row.detail === "" ? [] : [el("small", "", row.detail)])));
    name.setAttribute("aria-pressed", String(row.on));
    const cell = el("div", `layer-row${row.on ? " on" : ""}${row.hidden ? " off" : ""}`, eye);
    cell.dataset.layer = row.id;
    if (row.depth > 0) cell.append(Object.assign(el("span", "layer-pad"), { style: `width:${row.depth * 14}px` }));
    if (row.clip !== undefined) {
      const mark = el("span", `layer-clip ${row.clip}`, icon("clip"));
      mark.role = "img";
      mark.ariaLabel = row.clip === "inside" ? "Clipped" : "Clipped outside";
      cell.append(mark);
    }
    cell.append(...fold);
    if (row.mask !== undefined) cell.append(button("layer-mask", `${row.label}'s mask`, el("span", "layer-face", row.mask.face), row.mask.go));
    cell.append(name);
    if (row.on && row.values !== undefined) cell.append(button("layer-values", `${row.label}'s values`, icon("inspect"), row.values));
    if (row.spot !== undefined && row.move !== undefined) cell.append(button("layer-grip", `Move ${row.label}`, icon("grip")));
    return cell;
  });
  rows.forEach((row, k) => {
    const grip = cells[k]!.querySelector<HTMLElement>(".layer-grip");
    if (grip !== null) movedBy(grip, rows, cells, k, box);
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
    const holds = others[into]?.folder?.holds;
    return fits(holds) ? { to: holds, above: 0 } : undefined;
  }
  const [above, below] = [others[to - 1], others[to]];
  if (above?.folder?.open === true && fits(above.folder.holds)) return { to: above.folder.holds, above: 0 };
  // Under the last of a group, it stays in the group if it was in it, or goes on in it if it was deeper.
  if (above?.spot !== undefined && fits(above.spot) && !(below?.spot !== undefined && below.depth < above.depth && moved.depth <= below.depth && fits(below.spot))) return { to: above.spot, above: beforeIt(above.spot) + 1 };
  if (below?.spot !== undefined && fits(below.spot)) return { to: below.spot, above: beforeIt(below.spot) };
  // At the very end, out of what the last is in.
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

function movedBy(grip: HTMLElement, rows: readonly LayerRow[], cells: readonly HTMLElement[], from: number, box: HTMLElement): void {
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
    let [to, into, dragged]: [number, number | undefined, boolean] = [from, undefined, false];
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
      into = Math.abs(at - 0.5 - over) > 0.25 && list[over]?.folder?.open === false && dropAt(rows, from, to, over) !== undefined ? over : undefined;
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
      if (dragged && by !== 0) {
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
      if (!dragged || e.type === "pointercancel") return;
      const drop = dropAt(rows, from, to, into);
      if (drop === undefined || (drop.to.list === row.spot!.list && drop.above === row.spot!.index)) return;
      row.move!(drop.to, drop.above);
    };
    grip.addEventListener("pointermove", moved);
    grip.addEventListener("pointerup", done);
    grip.addEventListener("pointercancel", done);
  });
}
