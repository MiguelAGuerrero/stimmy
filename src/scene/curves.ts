// Curves through points: a value drawn as a few points along 0 to 1 (or over
// time), each naming how the stretch after it goes to the next. The sound
// editor's level lanes are these over seconds (web/sources/levels.ts); what a
// layout gives its slots is these over where each slot is (given.ts).

/** How a segment goes from one point's value to the next's. */
export type Curve = "linear" | "in" | "out" | "smooth" | "step" | "wobble" | "wave";
/** Those that go from one point to the next: a wave comes back, so it is offered only where a value may (web/ui/slots.ts). */
export const CURVES: readonly Curve[] = ["linear", "in", "out", "smooth", "step", "wobble"];

/** A wobble's knobs: how many swings over the segment, how far each swings (in the points' values), and how fast the swing dies away. */
export interface Wobble {
  readonly cycles: number;
  readonly depth: number;
  readonly damping: number;
}
/** A wobble's knobs until they are turned. */
export const WOBBLE: Wobble = { cycles: 4, depth: 0.15, damping: 2 };

export interface CurvePoint {
  readonly at: number;
  readonly value: number;
  /** The curve of the segment from this point to the next. Missing: linear. */
  readonly curve?: Curve;
  /** A wobble's knobs, when the curve is a wobble. Missing: WOBBLE. */
  readonly wobble?: Wobble;
  /** How many waves, when the curve is a wave. Missing: WAVES. */
  readonly waves?: number;
}
/** How many waves a segment has until it says. */
export const WAVES = 3;

/** The curve of the segment after `point`. */
export const curveOf = (point: CurvePoint): Curve => point.curve ?? "linear";
/** The wobble of the segment after `point`. */
export const wobbleOf = (point: CurvePoint): Wobble => point.wobble ?? WOBBLE;

/** How far along a segment's change it is, 0 to 1, at `f` of the way through it. */
export function ease(curve: Curve, f: number): number {
  switch (curve) {
    case "linear": return f;
    case "in": return f * f;
    case "out": return 1 - (1 - f) * (1 - f);
    case "smooth": return f * f * (3 - 2 * f);
    case "step": return f < 1 ? 0 : 1;
    // A wobble's centre line; its swing is added by `segmentValue`.
    case "wobble": return f * f * (3 - 2 * f);
    // One wave; how many is the segment's (`segmentValue`).
    case "wave": return 0.5 - 0.5 * Math.cos(2 * Math.PI * f);
  }
}

/**
 * A wobble's swing at `f` of the way through its segment: a sine of `cycles`
 * swings, `depth` high, dying away by `damping` and drawn in to nothing at the
 * very end, so the segment lands on its next point.
 */
export function wobbleSwing(wobble: Wobble, f: number): number {
  const landing = 1 - f ** 6;
  return wobble.depth * Math.exp(-wobble.damping * f) * landing * Math.sin(2 * Math.PI * wobble.cycles * f);
}

/** The value of the segment from `a` to `b` at `f` of the way through it. */
export function segmentValue(a: CurvePoint, b: CurvePoint, f: number): number {
  const curve = curveOf(a);
  // A sine from the one's value to the other's and back, so many times over.
  if (curve === "wave") return a.value + (b.value - a.value) * ease("wave", f * (a.waves ?? WAVES));
  const centre = a.value + (b.value - a.value) * ease(curve, f);
  return curve === "wobble" ? centre + wobbleSwing(wobbleOf(a), f) : centre;
}

/** The value at `at`: the first point's before it, the last's after it; undefined with no points. */
export function curveAt(points: readonly CurvePoint[], at: number): number | undefined {
  if (points.length === 0) return undefined;
  if (at <= points[0]!.at) return points[0]!.value;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    if (at <= b.at) return b.at === a.at ? b.value : segmentValue(a, b, (at - a.at) / (b.at - a.at));
  }
  return points.at(-1)!.value;
}
