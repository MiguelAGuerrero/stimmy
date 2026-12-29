// The values that have no edge of their own to take hold of, on the canvas
// (the owner: "ensure for parity that the canvas affords those same controls"):
// a shape's box is dragged by its corners and sides for its size, and what is
// left of the pictures in the drawer (ui/value-pictures.ts), its points, its
// fill, its shadow, is a button each in a row past the box, as ↻ and its colour
// are. A button is dragged as its picture is, up or right for more, and gives
// the same (`pulled`). This is which there are and what is drawn on them; the
// page draws them and listens (web/main.ts, `drawBox`, `dragBox`).

import type { PropertyKind } from "../../src/scene/index.ts";
import { pictureName, pulled, type PictureName } from "./value-pictures.ts";

/** What each picture is on its button, round its middle, some 14 px across: a line, and what of it is filled. */
const GLYPHS: Partial<Readonly<Record<PictureName, { readonly line: string; readonly filled?: string }>>> = {
  points: { line: "M0 -6.5L6.200 -2L3.800 5.300H-3.800L-6.200 -2Z", filled: "M0 -8.300a1.800 1.800 0 1 0 .010 0ZM6.200 -3.800a1.800 1.800 0 1 0 .010 0ZM-6.200 -3.800a1.800 1.800 0 1 0 .010 0Z" },
  fill: { line: "M0 -6.500A6.500 6.500 0 1 1 -.010 -6.500Z", filled: "M-6.500 0H6.500A6.500 6.500 0 0 1 -6.500 0Z" },
  stroke: { line: "M0 -7A7 7 0 1 1 -.010 -7ZM0 -3.500A3.500 3.500 0 1 0 .010 -3.500Z" },
  shadow: { line: "M-1.500 -6.500A5 5 0 1 1 -1.510 -6.500Z", filled: "M4.300 -2.500A5 5 0 0 1 -2.500 4.300A5 5 0 1 0 4.300 -2.500Z" },
  opacity: { line: "M0 -6.500A6.500 6.500 0 1 1 -.010 -6.500Z", filled: "M0 -6.500A6.500 6.500 0 0 1 0 6.500Z" },
};
/** Those of one picture told apart by their names. */
const NAMED: Readonly<Record<string, { readonly line: string; readonly filled?: string }>> = {
  pinch: { line: "M0 -7Q1.200 -1.200 7 0Q1.200 1.200 0 7Q-1.200 1.200 -7 0Q-1.200 -1.200 0 -7Z" },
  round: { line: "M-6 6V1A7 7 0 0 1 1 -6H6" },
  rounding: { line: "M-6 6V1A7 7 0 0 1 1 -6H6" },
  strength: { line: "M0 -7.500V-5.500M0 5.500V7.500M-7.500 0H-5.500M5.500 0H7.500M-5.300 -5.300L-3.900 -3.900M3.900 3.900L5.300 5.300M-5.300 5.300L-3.900 3.900M3.900 -3.900L5.300 -5.300", filled: "M0 -3.200A3.200 3.200 0 1 1 -.010 -3.200Z" },
  star: { line: "M0 -7L1.900 -2.200L7 -2L3 1.200L4.300 6L0 3.200L-4.300 6L-3 1.200L-7 -2L-1.900 -2.200Z" },
};
const OTHER = { line: "M0 -7V7M-3 -4L0 -7L3 -4M-3 4L0 7L3 4" };

export interface CanvasValue {
  readonly key: string;
  readonly label: string;
  readonly glyph: { readonly line: string; readonly filled?: string };
}

const OF = { shape: new Set<PictureName>(["points", "shape"]), look: new Set<PictureName>(["fill", "shadow", "opacity"]) } as const;
/** Whether `view` has `picture`: a stroke is where its section is, a shape's with its shape, a layout's line with how it looks. */
const inView = (view: "shape" | "look", picture: PictureName, section: PropertyKind["section"]): boolean => (picture === "stroke" ? (section === "shape") === (view === "shape") : OF[view].has(picture));

/**
 * The buttons of a view of something with `properties`; `taken` is what its own handles set already. One button is for
 * how much of a shadow there is, and where it falls is dragged on the shadow itself.
 */
export function canvasValues(view: "shape" | "look", properties: Readonly<Record<string, Partial<PropertyKind>>>, taken: ReadonlySet<string>): CanvasValue[] {
  return Object.entries(properties).flatMap(([key, spec]) => {
    const picture = pictureName(key, "");
    const { advanced, inner, label = key } = spec;
    // `alpha` is how much a shape shows by itself: it looks as its opacity does, and is in the drawer.
    if (picture === undefined || !inView(view, picture, spec.section) || taken.has(key) || advanced === true || inner === true || key === "alpha") return [];
    if (picture === "shadow" && key !== "shadowAmount") return [];
    return [{ key, label, glyph: Object.hasOwn(NAMED, key) ? NAMED[key]! : GLYPHS[picture] ?? OTHER }];
  });
}

/** What a button dragged `dx` and `dy` px makes of `from`: as its picture does. */
export function dragged(from: number, dx: number, dy: number, spec: Pick<Partial<PropertyKind>, "range" | "whole">): number {
  const { min, max } = spec.range ?? { min: 0, max: Math.max(1, from * 2) };
  const to = pulled(from, dx - dy, { min, max: Math.max(max, from) });
  return spec.whole === true ? Math.round(to) : to;
}
