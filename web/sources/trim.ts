// Trimming a sound: keeping only the part from `start` to `end`, as a
// traditional audio editor's "Trim to selection" does. The audio is cut for
// good (the owner's choice), so the marks and the levels drawn over it move
// with it: what lay outside goes, what crossed an edge is cut at it, and the
// rest shifts so the kept part starts at 0. Pure, like the marks' edits.
//
// `quietEnds` finds the part worth keeping: from the first sound louder than a
// share of the peak to the last, with a little room either side.

import { HOP } from "./analyse.ts";
import { isSpan, type Mark } from "./clip.ts";
import { levelAt, APART, type LevelLane, type LevelPoint } from "./levels.ts";
import { SHORTEST } from "./marks.ts";

/** The shortest a sound may be trimmed to, in seconds. */
export const SHORTEST_SOUND = 0.1;
/** Below this share of the peak is quiet, for `quietEnds`: about -40 dB. */
export const QUIET = 0.01;
/** Room kept before the first sound and after the last, in seconds, so an attack or a tail is not clipped. */
export const ROOM = 0.05;

const round = (seconds: number) => Math.round(seconds * 100) / 100;

/** The marks of a sound trimmed to the `length` seconds from `start`, in the trimmed sound's time. */
export function trimMarks(marks: readonly Mark[], start: number, length: number): Mark[] {
  const end = start + length;
  const kept: Mark[] = [];
  for (const mark of marks) {
    if (!isSpan(mark)) {
      if (mark.at >= start && mark.at <= end) kept.push({ ...mark, at: Math.min(length, Math.max(0, round(mark.at - start))) });
      continue;
    }
    const a = Math.max(0, round(Math.max(mark.start, start) - start));
    const b = Math.min(length, round(Math.min(mark.end, end) - start));
    if (b - a >= SHORTEST - 1e-9) kept.push({ ...mark, start: a, end: b });
  }
  // Two moments of a word rounded onto one time: the first is kept.
  return kept.filter((mark, i) => isSpan(mark) || !kept.slice(0, i).some((m) => !isSpan(m) && m.word === mark.word && m.at === mark.at));
}

/**
 * The level lanes of a sound trimmed to the `length` seconds from `start`: each keeps its value at
 * both new ends (a point is added there where the line crossed), so the kept
 * part sounds as it did. Each point keeps its curve.
 */
export function trimLevels(lanes: readonly LevelLane[], start: number, length: number): LevelLane[] {
  const end = start + length;
  const out: LevelLane[] = [];
  for (const lane of lanes) {
    if (lane.points.length === 0) continue;
    const inside = lane.points
      .filter((p) => p.at >= start && p.at <= end)
      .map((p) => ({ ...p, at: Math.min(length, Math.max(0, round(p.at - start))) }));
    // The new start takes the curve of the segment it cuts: a cut curve keeps its kind, if not quite its shape.
    const cut = [...lane.points].reverse().find((p) => p.at <= start);
    const first: LevelPoint = { at: 0, value: round(levelAt(lane.points, start)!), ...(cut?.curve === undefined ? {} : { curve: cut.curve }) };
    const last: LevelPoint = { at: length, value: round(levelAt(lane.points, end)!) };
    const points: LevelPoint[] = [];
    for (const p of [first, ...inside, last]) {
      const before = points.at(-1);
      if (before === undefined) points.push(p);
      else if (p.at - before.at >= APART - 1e-9) points.push(p);
      // Too close to the one before: the end point wins over an inside one, the inside one over the start.
      else if (p === last) points[points.length - 1] = p;
      else if (before === first) points[points.length - 1] = { ...p, at: 0 };
    }
    out.push({ word: lane.word, points });
  }
  return out;
}

/**
 * The part of a sound worth keeping, from its volume curve (`volumeCurve`):
 * from the first point louder than `quiet` of the peak to the last, with
 * `room` either side, in seconds. Undefined if it is all quiet.
 */
export function quietEnds(curve: readonly number[], quiet = QUIET, room = ROOM): { start: number; end: number } | undefined {
  let peak = 0;
  for (const v of curve) if (v > peak) peak = v;
  if (peak === 0) return undefined;
  const loud = (v: number) => v > quiet * peak;
  const first = curve.findIndex(loud);
  let last = curve.length - 1;
  while (last > first && !loud(curve[last]!)) last--;
  const length = curve.length * HOP;
  return { start: round(Math.max(0, first * HOP - room)), end: Math.min(length, round((last + 1) * HOP + room)) };
}

/**
 * `samples` from `start` to `end` seconds, at `rate` a second, with the cut
 * edges faded over `fade` seconds so they do not click. An edge at the
 * sound's own start or end is left as it was.
 */
export function cutSamples(samples: Float32Array, rate: number, start: number, end: number, fade = 0.004): Float32Array {
  const from = Math.max(0, Math.round(start * rate));
  const to = Math.min(samples.length, Math.round(end * rate));
  const out = samples.slice(from, Math.max(from, to));
  const ramp = Math.min(Math.round(fade * rate), Math.floor(out.length / 2));
  for (let i = 0; i < ramp; i++) {
    const gain = i / ramp;
    if (from > 0) out[i]! *= gain;
    if (to < samples.length) out[out.length - 1 - i]! *= gain;
  }
  return out;
}
