// Automation: a level drawn over a sound, after a DAW's automation lanes. A
// lane holds one word of the level or direction shape (`expression`, `mod`,
// `bend`, ...) as a few points in time. Between two points is a segment, and
// each point names the curve of the segment after it: linear, ease in, ease
// out, smooth, step or wobble (docs/mockups/levels.html). A wobble is a
// damped oscillation riding a smooth slope: it swings about the line from one
// point to the next, the swing shrinking as it goes, and lands on the next
// point exactly; its cycles, depth and damping are the point's knobs. While the sound plays, the
// word takes the lane's value under the playhead: before the first point, the
// first point's value; after the last, the last's.
//
// The envelope follower is not a separate thing: `followLoudness` turns a
// sound's volume into a few points of a lane, with curves fitted, which can
// then be edited like any other. `simplify` does the same for any dense lane,
// such as those drawn by hand before step 63. Pure, like the clip mapping.

import { HOP } from "./analyse.ts";
import { rangeOf, wordOf } from "../vocabulary.ts";

/** How a segment goes from one point's value to the next's. */
export type Curve = "linear" | "in" | "out" | "smooth" | "step" | "wobble";
export const CURVES: readonly Curve[] = ["linear", "in", "out", "smooth", "step", "wobble"];
/** The curves the envelope follower fits with: a wobble is drawn on purpose, never guessed. */
const FITTED: readonly Curve[] = ["linear", "in", "out", "smooth", "step"];

/** A wobble's knobs: how many swings over the segment, how far each swings (in the lane's values), and how fast the swing dies away. */
export interface Wobble {
  readonly cycles: number;
  readonly depth: number;
  readonly damping: number;
}
/** A wobble's knobs until they are turned. */
export const WOBBLE: Wobble = { cycles: 4, depth: 0.15, damping: 2 };
/** Each knob's range and step, for the editor and for checking. */
export const WOBBLE_KNOBS: Readonly<Record<keyof Wobble, { min: number; max: number; step: number; label: string }>> = {
  cycles: { min: 0.5, max: 16, step: 0.5, label: "Cycles" },
  depth: { min: 0, max: 0.5, step: 0.01, label: "Depth" },
  damping: { min: 0, max: 8, step: 0.1, label: "Damping" },
};
/** The curve a point added by hand starts with. */
export const NEW_CURVE: Curve = "smooth";

