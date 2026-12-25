// Editing a sound's marks: the clip editor's operations, pure, so they can be
// tested without a page. Each takes the marks and gives new ones, or
// undefined when the edit would make marks that `checkMarks` refuses. Edits
// keep marks apart rather than refusing where they can: a dragged edge stops
// at its neighbour (the review's S.L5).
//
// Times are kept to a hundredth of a second, the wand's step; dragged ones to
// a thousandth, as zoomed into a short sound a hundredth is a visible jump.

import { moves, rises } from "../vocabulary.ts";
import { checkMarks, isSpan, type Mark, type MomentMark, type SpanMark } from "./clip.ts";
import { ACROSS } from "./path.ts";
import { RISE } from "./rise.ts";

/** The shortest span the editor makes, in seconds. */
export const SHORTEST = 0.05;
/** A press held at least this long while recording is a span; shorter is a moment (as a touch is, live). */
export const RECORD_HOLD = 0.25;

const round = (seconds: number) => Math.round(seconds * 100) / 100;
/** `v` kept between `lo` and `hi`, to a hundredth where that stays inside: the end of a sound is rarely a round number. */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, round(Math.min(hi, Math.max(lo, v)))));
/** The same, to a thousandth: a time under a finger. */
const fine = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v * 1000) / 1000));
const valid = (marks: Mark[], length: number) => (checkMarks(marks, length).length === 0 ? marks : undefined);

/** Where a new span of `word` may lie around `at`: between its neighbours, or undefined if `at` is inside one. */
function room(marks: readonly Mark[], word: string, at: number, length: number, skip = -1): { lo: number; hi: number } | undefined {
  let lo = 0;
  let hi = length;
  for (const [i, mark] of marks.entries()) {
    if (i === skip || !isSpan(mark) || mark.word !== word) continue;
    if (mark.start <= at && at < mark.end) return undefined;
    if (mark.end <= at) lo = Math.max(lo, mark.end);
    if (mark.start > at) hi = Math.min(hi, mark.start);
  }
  return { lo, hi };
}

/** Add a moment of `word` at `at`. Refused where one of that word already is. */
export function addMoment(marks: readonly Mark[], word: string, at: number, length: number, strength = 1): Mark[] | undefined {
  const mark: MomentMark = { word, at: clamp(at, 0, length), strength };
  return valid([...marks, mark], length);
}

/** Add a span of `word` from `a` to `b` (either way round), shortened to the free room around `a`; a build-up with a new one's rise, a drag with a new one's path. */
export function addSpan(marks: readonly Mark[], word: string, a: number, b: number, length: number, strength = 1): Mark[] | undefined {
  const free = room(marks, word, a, length);
  if (free === undefined) return undefined;
  const start = fine(Math.min(a, b), free.lo, free.hi);
  const end = fine(Math.max(a, b), free.lo, free.hi);
  if (end - start < SHORTEST - 1e-9) return undefined;
  return valid([...marks, rises(word) ? { word, start, end, strength: 1, rise: RISE } : moves(word) ? { word, start, end, strength: 1, path: ACROSS } : { word, start, end, strength }], length);
}

/** Move moment `index` to `at`; refused onto another moment of its word. */
export function moveMoment(marks: readonly Mark[], index: number, at: number, length: number): Mark[] | undefined {
  const mark = marks[index];
  if (mark === undefined || isSpan(mark)) return undefined;
  return valid(marks.map((m, i) => (i === index ? { ...mark, at: fine(at, 0, length) } : m)), length);
}

/** Move one edge of span `index` to `to`, stopping at its neighbours and keeping it at least SHORTEST long. */
export function moveEdge(marks: readonly Mark[], index: number, edge: "start" | "end", to: number, length: number): Mark[] | undefined {
  const mark = marks[index];
  if (mark === undefined || !isSpan(mark)) return undefined;
  const free = room(marks, mark.word, (mark.start + mark.end) / 2, length, index)!;
  const moved: SpanMark =
    edge === "start"
      ? { ...mark, start: fine(to, free.lo, mark.end - SHORTEST) }
      : { ...mark, end: fine(to, mark.start + SHORTEST, free.hi) };
  return valid(marks.map((m, i) => (i === index ? moved : m)), length);
}

/** Change mark `index`'s times or strength, as typed. */
export function setMark(marks: readonly Mark[], index: number, changes: Partial<{ at: number; start: number; end: number; strength: number }>, length: number): Mark[] | undefined {
  const mark = marks[index];
  if (mark === undefined) return undefined;
  const rounded = Object.fromEntries(Object.entries(changes).map(([key, v]) => [key, key === "strength" ? Math.round(v * 100) / 100 : round(v)]));
  const changed = isSpan(mark)
    ? { ...mark, start: rounded.start ?? mark.start, end: rounded.end ?? mark.end, strength: rounded.strength ?? mark.strength }
    : { ...mark, at: rounded.at ?? mark.at, strength: rounded.strength ?? mark.strength };
  return valid(marks.map((m, i) => (i === index ? changed : m)), length);
}

