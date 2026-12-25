/**
 * What a turn's and a place's pictures are worked out with (ui/value-pictures.ts):
 * a turn kept in its range, and where a place is on the canvas.
 */

import type { Point, Sides } from "./shape-box.ts";

/** Into the range, a whole turn at a time. */
export function wrapped(angle: number, { min, max }: { readonly min: number; readonly max: number }): number {
  if (max - min < 360) return Math.min(Math.max(angle, min), max);
  let to = angle;
  while (to > max) to -= 360;
  while (to < min) to += 360;
  return to;
}

/** A place held on its picture: `move` is how far it goes, once caught, for how far it is asked to and how near catches it, all in its own numbers. */
export interface Placing {
  move(by: Point, reach: number): Point & { /** The middles near, by where each is on the canvas. */ readonly lines: readonly { readonly axis: "x" | "y"; readonly at: number; readonly met: boolean; readonly holder: boolean }[] };
  done(): void;
}
/** Where a place is on the canvas: its numbers are across and down from `origin`, turned by `angle` and scaled. All of it in the canvas's units, from its middle. */
export interface Standing {
  readonly canvas: { readonly width: number; readonly height: number };
  readonly origin: Point;
  readonly angle: number;
  readonly scale: number;
  /** What is placed, round its place. */
  readonly box: Sides;
  /** What the numbers are measured from: "the middle of card". */
  readonly from: string;
}

/** Whether a place is measured from somewhere other than the canvas's middle, so that it needs saying. */
export const isAside = ({ origin }: Pick<Standing, "origin">): boolean => Math.hypot(origin.x, origin.y) >= 0.5;
