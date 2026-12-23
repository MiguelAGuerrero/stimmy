// The corners of a free polygon (the kind `free`, src/library/components.ts):
// each is where an even shape of as many corners has it, moved by the shape's
// own `x1`, `y1` ... So a shape nobody has touched is regular, whatever its
// count, and one whose corner was dragged keeps that as its count changes.
//
// Corners go clockwise from the lower left, so that every even shape sits on
// a flat side: a triangle points up, a square is upright. Places are shares
// of the shape's radius, y down, before its turn.
//
// A side goes from corner n to the next, the last back to the first, straight
// or along a curve (SIDE_CURVES): an arc, or one of the curves a value takes
// from 0 to 1 over a phase (CURVES, src/core), as if the side were its time.
// Such a curve leaves the straight side by how far it is ahead of or behind a
// steady climb, so it starts and ends on its corners whatever they are. `bend`
// says how much: for an arc, its middle's height as a share of half the side
// (1 a half circle); for the rest, of the whole side. Above 0 a curve that is
// ahead goes outward, below 0 inward.
//
// The shape has a `curve` and a `bend` for every side; a side may choose its
// own curve (`curve1` ...) and add to the bend (`bend1` ...).

import { CURVES, type Curve } from "../core/index.ts";

/** The most corners a free polygon has, and the fewest. */
export const CORNERS_MOST = 8;
export const CORNERS_LEAST = 3;

export interface Corner {
  readonly x: number;
  readonly y: number;
}

/** How many corners `corners` is, a whole number in range. */
export const cornerCount = (corners: number): number => Math.min(CORNERS_MOST, Math.max(CORNERS_LEAST, Math.round(corners)));

/** Where an even shape of `corners` corners has its corner `n`, counted from 1. */
export function evenCorner(corners: number, n: number): Corner {
  const count = cornerCount(corners);
  // Clockwise from up.
  const at = Math.PI + (Math.PI * (2 * n - 1)) / count;
  return { x: Math.sin(at), y: -Math.cos(at) };
}

/** Where corner `n` is, moved by `dx` and `dy` from its even place. */
export function cornerAt(corners: number, n: number, dx: number, dy: number): Corner {
  const even = evenCorner(corners, n);
  return { x: even.x + dx, y: even.y + dy };
}

/** The properties that put a free polygon's corners at `places`, in order from the lower left. */
export function cornersTo(places: readonly Corner[]): Record<string, number> {
  const out: Record<string, number> = { corners: places.length };
  places.forEach((place, k) => {
    const even = evenCorner(places.length, k + 1);
    out[`x${k + 1}`] = +(place.x - even.x).toFixed(4);
    out[`y${k + 1}`] = +(place.y - even.y).toFixed(4);
  });
  return out;
}

/** What a side may follow, by its number. */
export const SIDE_CURVES = ["straight", "round", "easeIn", "easeOut", "easeInOut", "backOut", "elasticOut"] as const satisfies readonly ("straight" | "round" | Curve)[];
const [STRAIGHT, ROUND] = [0, 1];

export interface Side {
  /** Its place in SIDE_CURVES. */
  readonly curve: number;
  /** -1 to 1. */
  readonly bend: number;
}

const held = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Side `n` of a shape, from its values: its own curve if it chose one, else the shape's, with both bends. A straight side given a bend of its own is an arc of just that. */
export function sideOf(values: Readonly<Record<string, number>>, n: number): Side {
  const own = held(Math.round(values[`curve${n}`]!), 0, SIDE_CURVES.length);
  const curve = own > 0 ? own - 1 : held(Math.round(values.curve!), 0, SIDE_CURVES.length - 1);
  const its = values[`bend${n}`]!;
  if (curve === STRAIGHT && its !== 0) return { curve: ROUND, bend: held(its, -1, 1) };
  return { curve, bend: held(values.bend! + values[`bend${n}`]!, -1, 1) };
}

