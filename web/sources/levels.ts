// Automation: a level drawn over a sound, after a DAW's automation lanes. A
// lane holds one word of the level or direction shape (`expression`, `mod`,
// `bend`, ...) as points in time, joined by straight lines. While the sound
// plays, the word takes the lane's value under the playhead: before the first
// point, the first point's value; after the last, the last's.
//
// The envelope follower is not a separate thing: `followLoudness` turns a
// sound's volume into points of a lane, which can then be edited like any
// drawn one. Pure, like the clip mapping.

import { HOP } from "./analyse.ts";
import { rangeOf, wordOf } from "../vocabulary.ts";

export interface LevelPoint {
  /** Seconds into the sound. */
  readonly at: number;
  readonly value: number;
}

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
    if (t <= b.at) return b.at === a.at ? b.value : a.value + ((b.value - a.value) * (t - a.at)) / (b.at - a.at);
  }
  return points.at(-1)!.value;
}

/** Every lane's value at `t`, by word. */
export function levelInputs(lanes: readonly LevelLane[], t: number): Record<string, number> {
  const values: Record<string, number> = {};
  for (const lane of lanes) {
    const value = levelAt(lane.points, t);
    if (value !== undefined) values[lane.word] = value;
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

/** Add a point, or move the one already within APART of `at` to `value`. */
export function addPoint(points: readonly LevelPoint[], word: string, at: number, value: number, length: number): LevelPoint[] {
  const { min, max } = rangeOfWord(word);
  const point = { at: time(at, length), value: round(clamp(value, min, max)) };
  const kept = points.filter((p) => Math.abs(p.at - point.at) >= APART - 1e-9);
  return [...kept, point].sort((a, b) => a.at - b.at);
}

/** Move point `index` to `at` and `value`, kept between its neighbours. */
export function movePoint(points: readonly LevelPoint[], word: string, index: number, at: number, value: number, length: number): LevelPoint[] {
  const { min, max } = rangeOfWord(word);
  const lo = index > 0 ? points[index - 1]!.at + APART : 0;
  const hi = index < points.length - 1 ? points[index + 1]!.at - APART : length;
  return points.map((p, i) => (i === index ? { at: clamp(time(at, length), lo, hi), value: round(clamp(value, min, max)) } : p));
}

export function removePoint(points: readonly LevelPoint[], index: number): LevelPoint[] {
  return points.filter((_, i) => i !== index);
}

/**
 * A stroke drawn across a lane: the points it passes through replace the
 * lane's points over the time it covers. The stroke is thinned to a point
 * every `every` seconds, and its ends are always kept.
 */
export function drawStroke(points: readonly LevelPoint[], word: string, stroke: readonly LevelPoint[], length: number, every = 0.04): LevelPoint[] {
  if (stroke.length === 0) return [...points];
  const { min, max } = rangeOfWord(word);
  const sorted = [...stroke].map((p) => ({ at: time(p.at, length), value: round(clamp(p.value, min, max)) })).sort((a, b) => a.at - b.at);
  const [from, to] = [sorted[0]!.at, sorted.at(-1)!.at];
  const thinned: LevelPoint[] = [];
  for (const p of sorted) {
    if (thinned.length === 0 || p.at - thinned.at(-1)!.at >= every - 1e-9) thinned.push(p);
  }
  const last = sorted.at(-1)!;
  if (thinned.at(-1)!.at !== last.at) {
    if (last.at - thinned.at(-1)!.at < APART) thinned.pop();
    thinned.push(last);
  }
  const outside = points.filter((p) => p.at < from - APART + 1e-9 || p.at > to + APART - 1e-9);
  return [...outside, ...thinned].sort((a, b) => a.at - b.at);
}

/**
 * The envelope follower: points that follow a sound's volume (its curve from
 * `volumeCurve`, one value every HOP seconds), from 0 to 1 at its loudest.
 * Averaged over `every` seconds, then thinned: a point is dropped where the
 * line between its neighbours passes within `tolerance` of it.
 */
export function followLoudness(curve: readonly number[], length: number, every = 0.05, tolerance = 0.03): LevelPoint[] {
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
  const kept: LevelPoint[] = [raw[0]!];
  for (let i = 1; i < raw.length - 1; i++) {
    const [a, p, b] = [kept.at(-1)!, raw[i]!, raw[i + 1]!];
    const line = a.value + ((b.value - a.value) * (p.at - a.at)) / (b.at - a.at);
    if (Math.abs(line - p.value) > tolerance) kept.push(p);
  }
  if (raw.length > 1) kept.push(raw.at(-1)!);
  return kept;
}
