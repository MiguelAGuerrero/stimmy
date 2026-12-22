// Trimming a sound. Trim narrows the part that plays, from `start` to `end`
// in the file's own seconds, and keeps the rest: the audio, and the marks
// and levels outside, unheard, back when the part is widened (`Part`,
// `partOf`, `setPart`, `marksIn`; the owner's choice, step 92, reverting
// step 46's cut). Cut away the rest (the ⋯ menu; Apply until step 148) then cuts the audio for good, as a traditional
// audio editor's "Trim to selection" does, so the marks and the levels drawn
// over it move with it: what lay outside goes, what crossed an edge is cut at
// it, and the rest shifts so the kept part starts at 0. Pure, like the marks'
// edits.
//
// `quietEnds` finds the part worth keeping: from the first sound louder than a
// share of the peak to the last, with a little room either side.

import { HOP } from "./analyse.ts";
import { isSpan, type Mark } from "./clip.ts";
import { levelAt, APART, type LevelLane, type LevelPoint } from "./levels.ts";
import { SHORTEST } from "./marks.ts";
import { cutPath } from "./path.ts";
import { riseLane, withRise } from "./rise.ts";

/** The shortest a sound may be trimmed to, in seconds. */
export const SHORTEST_SOUND = 0.1;
/** Below this share of the peak is quiet, for `quietEnds`: about -40 dB. */
export const QUIET = 0.01;
/** Room kept before the first sound and after the last, in seconds, so an attack or a tail is not clipped. */
export const ROOM = 0.05;

const round = (seconds: number) => Math.round(seconds * 100) / 100;

/** The part of a sound that plays, in the file's seconds. */
export interface Part {
  readonly start: number;
  readonly end: number;
}
/** What plays of `sound`: its part, or all of it. */
export const partOf = (sound: { readonly length: number; readonly part?: Part | undefined }): Part => sound.part ?? { start: 0, end: sound.length };
/** Whether `part` is all of a sound `length` long. */
export const isWhole = (part: Part, length: number): boolean => part.start <= 1e-6 && part.end >= length - 1e-6;
/**
 * The part from `a` to `b` (either way round) of a sound `length` long, kept
 * within it; undefined when it is all of it (no part), or when it would be
 * shorter than SHORTEST_SOUND, which `tooShort` then says.
 */
export function setPart(length: number, a: number, b: number): { part: Part | undefined } | { tooShort: true } {
  const start = Math.max(0, Math.min(a, b, length));
  const end = Math.min(length, Math.max(a, b, 0));
  if (end - start < SHORTEST_SOUND - 1e-9) return { tooShort: true };
  return { part: isWhole({ start, end }, length) ? undefined : { start, end } };
}
/** Whether any of `mark` is in `part`: a moment within it, or a hold that reaches into it. */
export const inPart = (mark: Mark, part: Part): boolean =>
  isSpan(mark) ? mark.end > part.start + 1e-9 && mark.start < part.end - 1e-9 : mark.at >= part.start - 1e-9 && mark.at <= part.end + 1e-9;
/** The marks heard when `part` plays: moments within it, holds cut at its edges, build-ups and drags whole; in the file's time, unmoved. */
export function marksIn(marks: readonly Mark[], part: Part): Mark[] {
  const kept: Mark[] = [];
  for (const mark of marks) {
    if (!isSpan(mark)) {
      if (mark.at >= part.start - 1e-9 && mark.at <= part.end + 1e-9) kept.push(mark);
      continue;
    }
    // A build-up or a drag goes on as drawn, from wherever the part starts in it.
    if (mark.rise !== undefined || mark.path !== undefined) {
      if (inPart(mark, part)) kept.push(mark);
      continue;
    }
    const a = Math.max(mark.start, part.start);
    const b = Math.min(mark.end, part.end);
    if (b - a >= SHORTEST - 1e-9) kept.push(a === mark.start && b === mark.end ? mark : { ...mark, start: a, end: b });
  }
  return kept;
}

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
    if (b - a < SHORTEST - 1e-9) continue;
    const cut = { ...mark, start: a, end: b };
    if (mark.path !== undefined) {
      const share = (t: number) => Math.min(1, Math.max(0, (start + t - mark.start) / (mark.end - mark.start)));
      kept.push({ ...cut, path: cutPath(mark.path, share(a), share(b)) });
    } else if (mark.rise === undefined) kept.push(cut);
    else {
      const [lane] = trimLevels([{ word: mark.word, points: riseLane(mark) }], start + a, b - a);
      kept.push(withRise(cut, lane!.points.map((p) => ({ ...p, at: p.at + a }))));
    }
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
 * `within` narrowed to the sound inside its quiet ends, from the volume curve
 * of `within` alone: "silent" if it is all quiet, "none" if neither end has
 * quiet worth trimming, or if what is left would be shorter than a sound may be.
 */
export function withoutQuiet(curve: readonly number[], within: Part): Part | "silent" | "none" {
  const ends = quietEnds(curve);
  if (ends === undefined) return "silent";
  const start = round(within.start + ends.start);
  const end = Math.min(within.end, within.start + ends.end);
  if (start <= within.start + 0.01 && end >= within.end - 0.01) return "none";
  return end - start < SHORTEST_SOUND ? "none" : { start, end };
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

/** Whether a sound has any edit Clear all would take away: marks, levels, time markers or a part kept. */
export const hasEdits = (sound: { readonly marks: readonly unknown[]; readonly levels?: readonly unknown[] | undefined; readonly markers?: readonly number[] | undefined; readonly part?: Part | undefined }): boolean =>
  sound.marks.length > 0 || (sound.levels?.length ?? 0) > 0 || (sound.markers?.length ?? 0) > 0 || sound.part !== undefined;
