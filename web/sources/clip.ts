// A clip: a sound's marks, in the vocabulary's words, and what they give at
// each moment of playback. Pure: the page reads the playhead from the audio
// clock and asks what the stretch since the last frame gave.
//
//   a moment mark   a word at a time, with a strength: given once, in the
//                   frame whose stretch of playback holds its time
//   a span mark     a word from a start to an end, with a strength: given
//                   while the playhead is inside it. Its end is its release.
//                   One with a rise (a build-up) gives its value along it;
//                   one with a path (a drag), where it is and how fast too
//
// A release is always seen: in a frame whose stretch holds a span's end, that
// word gives 0, even if another span of it starts at the same moment. So two
// notes that touch read as two, and a response that acts on the release (the
// circle's spring) sees each one.

import { eventOf, givenBy, has, wordOf } from "../vocabulary.ts";
import { dragAt, pathProblem, type PathPoint } from "./path.ts";
import { levelAt, type LevelPoint } from "./levels.ts";

export interface MomentMark {
  readonly word: string;
  readonly at: number;
  readonly strength: number;
  /** The fill that made it, if one did (web/sources/fill.ts). */
  readonly fill?: number;
}

export interface SpanMark {
  readonly word: string;
  readonly start: number;
  readonly end: number;
  readonly strength: number;
  /** The fill that made it, if one did (web/sources/fill.ts). */
  readonly fill?: number;
  /** How its value goes, each point's `at` a share of the way from start to end, so it stretches with the span. A build-up's; none: even throughout. */
  readonly rise?: readonly LevelPoint[];
  /** Where it goes. A drag's; none: it stays where it is. */
  readonly path?: readonly PathPoint[];
}

export type Mark = MomentMark | SpanMark;

export const isSpan = (mark: Mark): mark is SpanMark => "start" in mark;

/**
 * The reasons `marks` cannot be played, or none: each mark's word must be in
 * the vocabulary with the matching shape, its times inside the clip of
 * `length` seconds, its strength from 0 to 1; spans of one word may not
 * overlap, nor moments of one word share a time.
 */
export function checkMarks(marks: readonly Mark[], length: number): string[] {
  const problems: string[] = [];
  for (const mark of marks) {
    const word = wordOf(mark.word);
    const shape = isSpan(mark) ? "span" : "moment";
    if (word === undefined) problems.push(`${mark.word} is not a word of the vocabulary`);
    else if ((eventOf(mark.word)?.kind === "continuous") !== isSpan(mark) || eventOf(mark.word) === undefined) problems.push(`${mark.word} is a ${word.shape}, not a ${shape}`);
    if (!(mark.strength >= 0 && mark.strength <= 1)) problems.push(`${mark.word}'s strength must be from 0 to 1`);
    const [from, to] = isSpan(mark) ? [mark.start, mark.end] : [mark.at, mark.at];
    if (!(from >= 0 && to <= length && from <= to)) problems.push(`${mark.word} at ${from}–${to} s is outside the clip`);
    const rise = isSpan(mark) ? mark.rise : undefined;
    if (has(mark.word, "rise") !== (rise !== undefined)) problems.push(`${mark.word} ${rise === undefined ? "needs a" : "has no"} rise`);
    if (rise !== undefined && (rise.length === 0 || rise.some((p, i) => !(p.at >= (rise[i - 1]?.at ?? 0) && p.at <= 1 && p.value >= 0 && p.value <= 1)))) problems.push(`${mark.word}'s rise must be points in order, from 0 to 1`);
    const path = isSpan(mark) ? mark.path : undefined;
    if (has(mark.word, "path") !== (path !== undefined)) problems.push(`${mark.word} ${path === undefined ? "needs a" : "has no"} path`);
    const wrong = path === undefined ? undefined : pathProblem(path);
    if (wrong !== undefined) problems.push(`${mark.word}'s path ${wrong}`);
    if (isSpan(mark) && !(mark.end > mark.start)) problems.push(`${mark.word} must end after it starts`);
  }
  const spans = marks.filter(isSpan).sort((a, b) => a.start - b.start);
  spans.forEach((a, i) => {
    const b = spans.slice(i + 1).find((s) => s.word === a.word);
    if (b !== undefined && b.start < a.end) problems.push(`two ${a.word}s overlap at ${b.start} s`);
  });
  const moments = marks.filter((m): m is MomentMark => !isSpan(m));
  moments.forEach((a, i) => {
    if (moments.slice(i + 1).some((b) => b.word === a.word && b.at === a.at)) problems.push(`two ${a.word}s at ${a.at} s`);
  });
  return problems;
}

