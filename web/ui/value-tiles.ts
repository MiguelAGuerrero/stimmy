// A view's values, one at a time (docs/mockups/fixed-drawer.html): each a tile,
// its name, its value, how far along its track it is and what moves it; the one
// touched has the drawer to itself, its slider large, its links under it, and
// its last seconds drawn while something moves it.
//
// The rows are as they are anywhere (web/ui/link-rows.ts, web/ui/number.ts):
// this only finds them in a view, stands a tile in for each, and gives the one
// opened back.

import { el } from "./dom.ts";
import { icon, valueIcon } from "./icons.ts";

/** A number's row in a view. */
export interface ValueRow {
  /** What names it: its property, or its field's key where it is no property of its own. */
  readonly key: string;
  readonly label: string;
  readonly element: HTMLElement;
}

/** The rows in `view`, in order: one for each number, with its links where it has any. */
export function valuesIn(view: HTMLElement): ValueRow[] {
  const rows = [...view.querySelectorAll<HTMLElement>(".linked-row, .num")].filter((row) => row.parentElement!.closest(".linked-row") === null);
  return rows.map((element) => {
    const field = element.querySelector<HTMLElement>(".num-field, .num-choices button");
    const label = element.querySelector(".knob-name")?.textContent ?? field?.getAttribute("aria-label") ?? "";
    return { key: element.dataset.property ?? field?.dataset.key ?? label, label, element };
  });
}

/** What moves a value: its name and its colour. */
export interface Mover {
  readonly label: string;
  readonly colour: string;
}

export interface TileOptions {
  readonly movers: readonly Mover[];
  /** The colour of the driver in hand, when it could move this. */
  readonly armed: string | undefined;
  readonly open: () => void;
}

/** A tile for `row`, and what shows where it is now. */
export function valueTile(row: ValueRow, { movers, armed, open }: TileOptions): { readonly element: HTMLButtonElement; readonly now: () => void } {
  const field = row.element.querySelector<HTMLInputElement>(".num-field");
  const chosen = row.element.querySelector<HTMLElement>('.num-choices [aria-pressed="true"]');
  const value = field?.value ?? chosen?.ariaLabel ?? "";
  const level = el("i", "value-level");
  const name = el("small", "", row.label);
  const [mover] = movers;
  if (mover !== undefined) name.append(el("span", "", ` ${mover.label}${movers.length > 1 ? ` +${movers.length - 1}` : ""}`));
  const element = el("button", `value-tile${armed === undefined ? "" : " can"}`, name, el("b", "", value), level);
  // Its picture, shown in place of its name where the drawer is collapsed to a toolbar.
  const face = valueIcon(row.label);
  if (face !== undefined) {
    element.prepend(icon(face, "value-face"));
    element.classList.add("pictured");
  }
  element.classList.toggle("moved", mover !== undefined);
  element.type = "button";
  element.dataset.value = row.key;
  const colour = armed ?? mover?.colour;
  if (colour !== undefined) element.style.setProperty("--c", colour);
  element.setAttribute("aria-label", [armed === undefined ? row.label : `Link here: ${row.label}`, value, ...movers.map((it) => it.label)].join(", "));
  element.addEventListener("click", open);
  const at = (mark: string) => row.element.querySelector<HTMLElement>(`.num-rail > ${mark}`);
  level.style.width = at(".num-thumb")?.style.left ?? "0";
  return { element, now: () => (level.style.width = at(".num-now")?.style.left ?? level.style.width) };
}

/** The last seconds of what a row shows now, drawn as it goes. */
export function valueTrace(row: ValueRow, colour: string): { readonly element: SVGSVGElement; readonly now: () => void } {
  const LONG = 240;
  const NS = "http://www.w3.org/2000/svg";
  const element = document.createElementNS(NS, "svg");
  element.setAttribute("class", "value-trace");
  element.setAttribute("viewBox", `0 0 ${LONG} 100`);
  element.setAttribute("preserveAspectRatio", "none");
  element.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("stroke", colour);
  element.append(path);
  const seen: number[] = [];
  return {
    element,
    now: () => {
      const at = Number.parseFloat(row.element.querySelector<HTMLElement>(".num-rail > .num-now")?.style.left ?? "");
      if (!Number.isFinite(at)) return;
      seen.push(at);
      if (seen.length > LONG) seen.shift();
      path.setAttribute("d", seen.map((y, k) => `${k === 0 ? "M" : "L"}${LONG - seen.length + k} ${(98 - 0.96 * y).toFixed(1)}`).join(""));
    },
  };
}