/** How far a side is from straight at `t` of the way along it, out from it, in its own lengths. */
export function sideOffset({ curve, bend }: Side, t: number): number {
  if (curve === STRAIGHT) return 0;
  if (curve === ROUND) {
    if (Math.abs(bend) < 1e-3) return 0;
    // An arc through both ends, `rise` high in the middle.
    const rise = Math.abs(bend) / 2;
    const radius = (0.25 + rise * rise) / (2 * rise);
    return Math.sign(bend) * (Math.sqrt(Math.max(0, radius * radius - (t - 0.5) ** 2)) - radius + rise);
  }
  return bend * (CURVES[SIDE_CURVES[curve] as Curve](t) - t);
}

/**
 * Where along each curve a side is taken hold of to bend it, and how far out it
 * is there at a bend of 1, in lengths of the side: its middle, or for a curve
 * that crosses the straight side there, a quarter of the way.
 */
export const SIDE_HOLDS: readonly { readonly along: number; readonly out: number }[] = SIDE_CURVES.map((_, curve) => {
  // A straight side bends into an arc.
  const as = { curve: curve === STRAIGHT ? ROUND : curve, bend: 1 };
  const along = Math.abs(sideOffset(as, 0.5)) > 0.05 ? 0.5 : 0.25;
  return { along, out: sideOffset(as, along) };
});

/** Steps a side is looked at in, for how far it reaches. */
const LOOKS = 32;

/** The farthest a side from `a` to `b` is from the shape's centre. */
export function sideReach(a: Corner, b: Corner, side: Side): number {
  let far = Math.max(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y));
  if (side.curve === STRAIGHT || side.bend === 0) return far;
  const [ex, ey] = [b.x - a.x, b.y - a.y];
  for (let j = 1; j < LOOKS; j++) {
    const t = j / LOOKS;
    // Between two looks a curve may be a little farther out.
    const out = sideOffset(side, t) * 1.04;
    // Out from the side: y down, going clockwise.
    far = Math.max(far, Math.hypot(a.x + ex * t + ey * out, a.y + ey * t - ex * out));
  }
  return far;
}

// ---------------------------------------------------------------- round corners
//
// A shape with its corners rounded is a smaller shape and all that is within
// `rounding` of it: its sides moved in by that much, met again at new corners,
// then let out by it, which leaves the sides where they were and an arc at
// every corner that points out. One that points in stays sharp, and so does a
// shape with a side that eases (past ROUND in SIDE_CURVES).

/** A side as what a point's distance is measured to: a line, or for a round one a circle. Its distance is above 0 outside the shape. */
type Edge = (at: Corner) => { readonly off: number; readonly x: number; readonly y: number };

/** An arc's radius, from half its chord and its bend. */
const arcRadius = (half: number, bend: number): number => (half * (1 + bend * bend)) / (2 * Math.abs(bend));
const isArc = (side: Side): boolean => side.curve === ROUND && Math.abs(side.bend) > 1e-3;

/** `round`: 1 for corners clockwise on the screen, -1 the other way. */
function edgeOf(a: Corner, b: Corner, side: Side, round: number): Edge {
  const long = Math.max(1e-9, Math.hypot(b.x - a.x, b.y - a.y));
  // Out from a side of a shape that goes clockwise, y down.
  const [nx, ny] = [(b.y - a.y) / long, -(b.x - a.x) / long];
  if (!isArc(side)) return (at) => ({ off: round * ((at.x - a.x) * nx + (at.y - a.y) * ny), x: round * nx, y: round * ny });
  const radius = arcRadius(long / 2, side.bend);
  const back = Math.sign(side.bend) * (radius - (Math.abs(side.bend) * long) / 2);
  const [cx, cy] = [(a.x + b.x) / 2 - nx * back, (a.y + b.y) / 2 - ny * back];
  const way = round * Math.sign(side.bend);
  return (at) => {
    const far = Math.max(1e-9, Math.hypot(at.x - cx, at.y - cy));
    return { off: way * (far - radius), x: (way * (at.x - cx)) / far, y: (way * (at.y - cy)) / far };
  };
}

