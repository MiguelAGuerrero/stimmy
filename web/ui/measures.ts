// A shape's width and height, in pixels (docs/implementation-steps.md, step
// 311). The engine keeps a size and, over it, how much wider and taller the
// shape is alone (`stretch` and `tall`, src/library/components.ts), so that one
// link grows it evenly. A person sees what those come to: its box's width and
// height, as on the scene.
//
//   locked     both are set by the size: one changed, the other follows, and a
//              link on either moves both
//   unlocked   each is set, and linked, alone
//
// This is the arithmetic, apart from the page: which property each is written
// to, and how many pixels one more of it is.

import { componentKind, type ComponentKind, type ComponentUse, type Registry, type Scope } from "../../src/scene/index.ts";
import { sidesOf } from "./shape-box.ts";

/** A property shown in pixels: `per` of them for each one of it, over `base`. */
export interface Measure {
  readonly per: number;
  readonly base: number;
}

export type Side = "width" | "height";
/** The property that is each side's alone. */
export const SIDE_OF: Readonly<Record<string, Side>> = { stretch: "width", tall: "height" };
export const SIDES: Readonly<Record<Side, string>> = { width: "stretch", height: "tall" };

/** The property that is a kind's size, both sides at once; undefined for a kind whose sides are not its own (a line). */
export const sizeKey = (kind: ComponentKind): string | undefined => (kind.box === undefined || kind.properties.tall === undefined || kind.properties.stretch === undefined ? undefined : kind.sized ?? kind.reach);

/** How long `side` of the box is, in pixels, from the shape's values. */
export function sideOf(kind: ComponentKind, values: Scope, side: Side): number {
  const { left, right, top, bottom } = sidesOf(kind, values)!;
  return side === "width" ? right - left : bottom - top;
}

/** Whether what is drawn is longer than it is high as it is turned at 0: a stroke, a wide rectangle. */
export function liesFlat(use: ComponentUse, registry: Registry): boolean {
  const kind = componentKind(use, registry);
  if (kind.box === undefined) return false;
  const rests = Object.fromEntries([...Object.entries(kind.properties), ...Object.entries(use.properties ?? {})].map(([key, { rest }]) => [key, rest ?? 0]));
  return sideOf(kind, rests, "width") > 1.1 * sideOf(kind, rests, "height");
}

/** What `key` is worth on `side`: a box is as long as its size and its sides' own say, each in proportion. */
export function measureOf(kind: ComponentKind, values: Scope, key: string, side: Side): Measure {
  const at = (value: number) => sideOf(kind, { ...values, [key]: value }, side);
  // Not from 0: a box is never quite of no length there.
  const [one, two] = [at(1), at(2)];
  return { per: two - one, base: 2 * one - two };
}

export const inPixels = ({ per, base }: Measure, value: number): number => base + per * value;
export const fromPixels = ({ per, base }: Measure, pixels: number): number => (per === 0 ? 0 : (pixels - base) / per);

/** A row of a shape's values, as the drawer makes it: what it is called, what it is, and what is written when it is changed. */
export interface MeasuredRow {
  /** What names it: its property. */
  readonly key: string;
  readonly label: string;
  /** Its value, or a formula. */
  readonly base: unknown;
  readonly rest: number;
  readonly range: { readonly min: number; readonly max: number };
  /** Its range was worked out from its value: it has no top of its own. */
  readonly loose?: boolean;
  /** The property it is written to, when not `key`: a height that follows the size. */
  readonly sets?: string;
  /** Shown in pixels: what it is worth. Its value, rest and range are the property's own still. */
  readonly measure?: Measure;
}

/** A value as a view shows it: its property, what it is called there, and what it is worth in pixels. */
export type ShownValue = Pick<MeasuredRow, "key" | "label" | "measure">;

/** What is known of a shape whose width and height are shown. */
export interface Measuring {
  readonly kind: ComponentKind;
  /** Each side is set alone. */
  readonly free: boolean;
  /** What its room multiplied each of its properties by (`ComponentUse.fitted`). */
  readonly fitted?: Readonly<Record<string, number>>;
  /** How far out its reach is measured from, when not its centre (`anchor: "edge"`): a halo's, from the disc's edge. */
  readonly edge?: number;
  /** Whether its size has a row of its own beside free sides: something moves it. */
  readonly sized?: boolean;
}

/** `values` as its room makes them. */
export const asFitted = (values: Scope, fitted: Readonly<Record<string, number>> = {}): Record<string, number> => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value * (fitted[key] ?? 1)]));

/**
 * A shape's rows with its size, and its width and height alone, as a width
 * and a height in pixels. As they were where a formula makes one of them, or
 * the kind has no such sides.
 */
export function measuredRows<R extends MeasuredRow>(rows: readonly R[], { kind, free, fitted = {}, edge = 0, sized = false }: Measuring): R[] {
  const size = sizeKey(kind);
  const find = (key: string) => rows.find((row) => row.key === key);
  if (size === undefined || [size, "stretch", "tall"].some((key) => typeof find(key)?.base !== "number")) return [...rows];
  const values = asFitted({ ...Object.fromEntries(Object.entries(kind.properties).map(([key, { rest }]) => [key, rest])), ...Object.fromEntries(rows.flatMap(({ key, base }) => (typeof base === "number" ? [[key, base]] : []))) }, fitted);
  if (kind.reach !== undefined) values[kind.reach]! += edge;
  // One more of the property as it is written, not as its room makes it.
  const written = (key: string, side: Side): Measure => {
    const { per, base } = measureOf(kind, values, key, side);
    return { per: per * (fitted[key] ?? 1), base: base + (key === kind.reach ? per * edge : 0) };
  };
  const own = find(size)!;
  // Of no size, neither side of it can be told from it.
  const apart = free && written("stretch", "width").per > 0 && written("tall", "height").per > 0;
  return rows.flatMap((row): R[] => {
    const side = SIDE_OF[row.key];
    if (row.key === size) return !apart ? [{ ...row, label: "width", measure: written(size, "width") }] : sized ? [{ ...row, label: "size", measure: written(size, "width") }] : [];
    if (side === undefined) return [row];
    if (apart) return [{ ...row, label: side, measure: written(row.key, side) }];
    return side === "width" ? [] : [{ ...own, key: row.key, sets: size, label: "height", measure: written(size, "height") }];
  });
}

/** How a row's number is shown and read back: in pixels where it is measured. */
export function shownAs({ measure }: { readonly measure?: Measure }): { readonly to: (value: number) => number; readonly from: (shown: number) => number } {
  if (measure === undefined) return { to: (value) => value, from: (shown) => shown };
  return { to: (value) => inPixels(measure, value), from: (shown) => +fromPixels(measure, shown).toFixed(4) };
}
