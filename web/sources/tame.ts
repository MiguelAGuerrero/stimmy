// Taming loud parts (docs/mockups/even-out.html, screen 3): where a part of a
// sound sticks out well above the rest of it (rain with a thunder clap), that
// part alone is brought down by a smooth dip, so the whole can then be lifted
// toward the set without the part leaping out. Nothing else changes: the
// quiet parts are never raised (their noise is not either), and the dip
// ramps in and out over about a tenth of a second, heard as the part being calmer,
// not as a jump.
//
// A sound's start, until it first settles to its body, is never tamed: a
// chime's ring or a knock's decay is louder at first by nature. A later part
// must be louder than that start too: hits repeated (a knock, knock, knock)
// are the sound, not a part of it sticking out.
//
// The dip is a few points in the file's seconds, each a level in dB (0 or
// below), straight lines between them and 0 outside them: kept with the
// sound, applied to its audio as it plays, the file never rewritten.
//
// Pure, like the loudness it is found from.

import { ABSOLUTE_GATE, amplitude, blockSquares, lufsOf } from "./loudness.ts";

/** A point of a dip: `at` seconds into the file, `db` how far down (0 or less). */
export interface DipPoint {
  readonly at: number;
  readonly db: number;
}

/** How a dip is found: a part `above` dB louder than the sound's body is brought down by `amount` (0 to 1) of what it is over. */
export interface Tame {
  readonly above: number;
  readonly amount: number;
}
/** The settings a sound is first tamed with. */
export const TAME: Tame = { above: 6, amount: 0.75 };
/** Each setting's range and step, for the sliders and for checking. */
export const TAME_RANGE: Readonly<Record<keyof Tame, { min: number; max: number; step: number }>> = {
  above: { min: 3, max: 15, step: 0.5 },
  amount: { min: 0, max: 1, step: 0.05 },
};
/** The shortest sound worth taming, in seconds: in a shorter one, its loud part is the sound. */
export const LONG_ENOUGH = 1;
/** The deepest a dip goes, in dB: a calmer part, never a hole. */
export const DEEPEST = -18;

/**
 * The block a level is taken over, and how often, in seconds: shorter than
 * loudness's 400 ms, so a dip starts close to its part rather than ducking
 * what comes before it.
 */
const BLOCK = 0.1;
const HOP = 0.025;
/** How far a dip is held either side of where the part is over, and smoothed, in seconds: its ramps, about a tenth of a second. */
const HOLD = 0.075;
const SMOOTH = 0.05;
/** Within this of its body, in dB, a sound has settled: a part louder after that sticks out. */
const SETTLED = 3;
/** Shallower than this, in dB, is no dip. */
const FLAT = 0.3;
/** A point is dropped where the line through its neighbours is within this, in dB. */
const CLOSE = 0.25;

const round = (v: number, to: number) => Math.round(v / to) * to + 0;
const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return sorted.length % 2 === 1 ? sorted[Math.floor(half)]! : (sorted[half - 1]! + sorted[half]!) / 2;
};

/**
 * The dip that tames `channels` (at `rate`, starting `offset` seconds into
 * the file): where its short-term loudness (100 ms blocks every 25 ms) is more
 * than `above` dB over its body (the median of its audible blocks), down by
 * `amount` of the excess, at most DEEPEST; held and smoothed so it ramps.
 * Empty when nothing sticks out, or the sound is shorter than LONG_ENOUGH.
 */
export function findDip(channels: readonly Float32Array[], rate: number, tame: Tame = TAME, offset = 0): DipPoint[] {
  const length = channels[0]?.length ?? 0;
  if (length < LONG_ENOUGH * rate) return [];
  const levels = blockSquares(channels, rate, BLOCK, HOP).map(lufsOf);
  const audible = levels.filter((level) => level > ABSOLUTE_GATE);
  if (audible.length < 4) return [];
  const body = median(audible);
  const above = Math.min(TAME_RANGE.above.max, Math.max(TAME_RANGE.above.min, tame.above));
  const amount = Math.min(1, Math.max(0, tame.amount));
  // A part sticks out of a body: what comes before the sound first settles to it
  // is its attack and decay (a chime's ring, a knock), its character, never tamed.
  const settled = levels.findIndex((level) => level > ABSOLUTE_GATE && level <= body + SETTLED);
  // And a part is loud only beside the sound's own start: a knock's later
  // knocks, as loud as its first, are the sound, not parts sticking out of it.
  const start = Math.max(body, ...levels.slice(0, Math.max(0, settled)));
  const raw = levels.map((level, i) => (i > settled && level > ABSOLUTE_GATE ? Math.max(DEEPEST, -Math.max(0, level - start - above) * amount) : 0));
  // Held: each block takes the deepest within HOLD of it, so the dip covers the part's edges.
  const hold = Math.round(HOLD / HOP);
  const held = raw.map((_, i) => Math.min(...raw.slice(Math.max(0, i - hold), i + hold + 1)));
  // Smoothed: each the average within SMOOTH of it, so it ramps.
  const smooth = Math.round(SMOOTH / HOP);
  const dip = held.map((_, i) => {
    const near = held.slice(Math.max(0, i - smooth), i + smooth + 1);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  });
  if (!dip.some((v) => v < -FLAT)) return [];
  // A block's level belongs to its middle.
  const end = length / rate;
  const timeOf = (i: number) => Math.min(end, i * HOP + BLOCK / 2);
  // Points where it dips, and a 0 either side of each stretch.
  const points: DipPoint[] = [];
  dip.forEach((v, i) => {
    const dips = (j: number) => (dip[j] ?? 0) < -0.05;
    if (dips(i) || dips(i - 1) || dips(i + 1)) points.push({ at: round(offset + timeOf(i), 0.01), db: dips(i) ? round(v, 0.1) : 0 });
  });
  return thin(points);
}

