// A shape's edge as a line with a length, for a stroke of which only part is
// drawn (docs/mockups/draw-lines.html): from `strokeStart` to `strokeEnd` of it, moved along by
// `strokeShift` and thinned toward its start by `strokeTaper`. A whole stroke is
// drawn by its shape itself (shapes.ts); this is asked for only while one is not, and by an editor for where its ends are.
//
// Everything is in the shape's own frame as the drawing has it: pixels from
// its centre, y down, its width and height in it, not turned. An edge starts
// at the top and goes clockwise, and its first point is its last again.
//
// Pure: no three, no DOM.

import { cornerCount, formPeak, RIBBON_POINTS, roundedCorners, sideOffset, superformula } from "../../src/library/index.ts";

export interface At {
  readonly x: number;
  readonly y: number;
}
export type Line = readonly At[];
type Values = Readonly<Record<string, number>>;

/** What part of a line is drawn. */
export interface Drawn {
  readonly start: number;
  readonly end: number;
  readonly shift: number;
  readonly taper: number;
}
const held = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** What part of its line a component draws, from its values; undefined for all of it, as it is. */
export function drawnOf(values: Values): Drawn | undefined {
  const [start, end, taper] = [held(values.strokeStart ?? 0), held(values.strokeEnd ?? 1), held(values.strokeTaper ?? 0)];
  return start <= 0 && end >= 1 && taper <= 0 ? undefined : { start, end, shift: values.strokeShift ?? 0, taper };
}

const round = (points: number, at: (theta: number) => number, across: number, down: number): At[] => {
  const line = Array.from({ length: points }, (_, k) => {
    const theta = (k / points) * 2 * Math.PI;
    return { x: Math.sin(theta) * at(theta) * across, y: -Math.cos(theta) * at(theta) * down };
  });
  return [...line, line[0]!];
};

/** A polygon or a star with its corners rounded by a circle each, as large as its sides have room for: as its shader has it. */
function pointed(values: Values): At[] {
  const radius = values.radius!;
  const sides = Math.max(3, Math.round(values.sides!));
  const star = held(values.star!, 0, 0.95);
  const inner = radius * Math.cos(Math.PI / sides) * (1 - star);
  const corners = Array.from({ length: sides * 2 }, (_, k) => {
    const [theta, far] = [(k / sides) * Math.PI, k % 2 === 0 ? radius : inner];
    return { x: Math.sin(theta) * far, y: -Math.cos(theta) * far };
  }).filter((_, k) => star > 0 || k % 2 === 0);
  const n = corners.length;
  const turns = corners.map((b, k) => {
    const [a, c] = [corners[(k + n - 1) % n]!, corners[(k + 1) % n]!];
    const [from, to] = [Math.atan2(b.y - a.y, b.x - a.x), Math.atan2(c.y - b.y, c.x - b.x)];
    return { from, to: from + Math.atan2(Math.sin(to - from), Math.cos(to - from)), long: Math.hypot(c.x - b.x, c.y - b.y) };
  });
  // How far from its corner a circle of radius 1 touches the sides there.
  const tan = turns.map(({ from, to }) => Math.abs(Math.tan((to - from) / 2)));
  const by = Math.min(Math.max(0, values.rounding ?? 0), ...turns.map(({ long }, k) => long / Math.max(1e-6, tan[k]! + tan[(k + 1) % n]!)));
  const line = by < 0.05 ? corners : corners.flatMap((b, k) => {
    const { from, to } = turns[k]!;
    const way = Math.sign(to - from);
    const back = by * tan[k]!;
    const centre = { x: b.x - Math.cos(from) * back - Math.sin(from) * by * way, y: b.y - Math.sin(from) * back + Math.cos(from) * by * way };
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 0.2));
    return Array.from({ length: steps + 1 }, (_, j) => {
      const at = from + ((to - from) * j) / steps;
      return { x: centre.x + Math.sin(at) * by * way, y: centre.y - Math.cos(at) * by * way };
    });
  });
  // From the top, which is in the middle of the first corner's round.
  const first = by < 0.05 ? 0 : Math.floor(line.length / n / 2);
  return [...line.slice(first), ...line.slice(0, first + 1)];
}

