// A fill: many events of one kind made from one stretch of a sound, so a run
// of beats is described once rather than placed by hand
// (docs/mockups/fill-spans.html, step 220). People see it as a span.
//
// One rule for every attribute: it is the same for every event, or read off a
// curve across the fill at the event's start. The curves are a level lane's
// points, each `at` a share of the way along, so they stretch with it.
//
//   when       steps of even length, quickening or slowing by a curve, or on
//              the sound's own hits; stretched, it keeps its spacing (more
//              events) or its count (further apart)
//   how strong a curve
//   how long   one size for all, a share of each gap, or a curve of shares:
//              never past the next event
//   a rise     a build-up's: one shape inside each, as high as it is strong
//
// The events are ordinary marks, each saying which fill made it (`fill`), so
// whatever plays, draws or counts marks knows nothing of fills. They are made
// again whenever the fill changes (`withFill`). Pure.

import { eventOf, rises } from "../vocabulary.ts";
import { checkMarks, isSpan, type Mark, type SpanMark } from "./clip.ts";
import { curveOf, ease, levelAt, WOBBLE, type Curve, type LevelPoint } from "./levels.ts";
import { SHORTEST } from "./marks.ts";
import { RISE } from "./rise.ts";

/** How a fill's steps are spread: evenly, at the pace a curve climbs, or on the sound's hits. */
export type Spacing = "linear" | "in" | "out" | "smooth" | "hits";
export type Size = "same" | "gap" | "curve";
/** The curves a fill has points for. */
export type Shaped = "strength" | "sizes";

export interface Fill {
  readonly id: number;
  readonly word: string;
  /** In the sound's seconds. */
  readonly start: number;
  readonly end: number;
  readonly spacing: Spacing;
  /** What stays when it is stretched. */
  readonly keep: "spacing" | "count";
  /** Seconds between events (on average, where the spacing is a curve), while the spacing is kept. */
  readonly every: number;
  /** How many events, while the count is kept. */
  readonly count: number;
  /** Where the sound hits, all of it, once it has been listened to. */
  readonly hits?: readonly number[];
  readonly strength: readonly LevelPoint[];
  readonly size: Size;
  /** How much of its room an event takes, 0 to 1: of the tightest gap for one size, of its own for `gap`. */
  readonly share: number;
  /** That share as a curve, for `curve`. */
  readonly sizes: readonly LevelPoint[];
  /** The shape inside each build-up. */
  readonly rise: Curve;
}

/** The most events one makes, and the shortest it may be. */
export const MOST = 200;
/** The closest two moments may be. */
const CLOSEST = 0.02;
/** No event is too soft to see, nor so short it has no length. */
const SOFTEST = 0.05;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fine = (t: number) => Math.round(t * 1000) / 1000;
const line = (a: number, b: number): LevelPoint[] => [{ at: 0, value: a, curve: "linear" }, { at: 1, value: b }];

/** Whether events of `word` can be made by a fill: those with a strength or a rise. */
export const fillable = (word: string): boolean => eventOf(word)?.attributes.some((a) => a === "strength" || a === "rise") ?? false;

/** A new fill of `word`: a run half a beat apart that grows, fitted to its gaps. */
export const newFill = (id: number, word: string, start: number, end: number, period: number): Fill => ({
  id, word, start, end, spacing: "linear", keep: "spacing", every: period / 2, count: 8, strength: line(0.25, 1), size: "gap", share: 0.8, sizes: line(0.25, 1), rise: "in",
});

/** `mark` cut into steps: a fill as long, as strong, or with its rise as the curve across them. */
export function fillFrom(id: number, mark: SpanMark, period: number): Fill {
  const made = newFill(id, mark.word, mark.start, mark.end, period);
  return { ...made, strength: mark.rise ?? line(mark.strength, mark.strength) };
}

/** A build-ups' fill left whole: one, its curve the rise. */
export const wholeOf = (fill: Fill): SpanMark => ({ word: fill.word, start: fill.start, end: fill.end, strength: 1, rise: fill.strength.length > 0 ? fill.strength : RISE });

