// A drag's path (docs/mockups/control-pane.html, step 218): a few points, each
// a share of the way through the drag and a place relative to the shape that
// hears it: 0, 0 its middle, 1 its edge, up positive. So one drag fits any
// shape, and stretches with its edges. Between points it goes smoothly
// through them. Where it is and how fast it goes are read from it, never kept
// beside it. Pure.

import type { SpanMark } from "./clip.ts";

export interface PathPoint {
  readonly at: number;
  readonly x: number;
  readonly y: number;
}

/** A new drag's path: straight across the shape, evenly. */
export const ACROSS: readonly PathPoint[] = [
  { at: 0, x: -1, y: 0 },
  { at: 1, x: 1, y: 0 },
];
/** The speed that counts as full, in the shape's radii a second: all the way across in half a second. */
export const FULL_SPEED = 4;
/** The closest two points may be, as a share of the drag. */
export const POINTS_APART = 0.02;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const place = (v: number) => clamp(Math.round(v * 100) / 100, -1, 1);

/** Where the path is at `f` of the way through. */
export function placeAt(path: readonly PathPoint[], f: number): { x: number; y: number } {
  const first = path[0]!;
  if (f <= first.at) return { x: first.x, y: first.y };
  const i = path.findIndex((p) => p.at >= f);
  if (i < 0) return { x: path.at(-1)!.x, y: path.at(-1)!.y };
  const [a, b] = [path[i - 1]!, path[i]!];
  const long = b.at - a.at;
  if (long <= 0) return { x: b.x, y: b.y };
  const s = (f - a.at) / long;
  /** The way it goes through a point: from the one before it to the one after. */
  const slope = (k: number, axis: "x" | "y") => {
    const [p, q] = [path[Math.max(0, k - 1)]!, path[Math.min(path.length - 1, k + 1)]!];
    return q.at > p.at ? (q[axis] - p[axis]) / (q.at - p.at) : 0;
  };
  const along = (axis: "x" | "y") => {
    const [m, n] = [slope(i - 1, axis) * long, slope(i, axis) * long];
    return clamp((2 * s ** 3 - 3 * s ** 2 + 1) * a[axis] + (s ** 3 - 2 * s ** 2 + s) * m + (3 * s ** 2 - 2 * s ** 3) * b[axis] + (s ** 3 - s ** 2) * n, -1, 1);
  };
  return { x: along("x"), y: along("y") };
}

/** Where a drag is at `t`, inside it, and how fast it goes there, from 0 to 1. */
export function dragAt(mark: SpanMark, t: number): { x: number; y: number; speed: number } {
  const path = mark.path ?? ACROSS;
  const long = mark.end - mark.start;
  const share = (at: number) => clamp((at - mark.start) / long, 0, 1);
  const [from, to] = [share(t - 1 / 120), share(t + 1 / 120)];
  const [a, b] = [placeAt(path, from), placeAt(path, to)];
  const speed = to > from ? Math.hypot(b.x - a.x, b.y - a.y) / ((to - from) * long) : 0;
  return { ...placeAt(path, share(t)), speed: Math.min(1, speed / FULL_SPEED) };
}

/** What is wrong with `path`, if anything. */
export const pathProblem = (path: readonly PathPoint[]): string | undefined =>
  path.length < 2 ? "needs two points or more"
  : path.some((p, i) => !(p.at >= (path[i - 1]?.at ?? 0) && p.at <= 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1)) ? "must be points in order, from -1 to 1"
  : undefined;

/** Point `index` moved: its place kept on the shape, its time between its neighbours'. The first and last are the drag's own ends. */
export function movePathPoint(path: readonly PathPoint[], index: number, to: Partial<PathPoint>): PathPoint[] {
  return path.map((p, i) => {
    if (i !== index) return p;
    const free = i > 0 && i < path.length - 1;
    const at = free ? clamp(to.at ?? p.at, path[i - 1]!.at + POINTS_APART, path[i + 1]!.at - POINTS_APART) : p.at;
    return { at, x: place(to.x ?? p.x), y: place(to.y ?? p.y) };
  });
}

/** A point added on the path, half way through its longest stretch; and which it is. */
export function addPathPoint(path: readonly PathPoint[]): { path: PathPoint[]; index: number } {
  let index = 1;
  for (let i = 2; i < path.length; i++) if (path[i]!.at - path[i - 1]!.at > path[index]!.at - path[index - 1]!.at) index = i;
  const at = (path[index - 1]!.at + path[index]!.at) / 2;
  const { x, y } = placeAt(path, at);
  return { path: [...path.slice(0, index), { at, x: place(x), y: place(y) }, ...path.slice(index)], index };
}

/** The path without point `index`; two are always left. The one that becomes an end takes its time. */
export function removePathPoint(path: readonly PathPoint[], index: number): readonly PathPoint[] {
  if (path.length <= 2) return path;
  const left = path.filter((_, i) => i !== index);
  return left.map((p, i) => (i === 0 ? { ...p, at: 0 } : i === left.length - 1 ? { ...p, at: 1 } : p));
}

/**
 * A path from where a finger went and when (`at` in any unit): as few points
 * as keep within `stray` of it at every moment, so it goes as fast and as
 * slowly as the finger did. Undefined if it took no time.
 */
export function drawnPath(samples: readonly PathPoint[], stray = 0.06): PathPoint[] | undefined {
  const [first, last] = [samples[0], samples.at(-1)];
  if (first === undefined || last === undefined || last.at <= first.at) return undefined;
  const all = samples.map((p) => ({ at: (p.at - first.at) / (last.at - first.at), x: place(p.x), y: place(p.y) }));
  const kept = new Set([0, all.length - 1]);
  for (;;) {
    const path = [...kept].sort((a, b) => a - b).map((i) => all[i]!);
    let worst = -1;
    let most = stray;
    for (const [i, p] of all.entries()) {
      // Too close in time to one kept to be a point of its own.
      if (path.some((q) => Math.abs(q.at - p.at) < POINTS_APART)) continue;
      const on = placeAt(path, p.at);
      const off = Math.hypot(on.x - p.x, on.y - p.y);
      if (off > most) [worst, most] = [i, off];
    }
    if (worst < 0) return path;
    kept.add(worst);
  }
}

/** The path between two shares of the way through, as a path of its own. */
export function cutPath(path: readonly PathPoint[], from: number, to: number): PathPoint[] {
  const inside = path.filter((p) => p.at > from + POINTS_APART * (to - from) && p.at < to - POINTS_APART * (to - from));
  return [{ at: 0, ...placeAt(path, from) }, ...inside.map((p) => ({ ...p, at: (p.at - from) / (to - from) })), { at: 1, ...placeAt(path, to) }];
}