/** A value of a ribbon at each of `points` along it: Catmull and Rom's curve through its own, as its shader has it. */
function ribboned(values: Values, name: "rise" | "width", points: number): number[] {
  const count = RIBBON_POINTS[name];
  const own = Array.from({ length: count }, (_, k) => values[name]! + (values[`${name}${k + 1}`] ?? 0));
  const all = [2 * own[0]! - own[1]!, ...own, 2 * own[count - 1]! - own[count - 2]!];
  return Array.from({ length: points }, (_, j) => {
    const s = (j / (points - 1)) * (count - 1) + 1;
    const k = Math.min(count - 1, Math.floor(s));
    const t = s - k;
    const [a, b, c, d] = [all[k - 1]!, all[k]!, all[k + 1]!, all[k + 2]!];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  });
}

/** The edge of a component of `kind`, drawn in by `inset`; undefined for one with no edge of its own. */
export function edgeLine(kind: string, values: Values, inset: number): Line | undefined {
  const stretch = Math.max(0.01, values.stretch ?? 1);
  const radius = values.radius ?? 0;
  const wide = (line: readonly At[]): At[] => line.map(({ x, y }) => ({ x: x * stretch, y }));
  switch (kind) {
    // A glowing ring's line is where it is, and its inset is its own.
    case "disc": case "ring": return inward(round(96, () => radius, stretch, 1), inset);
    case "polygon": return inward(wide(pointed(values)), inset);
    case "form": {
      const [points, pinch, soft] = [Math.min(24, Math.max(0, Math.round(values.points!))), Math.max(0.2, values.pinch!), Math.max(0.2, values.round!)];
      const peak = formPeak(points, pinch, soft);
      return inward(round(Math.max(96, points * 24), (theta) => (superformula(points, pinch, soft, theta) / peak) * radius, stretch, 1), inset);
    }
    case "free": {
      const count = cornerCount(values.corners!);
      const { corners, sides, rounding } = roundedCorners({ ...values, rounding: values.rounding ?? 0 });
      // Its corner nearest the top, where an even one has them: the left of two.
      const top = Math.ceil(count / 2) - 1;
      const line = Array.from({ length: count }, (_, j) => (top + j) % count).flatMap((k) => {
        const [a, b, side] = [corners[k]!, corners[(k + 1) % count]!, sides[k]!];
        const [ex, ey] = [b.x - a.x, b.y - a.y];
        const steps = side.curve === 0 || side.bend === 0 ? 1 : 24;
        return Array.from({ length: steps }, (_, j) => {
          const out = sideOffset(side, j / steps);
          return { x: a.x + (ex * j) / steps + ey * out, y: a.y + (ey * j) / steps - ex * out };
        });
      });
      return inward([...line, line[0]!], inset - rounding);
    }
    case "ribbon": {
      const n = 65;
      const [rise, width] = [ribboned(values, "rise", n), ribboned(values, "width", n).map((w) => Math.max(0, w))];
      const at = (k: number, side: number) => ({ x: ((2 * k) / (n - 1) - 1) * radius, y: rise[k]! + (side * width[k]!) / 2 });
      const line = [...Array.from({ length: n }, (_, k) => at(k, -1)), ...Array.from({ length: n }, (_, k) => at(n - 1 - k, 1))];
      return inward([...line, line[0]!], inset);
    }
    default: return undefined;
  }
}