/** How hard a new mark is: how loud the sound gets there, of its loudest (`peaks`, over all of `length`), and never too soft to see. */
export function strengthThere(peaks: readonly number[], length: number, from: number, to = from + 0.08): number {
  if (peaks.length === 0 || length <= 0) return 1;
  const at = (t: number) => Math.min(peaks.length - 1, Math.max(0, Math.floor((t / length) * peaks.length)));
  const top = Math.max(...peaks.slice(at(Math.min(from, to)), at(Math.max(from, to)) + 1));
  return Math.round(Math.min(1, Math.max(0.1, top)) * 100) / 100;
}

/** A place in the strength pane: a time, and how strong. */
export interface Stroke {
  readonly at: number;
  readonly value: number;
}

/**
 * The strengths of `word`'s marks after a finger went from `a` to `b` over
 * their pane, as velocities are drawn in a piano roll: each moment passed
 * takes the line's height there, and a span the finger is over its height.
 */
export function drawStrengths(marks: readonly Mark[], word: string, a: Stroke, b: Stroke): Mark[] {
  const [lo, hi] = a.at <= b.at ? [a, b] : [b, a];
  const kept = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
  return marks.map((mark) => {
    // A fill's are read off its own curve (web/sources/fill.ts).
    if (mark.word !== word || mark.fill !== undefined) return mark;
    if (isSpan(mark)) return mark.start <= hi.at && mark.end >= lo.at ? { ...mark, strength: kept(mark.start <= b.at && b.at <= mark.end ? b.value : a.at < b.at ? lineAt(lo, hi, mark.end) : lineAt(lo, hi, mark.start)) } : mark;
    return mark.at >= lo.at && mark.at <= hi.at ? { ...mark, strength: kept(lineAt(lo, hi, mark.at)) } : mark;
  });
}
const lineAt = (lo: Stroke, hi: Stroke, t: number) => (hi.at === lo.at ? hi.value : lo.value + ((hi.value - lo.value) * (t - lo.at)) / (hi.at - lo.at));

export function removeMark(marks: readonly Mark[], index: number): Mark[] {
  return marks.filter((_, i) => i !== index);
}

/** The marks in time order, for the list a screen reader reads and for Tab. */
export function inOrder(marks: readonly Mark[]): number[] {
  const time = (m: Mark) => (isSpan(m) ? m.start : m.at);
  return marks.map((_, i) => i).sort((a, b) => time(marks[a]!) - time(marks[b]!));
}

/**
 * A press made while recording: on the pad (its length says what it is), or
 * with a key that names its shape.
 */
export interface Press {
  readonly down: number;
  readonly up: number;
  readonly by: "pad" | "moment" | "span";
}

/** The inputs marks are made for: one moment and one span, whichever the scene defines. */
export interface MarkWords {
  readonly moment: string;
  readonly span: string;
}

/**
 * The marks a recording made. A pad press shorter than RECORD_HOLD is a hit,
 * longer a note: the recording knows how long it was, so a note does not also
 * begin with a hit, as a live touch must. Notes that overlap join; hits at the
 * same hundredth are one.
 */
export function recordedMarks(presses: readonly Press[], length: number, words: MarkWords): Mark[] {
  const hits = new Set<number>();
  const notes: { start: number; end: number }[] = [];
  for (const press of presses) {
    const down = clamp(press.down, 0, length);
    const up = clamp(press.up, 0, length);
    const note = press.by === "span" || (press.by === "pad" && up - down >= RECORD_HOLD);
    if (!note) hits.add(down);
    else if (up - down >= SHORTEST - 1e-9) notes.push({ start: down, end: up });
  }
  notes.sort((a, b) => a.start - b.start);
  const joined: { start: number; end: number }[] = [];
  for (const note of notes) {
    const last = joined.at(-1);
    if (last !== undefined && note.start <= last.end) last.end = Math.max(last.end, note.end);
    else joined.push({ ...note });
  }
  return [
    ...joined.map((n): SpanMark => ({ word: words.span, start: n.start, end: n.end, strength: 1 })),
    ...[...hits].sort((a, b) => a - b).map((at): MomentMark => ({ word: words.moment, at, strength: 1 })),
  ];
}

/** How close, in seconds, a hit found is to a tap already marked to be the same one. */
const SAME_HIT = 0.06;
/** Those of `found` that `marks` has not: a tap with none of its word by it, a hold over none of its word. */
export function unmarked(marks: readonly Mark[], found: readonly Mark[]): Mark[] {
  return found.filter((mark) => !marks.some((was) => was.word === mark.word && (isSpan(mark)
    ? isSpan(was) && was.start < mark.end && mark.start < was.end
    : !isSpan(was) && Math.abs(was.at - mark.at) < SAME_HIT)));
}