/** How far along a segment's change it is, 0 to 1, at `f` of the way through its time. */
export function ease(curve: Curve, f: number): number {
  switch (curve) {
    case "linear": return f;
    case "in": return f * f;
    case "out": return 1 - (1 - f) * (1 - f);
    case "smooth": return f * f * (3 - 2 * f);
    case "step": return f < 1 ? 0 : 1;
    // A wobble's centre line; its swing is added by `segmentValue`.
    case "wobble": return f * f * (3 - 2 * f);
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

/**
 * A wobble's handles, shaped on the lane itself (docs/mockups/lane-controls.html):
 * its first crest, a quarter swing in, and its envelope at TAIL of the way
 * through. Dragging the crest up or down sets depth, to reach the finger;
 * sideways, it steps cycles. Dragging the tail down steps damping up. (A drag
 * that followed the finger sideways would be too fine to hold: the crest sits
 * a few pixels from the segment's start.) Each is a fraction of the segment's
 * time and a value in the lane's units.
 */
export const TAIL = 0.7;
const centreOf = (a: LevelPoint, b: LevelPoint, f: number) => a.value + (b.value - a.value) * ease("wobble", f);
const envelope = (w: Wobble, f: number) => w.depth * Math.exp(-w.damping * f) * (1 - f ** 6);
export function wobbleHandles(a: LevelPoint, b: LevelPoint): { crest: { f: number; value: number }; tail: { f: number; value: number } } {
  const w = wobbleOf(a);
  const f = Math.min(1, 0.25 / w.cycles);
  return { crest: { f, value: centreOf(a, b, f) + envelope(w, f) }, tail: { f: TAIL, value: centreOf(a, b, TAIL) + envelope(w, TAIL) } };
}
const onStep = (v: number, knob: keyof Wobble) => {
  const { min, max, step } = WOBBLE_KNOBS[knob];
  return clamp(Math.round(v / step) * step, min, max);
};
/**
 * The crest dragged: sideways by `steps` of cycles (to the start, more), and
 * up or down to `value`: the depth that puts the crest there.
 */
export function wobbleFromCrest(a: LevelPoint, b: LevelPoint, from: Wobble, steps: number, value: number): Pick<Wobble, "cycles" | "depth"> {
  const cycles = +onStep(from.cycles + steps * WOBBLE_KNOBS.cycles.step, "cycles").toFixed(1);
  const at = Math.min(1, 0.25 / cycles);
  const reach = Math.exp(-from.damping * at) * (1 - at ** 6);
  const depth = reach > 0 ? +onStep((value - centreOf(a, b, at)) / reach, "depth").toFixed(2) : from.depth;
  return { cycles, depth };
}
/** A knob moved by `steps` of its step, kept within its range. */
export function nudgeKnob(knob: keyof Wobble, from: number, steps: number): number {
  const { step } = WOBBLE_KNOBS[knob];
  return +onStep(from + steps * step, knob).toFixed(2);
}

/** The value of the segment from `a` to `b` at `f` of the way through its time. */
export function segmentValue(a: LevelPoint, b: LevelPoint, f: number): number {
  const curve = curveOf(a);
  const centre = a.value + (b.value - a.value) * ease(curve, f);
  return curve === "wobble" ? centre + wobbleSwing(wobbleOf(a), f) : centre;
}

export interface LevelPoint {
  /** Seconds into the sound. */
  readonly at: number;
  readonly value: number;
  /** The curve of the segment from this point to the next. Missing: linear (lanes kept before step 63). */
  readonly curve?: Curve;
  /** A wobble's knobs, when the curve is a wobble. Missing: WOBBLE. */
  readonly wobble?: Wobble;
}

/** The curve of the segment after `point`. */
export const curveOf = (point: LevelPoint): Curve => point.curve ?? "linear";
/** The wobble of the segment after `point`. */
export const wobbleOf = (point: LevelPoint): Wobble => point.wobble ?? WOBBLE;

export interface LevelLane {
  readonly word: string;
  /** In time order, no two at the same time. */
  readonly points: readonly LevelPoint[];
}

/** The closest two points may be, in seconds. */
export const APART = 0.01;

const round = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A time kept inside the sound, to a hundredth where that stays inside. */
const time = (v: number, length: number) => clamp(round(clamp(v, 0, length)), 0, length);

/** The range a lane's word keeps to: 0 to 1 for a level, -1 to 1 for a direction. */
export function rangeOfWord(word: string): { min: number; max: number } {
  return rangeOf(wordOf(word)?.shape ?? "level");
}

/** The lane's value at `t`, or undefined if it has no points. */
export function levelAt(points: readonly LevelPoint[], t: number): number | undefined {
  if (points.length === 0) return undefined;
  if (t <= points[0]!.at) return points[0]!.value;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    if (t <= b.at) return b.at === a.at ? b.value : segmentValue(a, b, (t - a.at) / (b.at - a.at));
  }
  return points.at(-1)!.value;
}

/** Every lane's value at `t`, by word. */
export function levelInputs(lanes: readonly LevelLane[], t: number): Record<string, number> {
  const values: Record<string, number> = {};
  for (const lane of lanes) {
    const value = levelAt(lane.points, t);
    // A wobble may swing past the word's range: it is kept inside.
    const { min, max } = rangeOfWord(lane.word);
    if (value !== undefined) values[lane.word] = clamp(value, min, max);
  }
  return values;
}

/** What is wrong with `lanes` for a sound `length` seconds long: an empty list if nothing. */
export function checkLevels(lanes: readonly LevelLane[], length: number): string[] {
  const problems: string[] = [];
  const words = new Set<string>();
  for (const lane of lanes) {
    const word = wordOf(lane.word);
    if (word === undefined) problems.push(`${lane.word} is not a word of the vocabulary`);
    else if (word.shape !== "level" && word.shape !== "direction") problems.push(`${lane.word} is a ${word.shape}, not a level`);
    if (words.has(lane.word)) problems.push(`two lanes of ${lane.word}`);
    words.add(lane.word);
    const { min, max } = rangeOfWord(lane.word);
    lane.points.forEach((point, i) => {
      if (!(point.at >= 0 && point.at <= length)) problems.push(`${lane.word} at ${point.at} s is outside the clip`);
      if (!(point.value >= min && point.value <= max)) problems.push(`${lane.word} at ${point.at} s must be from ${min} to ${max}`);
      if (point.curve !== undefined && !CURVES.includes(point.curve)) problems.push(`${lane.word} at ${point.at} s has no curve called ${point.curve}`);
      if (point.wobble !== undefined) {
        for (const [knob, { min: lo, max: hi }] of Object.entries(WOBBLE_KNOBS)) {
          const v = point.wobble[knob as keyof Wobble];
          if (!(v >= lo && v <= hi)) problems.push(`${lane.word} at ${point.at} s: a wobble's ${knob} must be from ${lo} to ${hi}`);
        }
      }
      if (i > 0 && !(point.at - lane.points[i - 1]!.at >= APART - 1e-9)) problems.push(`${lane.word}'s points at ${point.at} s are out of order or too close`);
    });
  }
  return problems;
}

/** The lane of `word` in `lanes`, or an empty one. */
export function laneOf(lanes: readonly LevelLane[], word: string): LevelLane {
  return lanes.find((lane) => lane.word === word) ?? { word, points: [] };
}

/** `lanes` with `word`'s lane replaced by `points`; a lane with no points is dropped. */
export function withLane(lanes: readonly LevelLane[], word: string, points: readonly LevelPoint[]): LevelLane[] {
  const others = lanes.filter((lane) => lane.word !== word);
  return points.length === 0 ? others : [...others, { word, points }];
}

/** Add a point, or move the one already within APART of `at` to `value`. A new point's segment is `curve`. */
export function addPoint(points: readonly LevelPoint[], word: string, at: number, value: number, length: number, curve: Curve = NEW_CURVE): LevelPoint[] {
  const { min, max } = rangeOfWord(word);
  const t = time(at, length);
  const there = points.find((p) => Math.abs(p.at - t) < APART - 1e-9);
  const point: LevelPoint = { at: t, value: round(clamp(value, min, max)), curve: there?.curve ?? curve, ...(there?.wobble === undefined ? {} : { wobble: there.wobble }) };
  const kept = points.filter((p) => Math.abs(p.at - point.at) >= APART - 1e-9);
  return [...kept, point].sort((a, b) => a.at - b.at);
}

/** Move point `index` to `at` and `value`, kept between its neighbours. */
export function movePoint(points: readonly LevelPoint[], word: string, index: number, at: number, value: number, length: number): LevelPoint[] {
  const { min, max } = rangeOfWord(word);
  const lo = index > 0 ? points[index - 1]!.at + APART : 0;
  const hi = index < points.length - 1 ? points[index + 1]!.at - APART : length;
  return points.map((p, i) => (i === index ? { ...p, at: clamp(time(at, length), lo, hi), value: round(clamp(value, min, max)) } : p));
}

/**
 * Move the points at `indexes` together by `dt` seconds and `dv`: the time is
 * held back so none passes a point left behind or the sound's ends, and each
 * value is kept within the word's range.
 */
export function moveGroup(points: readonly LevelPoint[], word: string, indexes: readonly number[], dt: number, dv: number, length: number): LevelPoint[] {
  const { min, max } = rangeOfWord(word);
  const moving = new Set(indexes);
  let lo = -Infinity;
  let hi = Infinity;
  points.forEach((p, i) => {
    if (!moving.has(i)) return;
    const before = points[i - 1];
    const after = points[i + 1];
    lo = Math.max(lo, (before !== undefined && !moving.has(i - 1) ? before.at + APART : 0) - p.at);
    hi = Math.min(hi, (after !== undefined && !moving.has(i + 1) ? after.at - APART : length) - p.at);
  });
  const shift = clamp(dt, Math.min(lo, 0), Math.max(hi, 0));
  return points.map((p, i) => (moving.has(i) ? { ...p, at: round(clamp(p.at + shift, 0, length)), value: round(clamp(p.value + dv, min, max)) } : p));
}

/** The points without those at `indexes`. */
export function removePoints(points: readonly LevelPoint[], indexes: readonly number[]): LevelPoint[] {
  const gone = new Set(indexes);
  return points.filter((_, i) => !gone.has(i));
}

/** The segment after each point at `indexes`, given `curve`. */
export function setCurves(points: readonly LevelPoint[], indexes: readonly number[], curve: Curve): LevelPoint[] {
  const set = new Set(indexes);
  return points.map((p, i) => (set.has(i) ? { ...p, curve } : p));
}

/** Point `index`'s wobble given new knobs, each kept within its range. */
export function setWobble(points: readonly LevelPoint[], index: number, wobble: Partial<Wobble>): LevelPoint[] {
  return points.map((p, i) => {
    if (i !== index) return p;
    const next = { ...wobbleOf(p), ...wobble };
    for (const [knob, { min, max }] of Object.entries(WOBBLE_KNOBS)) next[knob as keyof Wobble] = clamp(next[knob as keyof Wobble], min, max);
    return { ...p, wobble: next };
  });
}

/** Point `index`'s segment, to the next point, given `curve`. */
export function setCurve(points: readonly LevelPoint[], index: number, curve: Curve): LevelPoint[] {
  return points.map((p, i) => (i === index ? { ...p, curve } : p));
}

export function removePoint(points: readonly LevelPoint[], index: number): LevelPoint[] {
  return points.filter((_, i) => i !== index);
}

/** How closely a simplified lane keeps to the one it came from: the most it may stray, as a share of its word's range. */
export const DETAIL = { few: 0.12, some: 0.06, many: 0.03 } as const;
export type Detail = keyof typeof DETAIL;
/** A lane with more points than this was drawn or followed before step 63, and is simplified when its sound is opened. */
export const DENSE = 16;
/** The most points of a dense lane one segment of its simplified one may span, so simplifying stays quick. */
const REACH = 256;

/**
 * A few points with curves that follow a dense lane to within `tolerance` of
 * its word's range: from each kept point, the farthest point that one of the
 * curves still reaches is kept, each segment takes the curve that fits it
 * best, and a kept point that one curve over both its segments makes unneeded
 * is dropped.
 */
export function simplify(points: readonly LevelPoint[], word: string, tolerance: number = DETAIL.some): LevelPoint[] {
  if (points.length <= 2) return points.map((p) => ({ ...p, curve: curveOf(p) }));
  const { min, max } = rangeOfWord(word);
  const most = tolerance * (max - min);
  /** The best curve from point `a` to point `b` of the dense lane, and how far it strays. */
  const fit = (a: number, b: number) => {
    const [pa, pb] = [points[a]!, points[b]!];
    let best = { curve: "linear" as Curve, stray: Infinity };
    for (const curve of FITTED) {
      let stray = 0;
      for (let i = a + 1; i < b && stray < best.stray; i++) {
        const p = points[i]!;
        stray = Math.max(stray, Math.abs(pa.value + (pb.value - pa.value) * ease(curve, (p.at - pa.at) / (pb.at - pa.at)) - p.value));
      }
      if (stray < best.stray - 1e-9) best = { curve, stray };
    }
    return best;
  };
  /** Whether some curve from point `a` to point `b` stays within `most`: each gives up at its first stray. */
  const fits = (a: number, b: number) => {
    const [pa, pb] = [points[a]!, points[b]!];
    return FITTED.some((curve) => {
      for (let i = a + 1; i < b; i++) {
        const p = points[i]!;
        if (Math.abs(pa.value + (pb.value - pa.value) * ease(curve, (p.at - pa.at) / (pb.at - pa.at)) - p.value) > most) return false;
      }
      return true;
    });
  };
  // From each kept point, the farthest one within REACH that some curve still
  // follows within `most`, looked for from the far end: a curve can fit a
  // longer stretch and not a shorter one. Kept points a curve could join are
  // dropped after.
  const last = points.length - 1;
  const kept = [0];
  for (let a = 0; a < last; ) {
    let b = Math.min(last, a + REACH);
    while (b > a + 1 && !fits(a, b)) b--;
    kept.push(b);
    a = b;
  }
  // Drop a kept point where one curve over both its segments still fits: the one that strays least first.
  // How far one curve over kept point k's two segments would stray, kept so a drop recomputes only its neighbours'.
  const merged = kept.map((_, k) => (k === 0 || k === kept.length - 1 ? Infinity : fit(kept[k - 1]!, kept[k + 1]!).stray));
  for (;;) {
    let drop = -1;
    let least = most;
    for (let k = 1; k < kept.length - 1; k++) if (merged[k]! <= least) [drop, least] = [k, merged[k]!];
    if (drop < 0) break;
    kept.splice(drop, 1);
    merged.splice(drop, 1);
    for (const k of [drop - 1, drop]) if (k > 0 && k < kept.length - 1) merged[k] = fit(kept[k - 1]!, kept[k + 1]!).stray;
  }
  return kept.map((i, k) => ({ at: points[i]!.at, value: points[i]!.value, curve: k < kept.length - 1 ? fit(i, kept[k + 1]!).curve : NEW_CURVE }));
}

/** `lanes` with any lane of more than DENSE points simplified; the same array if none was. */
export function thinLanes(lanes: readonly LevelLane[]): readonly LevelLane[] {
  if (!lanes.some((lane) => lane.points.length > DENSE)) return lanes;
  return lanes.map((lane) => (lane.points.length > DENSE ? { word: lane.word, points: simplify(lane.points, lane.word) } : lane));
}

/**
 * The envelope follower: a few points with curves that follow a sound's
 * volume (its curve from `volumeCurve`, one value every HOP seconds), from 0
 * to 1 at its loudest. Averaged over `every` seconds, then simplified to
 * `detail`.
 */
export function followLoudness(curve: readonly number[], length: number, detail: Detail = "some", every = 0.05): LevelPoint[] {
  // A loop, not a spread: a long sound's curve is too many arguments.
  let peak = 0;
  for (const v of curve) if (v > peak) peak = v;
  if (peak === 0 || curve.length === 0) return [];
  const per = Math.max(1, Math.round(every / HOP));
  const raw: LevelPoint[] = [];
  for (let i = 0; i < curve.length; i += per) {
    const slice = curve.slice(i, i + per);
    raw.push({ at: round((i + slice.length / 2) * HOP), value: round(slice.reduce((a, b) => a + b, 0) / slice.length / peak) });
  }
  // Start and end on the sound's own ends, never past its length.
  const last = Math.min(length, round(curve.length * HOP));
  if (raw.length === 1) raw.push({ ...raw[0]! });
  raw[0] = { ...raw[0]!, at: 0 };
  raw[raw.length - 1] = { ...raw.at(-1)!, at: Math.max(APART, last) };
  // The last two may now be closer than APART: the end wins.
  if (raw.length > 2 && raw.at(-1)!.at - raw.at(-2)!.at < APART) raw.splice(raw.length - 2, 1);
  return simplify(raw, "expression", DETAIL[detail]);
}