/** When `curve` is `p` of the way along: steps go at the pace it climbs. */
function whenAt(curve: Curve, p: number): number {
  if (p <= 0 || p >= 1) return clamp(p, 0, 1);
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (ease(curve, m) < p) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** Each step's room: when it comes, and when the next does. */
export function stepsOf(fill: Fill): [number, number][] {
  const long = fill.end - fill.start;
  const least = eventOf(fill.word)?.kind === "continuous" ? SHORTEST : CLOSEST;
  let rooms: [number, number][];
  if (fill.spacing === "hits") {
    const at = (fill.hits ?? []).filter((t) => t >= fill.start - 1e-6 && t < fill.end - 1e-6);
    rooms = at.map((t, i) => [t, at[i + 1] ?? fill.end]);
  } else {
    const most = clamp(Math.floor(long / least + 1e-6), 1, MOST);
    const every = Math.max(fill.every, long / most);
    const even = fill.spacing === "linear";
    // Evenly, the last may be cut short by the end; a sliver of a step is none.
    const n = clamp(fill.keep === "count" ? Math.round(fill.count) : even ? Math.ceil(long / every - 0.02) : Math.round(long / every), 1, most);
    const step = fill.keep === "count" ? long / n : every;
    const when = (k: number) => (even ? Math.min(fill.end, fill.start + k * step) : fill.start + long * whenAt(fill.spacing as Curve, k / n));
    rooms = Array.from({ length: n }, (_, k) => [when(k), when(k + 1)]);
  }
  return rooms.map(([a, b]): [number, number] => [fine(a), fine(b)]).filter(([a, b]) => b - a >= least - 1e-9 || (rooms.length === 1 && b > a));
}

const at = (points: readonly LevelPoint[], u: number) => clamp(levelAt(points, u) ?? 1, 0, 1);

/** The events a fill makes, in order: marks that name it. */
export function fillMarks(fill: Fill): Mark[] {
  const rooms = stepsOf(fill);
  const gaps = rooms.map(([a, b]) => b - a);
  // The end may cut the last even step short: the others' size is not made smaller for it.
  const tight = Math.min(...(fill.spacing === "linear" && gaps.length > 1 ? gaps.slice(0, -1) : gaps));
  return rooms.map(([from, next]): Mark => {
    const u = (from - fill.start) / (fill.end - fill.start);
    const strength = Math.round(Math.max(SOFTEST, at(fill.strength, u)) * 100) / 100;
    if (eventOf(fill.word)?.kind !== "continuous") return { word: fill.word, at: from, strength, fill: fill.id };
    const long = fill.size === "same" ? tight * fill.share : (next - from) * (fill.size === "gap" ? fill.share : at(fill.sizes, u));
    const span = { word: fill.word, start: from, end: Math.min(next, fine(from + Math.max(SHORTEST, long))), fill: fill.id };
    if (!rises(fill.word)) return { ...span, strength };
    // How strong a build-up is, is how high it rises.
    const first: LevelPoint = { at: 0, value: 0, curve: fill.rise, ...(fill.rise === "wobble" ? { wobble: { ...WOBBLE, depth: WOBBLE.depth * strength } } : {}) };
    return { ...span, strength: 1, rise: [first, { at: 1, value: strength }] };
  });
}

/** The room `fill` has: from the fill of its kind before it to the one after. */
export function roomOf(fills: readonly Fill[], fill: Pick<Fill, "id" | "word" | "start" | "end">, length: number): { lo: number; hi: number } {
  const middle = (fill.start + fill.end) / 2;
  let [lo, hi] = [0, length];
  for (const other of fills) {
    if (other.id === fill.id || other.word !== fill.word) continue;
    if ((other.start + other.end) / 2 <= middle) lo = Math.max(lo, other.end);
    else hi = Math.min(hi, other.start);
  }
  return { lo, hi };
}

/** `marks` without the events of its kind that `fill` is laid over: it takes the place of those marked by hand or found. */
export const laidOver = (marks: readonly Mark[], fill: Fill): Mark[] =>
  marks.filter((m) => m.word !== fill.word || m.fill !== undefined || (isSpan(m) ? m.end <= fill.start || m.start >= fill.end : m.at < fill.start || m.at > fill.end));

/**
 * `marks` with those of `fill` made again; a moment placed by hand keeps its
 * time, and the fill gives none there. Undefined where it makes none, or they
 * cannot be played.
 */
export function withFill(marks: readonly Mark[], fill: Fill, length: number): Mark[] | undefined {
  const others = marks.filter((mark) => mark.fill !== fill.id);
  const taken = new Set(others.flatMap((m) => (!isSpan(m) && m.word === fill.word ? [m.at] : [])));
  const made = fillMarks(fill).filter((m) => isSpan(m) || !taken.has(m.at));
  if (made.length === 0) return undefined;
  const all = [...others, ...made];
  return checkMarks(all, length).length === 0 ? all : undefined;
}

/** `fills` with `fill` in place of the one it was, or added. */
export const putFill = (fills: readonly Fill[], fill: Fill): Fill[] => (fills.some((f) => f.id === fill.id) ? fills.map((f) => (f.id === fill.id ? fill : f)) : [...fills, fill]);

/** A sound's fills: those that still have events. Marks cleared or found anew take theirs with them. */
export const fillsOf = (sound: { readonly marks: readonly Mark[]; readonly fills?: readonly Fill[] | undefined }): readonly Fill[] =>
  (sound.fills ?? []).filter((fill) => sound.marks.some((mark) => mark.fill === fill.id));

/** `marks` with those of the fills in `which` on their own from now on, to be moved one by one. */
export function apart(marks: readonly Mark[], which: (id: number) => boolean): Mark[] {
  return marks.map((mark) => {
    if (mark.fill === undefined || !which(mark.fill)) return mark;
    const { fill: _, ...own } = mark;
    return own;
  });
}
/** What is left of `was`: a fill that lost some of its events and not others is broken apart, as it could not make them again. */
export function whatIsLeft(was: readonly Mark[], left: readonly Mark[]): Mark[] {
  const count = (marks: readonly Mark[], id: number) => marks.filter((m) => m.fill === id).length;
  const ids = [...new Set(left.flatMap((m) => (m.fill === undefined ? [] : [m.fill])))];
  const cut = new Set(ids.filter((id) => count(left, id) !== count(was, id)));
  return cut.size === 0 ? [...left] : apart(left, (id) => cut.has(id));
}

/** The fills of a sound cut to the `length` seconds from `start`, with its marks (already cut): one cut through is broken apart, the rest move with the sound. */
export function trimFills(fills: readonly Fill[], marks: readonly Mark[], start: number, length: number): { fills: Fill[]; marks: Mark[] } {
  let out = [...marks];
  const kept: Fill[] = [];
  for (const fill of fills) {
    const moved: Fill = { ...fill, start: fine(fill.start - start), end: fine(fill.end - start), ...(fill.hits === undefined ? {} : { hits: fill.hits.map((t) => fine(t - start)) }) };
    const again = moved.start >= 0 && moved.end <= length ? withFill(out, moved, length) : undefined;
    if (again === undefined) out = apart(out, (id) => id === fill.id);
    else {
      out = again;
      kept.push(moved);
    }
  }
  return { fills: kept, marks: out };
}

/** `fill` keeping its spacing or its count when stretched, from what it has now. */
export function keeping(fill: Fill, keep: Fill["keep"]): Fill {
  if (keep === fill.keep) return fill;
  const n = stepsOf(fill).length;
  return keep === "count" ? { ...fill, keep, count: n } : { ...fill, keep, every: (fill.end - fill.start) / fill.count };
}

/** The spacings to step through, in beats. */
export const EVERY: readonly (readonly [beats: number, name: string])[] = [[1 / 8, "⅛"], [1 / 6, "⅙"], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [3 / 4, "¾"], [1, "1"], [2, "2"], [4, "4"]];
/** More events (1) or fewer (-1): one, or the next spacing on the beat. */
export function denser(fill: Fill, by: 1 | -1, period: number): Fill {
  if (fill.keep === "count") return { ...fill, count: clamp(fill.count + by, 1, MOST) };
  const all = EVERY.map(([beats]) => beats * period);
  const every = by > 0 ? all.filter((e) => e < fill.every - 1e-3).at(-1) : all.find((e) => e > fill.every + 1e-3);
  return every === undefined ? fill : { ...fill, every };
}
/** How far apart, as read: in beats where it falls on them. */
export function everyText(every: number, period: number): string {
  const on = EVERY.find(([beats]) => Math.abs(beats * period - every) < 1e-3);
  return on === undefined ? `${every.toFixed(2)} s` : `${on[1]} beat${on[0] > 1 ? "s" : ""}`;
}

/** `points` the other way round: what rose falls. */
export function flipped(points: readonly LevelPoint[]): LevelPoint[] {
  const back: Partial<Record<Curve, Curve>> = { in: "out", out: "in" };
  const last = points.length - 1;
  return points.map((_, i) => {
    const p = points[last - i]!;
    const over = points[last - i - 1];
    const curve = over === undefined ? undefined : curveOf(over);
    return { at: 1 - p.at, value: p.value, ...(curve === undefined ? {} : { curve: back[curve] ?? curve }), ...(over?.wobble === undefined ? {} : { wobble: over.wobble }) };
  });
}