/** The point `by` inside both edges, near `from`. */
function meet(from: Corner, one: Edge, two: Edge, by: number): Corner {
  let { x, y } = from;
  for (let k = 0; k < 12; k++) {
    const [a, b] = [one({ x, y }), two({ x, y })];
    const [da, db] = [a.off + by, b.off + by];
    if (Math.abs(da) + Math.abs(db) < 1e-6) break;
    const det = a.x * b.y - a.y * b.x;
    if (Math.abs(det) < 1e-3) {
      // One runs on into the other: there is no corner, only an edge to go in from.
      x -= ((a.x + b.x) / 2) * da;
      y -= ((a.y + b.y) / 2) * da;
      if (Math.abs(da - db) < 1e-3) break;
    } else {
      x -= (da * b.y - db * a.y) / det;
      y -= (db * a.x - da * b.x) / det;
    }
  }
  return { x, y };
}

const cross = (a: Corner, b: Corner, c: Corner): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
/** Whether any two of its sides, taken straight, cross. */
function crosses(all: readonly Corner[]): boolean {
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 2; j < all.length; j++) {
      if (i === 0 && j === all.length - 1) continue;
      const [a, b, c, d] = [all[i]!, all[i + 1]!, all[j]!, all[(j + 1) % all.length]!];
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
    }
  }
  return false;
}

export interface Rounded {
  /** The smaller shape's corners, in pixels from its centre, y down, stretched but not turned. */
  readonly corners: readonly Corner[];
  readonly sides: readonly Side[];
  /** How far out from it the edge is: what was asked for, or as much as there is room for. */
  readonly rounding: number;
}

/** A free polygon (as drawn: its height in its `radius` already) with its corners rounded by its `rounding`, from its values. */
export function roundedCorners(values: Readonly<Record<string, number>>): Rounded {
  const count = cornerCount(values.corners!);
  const across = values.radius! * Math.max(0.01, values.stretch ?? 1);
  const each = Array.from({ length: count }, (_, k) => k);
  const corners = each.map((k): Corner => {
    const at = cornerAt(count, k + 1, values[`x${k + 1}`]!, values[`y${k + 1}`]!);
    return { x: at.x * across, y: at.y * values.radius! };
  });
  const sides = each.map((k) => sideOf(values, k + 1));
  const sharp: Rounded = { corners, sides, rounding: 0 };
  const after = (k: number) => (k + 1) % count;
  const round = Math.sign(each.reduce((sum, k) => sum + corners[k]!.x * corners[after(k)]!.y - corners[after(k)]!.x * corners[k]!.y, 0));
  // One that crosses itself has no inside to draw in to; and a side that eases is, drawn in, no longer the same curve.
  if (round === 0 || crosses(corners) || sides.some((side) => side.curve > ROUND)) return sharp;
  const edges = each.map((k) => edgeOf(corners[k]!, corners[after(k)]!, sides[k]!, round));
  /** The shape drawn in by `by`; undefined if there is no room. */
  const drawnIn = (by: number): Rounded | undefined => {
    const now = each.map((k) => meet(corners[k]!, edges[(k + count - 1) % count]!, edges[k]!, by));
    const bent: Side[] = [];
    for (const k of each) {
      const [a, b, c, d] = [corners[k]!, corners[after(k)]!, now[k]!, now[after(k)]!];
      const [was, long] = [Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(d.x - c.x, d.y - c.y)];
      // A side gone, or turned round.
      if (!(long > 1e-6) || (b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y) <= 0) return undefined;
      const side = sides[k]!;
      if (isArc(side)) {
        const radius = arcRadius(was / 2, side.bend) - round * Math.sign(side.bend) * by;
        if (radius < long / 2) return undefined;
        bent.push({ curve: ROUND, bend: (Math.sign(side.bend) * (radius - Math.sqrt(radius * radius - (long * long) / 4))) / (long / 2) });
      } else bent.push(side);
    }
    return crosses(now) ? undefined : { corners: now, sides: bent, rounding: by };
  };
  const asked = Math.min(values.rounding!, Math.max(...corners.map(({ x, y }) => Math.hypot(x, y))));
  const whole = drawnIn(asked);
  if (whole !== undefined) return whole;
  let [best, low, high] = [sharp, 0, asked];
  for (let k = 0; k < 14; k++) {
    const middle = (low + high) / 2;
    const it = drawnIn(middle);
    if (it === undefined) high = middle;
    else [best, low] = [it, middle];
  }
  return best;
}