/** `points` with those the line through their neighbours already gives dropped, and no two at the same time. */
function thin(points: readonly DipPoint[]): DipPoint[] {
  const kept: DipPoint[] = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (last !== undefined && p.at <= last.at) continue;
    kept.push(p);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 1; i < kept.length - 1; i++) {
      const [a, b, c] = [kept[i - 1]!, kept[i]!, kept[i + 1]!];
      const line = a.db + ((c.db - a.db) * (b.at - a.at)) / (c.at - a.at);
      if (Math.abs(line - b.db) <= CLOSE) {
        kept.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return kept;
}

/** How far down the dip is at `t` seconds, in dB: 0 before its first point and after its last. */
export function dipAt(points: readonly DipPoint[], t: number): number {
  if (points.length === 0 || t <= points[0]!.at || t >= points.at(-1)!.at) {
    if (points.length === 1 && t === points[0]!.at) return points[0]!.db;
    return 0;
  }
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    if (t <= b.at) return a.db + ((b.db - a.db) * (t - a.at)) / (b.at - a.at);
  }
  return 0;
}

/** Each stretch the dip brings down, in seconds, and how far down it goes at most. */
export function partsOf(points: readonly DipPoint[]): { start: number; end: number; deepest: number }[] {
  const parts: { start: number; end: number; deepest: number }[] = [];
  let open: { start: number; deepest: number } | undefined;
  points.forEach((p, i) => {
    if (p.db < 0) {
      // A stretch starts where its ramp does: the 0 before it, if any.
      if (open === undefined) open = { start: points[i - 1]?.at ?? p.at, deepest: p.db };
      else open.deepest = Math.min(open.deepest, p.db);
    } else if (open !== undefined) {
      parts.push({ ...open, end: p.at });
      open = undefined;
    }
  });
  if (open !== undefined) parts.push({ ...open, end: points.at(-1)!.at });
  return parts;
}

/** `channels` (starting `offset` seconds into the file, at `rate`) with the dip applied, as new arrays. */
export function applyDip(channels: readonly Float32Array[], rate: number, points: readonly DipPoint[], offset = 0): Float32Array[] {
  if (points.length === 0) return channels.map((channel) => channel.slice());
  const length = channels[0]?.length ?? 0;
  const gains = new Float32Array(length);
  for (let i = 0; i < length; i++) gains[i] = amplitude(dipAt(points, offset + i / rate));
  return channels.map((channel) => channel.map((v, i) => v * gains[i]!));
}

/**
 * The dip of a sound cut to `start` + `length` seconds, shifted so the kept
 * part starts at 0 (Apply in the clip editor): what lay outside goes, and a
 * stretch crossing an edge is cut at it, at its level there.
 */
export function trimDip(points: readonly DipPoint[], start: number, length: number): DipPoint[] {
  if (points.length === 0) return [];
  const end = start + length;
  const inside = points.filter((p) => p.at > start && p.at < end).map((p) => ({ at: round(p.at - start, 0.01), db: p.db }));
  const first = dipAt(points, start), last = dipAt(points, end);
  const out = [...(first < 0 ? [{ at: 0, db: round(first, 0.1) }] : []), ...inside, ...(last < 0 ? [{ at: round(length, 0.01), db: round(last, 0.1) }] : [])];
  return out.some((p) => p.db < 0) ? thin(out) : [];
}

/** A dip read back from storage, made safe: points with finite times and levels, in order, no deeper than DEEPEST. Undefined if none. */
export function checkDip(value: unknown): DipPoint[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const points = value
    .filter((p): p is DipPoint => typeof p === "object" && p !== null && Number.isFinite((p as DipPoint).at) && Number.isFinite((p as DipPoint).db))
    .map((p) => ({ at: Math.max(0, p.at), db: Math.max(DEEPEST, Math.min(0, p.db)) }))
    .sort((a, b) => a.at - b.at);
  return points.some((p) => p.db < 0) ? thin(points) : undefined;
}
