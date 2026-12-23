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
