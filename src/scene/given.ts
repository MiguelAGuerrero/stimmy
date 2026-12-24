// What a layout gives each of its slots, by where the slot is
// (docs/slots-plan.md, "What the parent gives"): how high and wide what is in
// it stands, how it is turned, how large, what hue, how much of it shows; and,
// for what plays the group (reach.ts), how late and how strongly each hears it.
//
// A value is one number for every slot, a formula each works out from which it
// is ("0.4 + 0.6 * wave(position)"), or a curve along one reading of them.
// Readings go by where a layout's copies are, never by which layout it is, so
// a row, a grid, a ring, a spiral and a layout inside another are all alike:
//
//   order        the first to the last
//   across       the leftmost to the rightmost
//   down         the topmost to the lowest
//   around       once round the layout's own middle, clockwise from the top,
//                closing on itself: a turn of 360° along it faces outward
//   middle       the middle to the farthest from it (halfway along, where all
//                are as far: a ring)
//   every other  the odd ones, then the even
//   chance       scattered; for a touch, afresh each time
//   touch        the copy touched to the farthest from it (from the middle
//                until something is)
//   next         the copy whose turn it is, then those after it
//
// The last two are readings of a touch. What a copy hears of one follows them
// as it lands (reach.ts); how it looks may follow the touch, from then on
// (touched.ts).

import { curveAt, type CurvePoint } from "./curves.ts";
import { evaluate, hash, motionsIn } from "./formula.ts";
import type { Val } from "./live.ts";

export type Along = "order" | "across" | "down" | "around" | "middle" | "every other" | "chance" | "touch" | "next";
export const ALONG: readonly Along[] = ["order", "across", "down", "around", "middle", "every other", "chance", "touch", "next"];

/** A value that differs from slot to slot: a curve along a reading of them, its points from 0 to 1. */
export interface Across {
  readonly along: Along;
  readonly points: readonly CurvePoint[];
}
/** One number for every slot, a curve over them, or a formula of which slot it is: `index`, `position`, `count`. */
export type Given = number | string | Across;

/** What a slot is given of how what is in it looks. */
export type Look = "height" | "width" | "turn" | "scale" | "hue" | "opacity";
export type Gives = Readonly<Partial<Record<Look, Given>>>;
/** The same, worked out for one slot; live where it follows the touch. */
export type Here = Readonly<Partial<Record<Look, Val>>>;

/** What each may be, and what it is when nothing is given (a hue: the shape's own). */
export const LOOKS: Readonly<Record<Look, { readonly min: number; readonly max: number; readonly rest: number | undefined }>> = {
  height: { min: 0, max: 1, rest: 1 },
  width: { min: 0, max: 1, rest: 1 },
  // Three times round, from anywhere: along a reading, a slot may be turned more than once.
  turn: { min: -1440, max: 1440, rest: 0 },
  scale: { min: 0, max: 2, rest: 1 },
  hue: { min: 0, max: 360, rest: undefined },
  opacity: { min: 0, max: 1, rest: 1 },
};

/** Where a copy is, and how far along the layout, 0 to 1. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly u: number;
}
/** A touch, in the same frame: where it landed, and how many came before. */
export interface Touched {
  readonly x: number;
  readonly y: number;
  readonly tap: number;
}

const kept = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Each distance as a share of the way from the least to the most; undefined where all are the same. */
function shares(of: readonly number[]): number[] | undefined {
  const least = of.reduce((a, b) => Math.min(a, b), Infinity);
  const most = of.reduce((a, b) => Math.max(a, b), -Infinity);
  return most - least <= 1e-6 * Math.max(1, Math.abs(most)) ? undefined : of.map((v) => (v - least) / (most - least));
}

/** Where each copy comes on a reading, 0 to 1. */
export function readings(along: Along, spots: readonly Spot[], touched?: Touched): number[] {
  const n = spots.length;
  const sides = () => {
    const [xs, ys] = [spots.map((s) => s.x), spots.map((s) => s.y)];
    const ends = (all: readonly number[]) => [all.reduce((a, b) => Math.min(a, b), Infinity), all.reduce((a, b) => Math.max(a, b), -Infinity)] as const;
    return [ends(xs), ends(ys)] as const;
  };
  const together = () => spots.map(() => 0);
  switch (along) {
    case "order": return spots.map((s) => (n > 1 ? kept(s.u, 0, 1) : 0.5));
    case "across": return shares(spots.map((s) => s.x)) ?? spots.map(() => 0.5);
    case "down": return shares(spots.map((s) => s.y)) ?? spots.map(() => 0.5);
    case "around": return spots.map((s) => {
      if (Math.hypot(s.x, s.y) < 1e-6) return 0;
      const at = (Math.atan2(s.x, -s.y) / (2 * Math.PI) + 1) % 1;
      // The top is the start, never the end, however its place was rounded.
      return at > 1 - 1e-9 ? 0 : at;
    });
    case "middle": {
      const [[left, right], [top, bottom]] = sides();
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      return shares(spots.map((s) => Math.hypot(s.x - x, s.y - y))) ?? (n > 1 ? spots.map((s) => Math.abs(2 * kept(s.u, 0, 1) - 1)) : together());
    }
    case "every other": return spots.map((_, i) => i % 2);
    case "chance": return spots.map((_, i) => hash(i * 5 + 1 + (touched?.tap ?? 0) * 7919));
    case "touch": {
      // How far along what the copies cover, not off it: high on a row's bars is over the one below.
      const [[left, right], [top, bottom]] = sides();
      const [x, y] = [touched === undefined ? (left + right) / 2 : kept(touched.x, left, right), touched === undefined ? (top + bottom) / 2 : kept(touched.y, top, bottom)];
      return shares(spots.map((s) => Math.hypot(s.x - x, s.y - y))) ?? together();
    }
    case "next": return spots.map((_, i) => (n > 1 ? ((((i - (touched?.tap ?? 0)) % n) + n) % n) / (n - 1) : 0));
  }
}

/** A given value for each copy, kept from `min` to `max`. */
export function givenEach(given: Given, spots: readonly Spot[], { min, max }: { readonly min: number; readonly max: number }, touched?: Touched): number[] {
  if (typeof given === "number") return spots.map(() => kept(given, min, max));
  if (typeof given === "string") return spots.map((_, index) => kept(evaluate(given, { index, count: spots.length, position: index / spots.length }), min, max));
  return readings(given.along, spots, touched).map((at) => kept(curveAt(given.points, at) ?? min, min, max));
}

/** Throws if a given value cannot be worked out: said as its group is made. */
export function checkGiven(name: string, given: Given): void {
  if (typeof given === "number") {
    if (!Number.isFinite(given)) throw new Error(`"${name}" is given ${given}, which is no number`);
    return;
  }
  if (typeof given === "string") {
    // It is worked out once, so a motion in it would never move: that is a link's to do.
    if (motionsIn(given).length > 0) throw new Error(`"${name}" has a motion in its formula, which a slot's cannot play`);
    return;
  }
  if (!ALONG.includes(given.along)) throw new Error(`"${name}" goes along "${given.along}", which is no reading of a layout's slots`);
  if (given.points.length === 0) throw new Error(`"${name}" goes along ${given.along} by a curve with no points`);
  if (given.points.some((point) => !Number.isFinite(point.at) || !Number.isFinite(point.value))) throw new Error(`"${name}" has a point that is no number`);
}