/** What a span gives at `t`, inside it: its strength, or its rise there (a wobble's swing kept within 0 and 1). */
export function spanValue(mark: SpanMark, t: number): number {
  if (mark.rise === undefined) return mark.strength;
  return mark.strength * Math.min(1, Math.max(0, levelAt(mark.rise, (t - mark.start) / (mark.end - mark.start)) ?? 0));
}

/**
 * What `marks` give for the stretch of playback after `from` up to `to`, in
 * seconds from the clip's start: each word marked, with its value. Starting
 * to play, `from` is -Infinity, so a moment at 0 is given.
 */
export function clipInputs(marks: readonly Mark[], from: number, to: number): Record<string, number> {
  const values: Record<string, number> = {};
  const released = new Set<string>();
  for (const mark of marks) {
    for (const word of givenBy(mark.word)) values[word] ??= 0;
    if (isSpan(mark) && mark.end > from && mark.end <= to) released.add(mark.word);
  }
  for (const mark of marks) {
    const on = isSpan(mark) ? mark.start <= to && to < mark.end && !released.has(mark.word) : mark.at > from && mark.at <= to;
    if (on) values[mark.word] = Math.max(values[mark.word]!, isSpan(mark) ? spanValue(mark, to) : mark.strength);
    const names = on && isSpan(mark) && mark.path !== undefined ? wordOf(mark.word)?.path : undefined;
    if (names !== undefined) {
      const { x, y, speed } = dragAt(mark as SpanMark, to);
      Object.assign(values, { [names.across]: x, [names.up]: y, [names.speed]: speed });
    }
  }
  return values;
}

/**
 * Follow one sound's plays from frame to frame, and say what its marks give
 * each frame. Pass the play (any object that is new each time the sound
 * starts) and its position, or undefined while it is not playing.
 *
 * A play that starts partway (`from`, in seconds) gives nothing marked
 * before that point.
 *
 * A play that starts while another was going gives one frame of 0 for every
 * word first, so a held note is seen to let go before the sound starts again.
 *
 * Each moment is given at most once a play: a beat already heard and then
 * dragged ahead of the playhead is not given again (47.L5). Moments are known
 * by their place in `marks`, which a move keeps; where marks are added or
 * removed, by the mark itself.
 */
export function followClip(): (marks: readonly Mark[], play: object | undefined, position: number, from?: number) => Record<string, number> | undefined {
  let current: object | undefined;
  let last = -Infinity;
  /** The moments given in this play, by index into `seen`. */
  let given = new Set<number>();
  let seen: readonly Mark[] = [];
  return (marks, play, position, from = 0) => {
    if (play === undefined) {
      current = undefined;
      return undefined;
    }
    if (play !== current) {
      const restart = current !== undefined;
      current = play;
      given = new Set();
      // A play from partway gives only what is heard: what lies before its start
      // is not given, but a moment right at its start is.
      last = from > 0 ? from - 1e-6 : -Infinity;
      if (restart) return Object.fromEntries(marks.flatMap((mark) => givenBy(mark.word)).map((word) => [word, 0]));
    }
    if (marks !== seen && marks.length !== seen.length) {
      const old = new Set([...given].map((i) => seen[i]));
      given = new Set(marks.flatMap((mark, i) => (old.has(mark) ? [i] : [])));
    }
    seen = marks;
    const values = clipInputs(marks.map((mark, i) => (given.has(i) ? { ...mark, strength: 0 } : mark)), last, position);
    marks.forEach((mark, i) => {
      if (!isSpan(mark) && mark.at > last && mark.at <= position) given.add(i);
    });
    last = position;
    return values;
  };
}