/** A closed line moved in by `by`, or out where that is below 0: round where that opens a corner, met where it closes one. */
export function inward(closed: Line, by: number): Line {
  const line = closed.slice(1).filter((p, k) => Math.hypot(p.x - closed[k]!.x, p.y - closed[k]!.y) > 1e-4);
  const n = line.length;
  if (n < 3 || Math.abs(by) < 1e-3) return closed;
  // Its own first point is the last of these.
  const points = [line[n - 1]!, ...line.slice(0, n - 1)];
  const area = points.reduce((sum, p, k) => sum + p.x * points[(k + 1) % n]!.y - points[(k + 1) % n]!.x * p.y, 0);
  const far = by * (area < 0 ? -1 : 1);
  const out = points.flatMap((b, k): At[] => {
    const [a, c] = [points[(k + n - 1) % n]!, points[(k + 1) % n]!];
    const from = Math.atan2(b.y - a.y, b.x - a.x);
    const turn = Math.atan2(Math.sin(Math.atan2(c.y - b.y, c.x - b.x) - from), Math.cos(Math.atan2(c.y - b.y, c.x - b.x) - from));
    const off = (angle: number, d: number) => ({ x: b.x - Math.sin(angle) * d, y: b.y + Math.cos(angle) * d });
    // Away from the corner, all that is so far from it is an arc.
    if (turn * far < 0 && Math.abs(turn) > 0.2) {
      const steps = Math.ceil(Math.abs(turn) / 0.2);
      return Array.from({ length: steps + 1 }, (_, j) => off(from + (turn * j) / steps, far));
    }
    return [off(from + turn / 2, far / Math.max(0.2, Math.cos(turn / 2)))];
  });
  // The first corner may have become an arc: it starts in the middle of that.
  return [...out, out[0]!];
}

/** How far along `line` each of its points is, and so, last, how long it is. */
export function lengths(line: Line): number[] {
  const out = [0];
  for (let k = 1; k < line.length; k++) out.push(out[k - 1]! + Math.hypot(line[k]!.x - line[k - 1]!.x, line[k]!.y - line[k - 1]!.y));
  return out;
}
export const isClosed = (line: Line): boolean => line.length > 3 && Math.hypot(line.at(-1)!.x - line[0]!.x, line.at(-1)!.y - line[0]!.y) < 0.01;

/** The point `share` of the way along `line`. */
export function pointAlong(line: Line, share: number, far: readonly number[] = lengths(line)): At {
  const at = held(share) * far.at(-1)!;
  let k = 1;
  while (k < line.length - 1 && far[k]! < at) k++;
  const t = held((at - far[k - 1]!) / Math.max(1e-9, far[k]! - far[k - 1]!));
  const [a, b] = [line[k - 1]!, line[k]!];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** A piece of a line, and how thick it is at each of its points, as a share of its stroke. */
export interface Piece {
  readonly line: Line;
  readonly thick: readonly number[];
}
/** What `drawn` leaves of `line`, back to front: one piece, or two where it is open and what shows of it runs off its end and on at its start. */
export function piecesOf(line: Line, { start, end, shift, taper }: Drawn): Piece[] {
  const span = end - start;
  if (!(span > 5e-4) || line.length < 2) return [];
  const far = lengths(line);
  const long = far.at(-1)!;
  if (!(long > 0)) return [];
  const from = (((start + shift) % 1) + 1) % 1;
  const closed = isClosed(line);
  if (closed && span >= 1 && taper <= 0) return [{ line, thick: line.map(() => 1) }];
  const part = (a: number, b: number): Piece => {
    const at = [a, ...far.map((d) => d / long).filter((d) => d > a + 1e-6 && d < b - 1e-6), b];
    return { line: at.map((d) => pointAlong(line, d, far)), thick: at.map((d) => thickAt(d)) };
  };
  /** How thick it is at `d` of the whole line, from 0 where it starts. */
  const thickAt = (d: number) => 1 - taper * (1 - held(((((d - from) % 1) + 1) % 1 || (d > from ? 1 : 0)) / span));
  const to = from + span;
  if (to <= 1 + 1e-9) return [part(from, Math.min(1, to))];
  const [first, rest] = [part(from, 1), part(0, to - 1)];
  // It is at the seam in both: as far along as the first has got.
  const seam = 1 - taper * (1 - (1 - from) / span);
  const [a, b] = [{ line: first.line, thick: [...first.thick.slice(0, -1), seam] }, { line: rest.line, thick: [seam, ...rest.thick.slice(1)] }];
  return closed ? [{ line: [...a.line, ...b.line.slice(1)], thick: [...a.thick, ...b.thick.slice(1)] }] : [a, b];
}
