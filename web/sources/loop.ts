// A loop: the person's acts, recorded with their times and played back over
// and over as a source of its own (docs/loops-plan.md). Pure: times are given,
// never read from a clock, so it is tested as data.
//
//   record   a hold given again while down changes its strength, and is kept
//            as it came; the first act starts the recording at 0, so a loop never begins
//            with silence; acts by loops are never recorded
//   close    the loop's length runs to the moment it is closed. A stop with no
//            start in the recording is dropped; a hold still down is let go
//            at the loop's end. Aligned (`Align`), every act is placed on
//            the shared clock by the caller's rule (the adaptive grid,
//            web/sources/tempo.ts), and the length rounds to whole beats
//   play     each step gives the acts whose time it passes, wrapping at the
//            end, in step with the shared clock where the loop began (its
//            origin); a muted loop keeps its time and gives nothing.
//
// Times are on the caller's clock, in any unit: the looper gives beats, so a
// loop follows the tempo. What a loop
//            holds is its own, under its own owner, and is let go of when it
//            is muted or removed

import { isLoopOwner, LOOP_OWNER, type Act, type Target } from "../acts.ts";

/** An act at a time from the loop's start. */
export interface TimedAct extends Act {
  readonly at: number;
}
// An act keeps its value, so a soft act replays soft.

/** The shortest loop: a close straight after the first act still gives a loop that breathes. */
export const SHORTEST_LOOP = 0.25;

export interface Recording {
  /** When the first act came, on the caller's clock; none yet: waiting. */
  start?: number;
  readonly acts: TimedAct[];
}

export interface Loop {
  /** In order of time. */
  readonly acts: readonly TimedAct[];
  readonly length: number;
  /** Where the loop's 0 is on the shared clock: playing keeps it there. */
  readonly origin: number;
  /** Aligned: the grid each of its beats chose, by its beat from 0. */
  readonly grids?: ReadonlyMap<number, string>;
}

/**
 * How to align a recording: `place` moves times on the shared clock (those
 * marked as votes are a tap's start, a change of strength or a release are
 * not) and may say which grid each beat chose; lengths are whole `beat`s.
 */
export interface Align {
  readonly place: (times: readonly number[], votes: readonly boolean[]) => { times: number[]; grids?: ReadonlyMap<number, string> };
  readonly beat: number;
}

/** `x` modulo `m`, never negative. */
const wrap = (x: number, m: number) => ((x % m) + m) % m;

/** A loop playing: where it is, whether it is muted, and what it holds now. */
export interface LoopPlay {
  readonly loop: Loop;
  /** This loop's owner prefix, such as "loop 2 ". */
  readonly owner: string;
  position: number;
  muted: boolean;
  /** Holds it has started and not let go, by target and owner. */
  readonly held: Map<string, Act>;
}

const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

export function startRecording(): Recording {
  return { acts: [] };
}

/** Keep an act done at `now` (seconds, the caller's clock). A loop's own acts are not kept. */
export function record(recording: Recording, act: Act, now: number): void {
  if (isLoopOwner(act.owner)) return;
  // Waiting: a stop is not a beginning (a finger lifting that was down before).
  if (recording.start === undefined && !act.down) return;
  recording.start ??= now;
  recording.acts.push({ ...act, at: now - recording.start });
}

/** Close a recording at `now`: a loop, or nothing if no act was recorded. Aligned by `align`, if given. */
export function close(recording: Recording, now: number, align?: Align): Loop | undefined {
  if (recording.start === undefined || recording.acts.length === 0) return undefined;
  const start = recording.start;
  // The acts kept: a stop needs its start; given again while down is a change of strength.
  const kept: { act: TimedAct; votes: boolean; startedAt?: number }[] = [];
  const down = new Map<string, number>();
  for (const act of recording.acts) {
    const key = keyOf(act.target, act.owner);
    if (act.down) {
      const again = down.has(key);
      if (!again) down.set(key, kept.length);
      kept.push({ act, votes: !again });
    } else if (down.has(key)) {
      kept.push({ act, votes: false, startedAt: down.get(key)! });
      down.delete(key);
    }
  }
  // Where each lands on the shared clock.
  const placed = align?.place(kept.map((k) => start + k.act.at), kept.map((k) => k.votes));
  const at = (i: number) => placed?.times[i] ?? start + kept[i]!.act.at;
  const origin = at(0);
  const length = align === undefined
    ? Math.max(now - start, SHORTEST_LOOP)
    : Math.max(align.beat, Math.round((now - origin) / align.beat) * align.beat);
  // Within the loop: one played after a length rounded down comes round to its start.
  const within = (t: number) => (align === undefined ? t - origin : wrap(t - origin, length));
  const acts: TimedAct[] = kept.map((k, i) => {
    // A stop never comes before its own start, wherever the two landed.
    const t = k.startedAt === undefined ? at(i) : Math.max(at(i), at(k.startedAt));
    return { ...k.act, at: within(t) };
  });
  // A hold still down is let go at the end. A source started plays out: it is
  // not stopped, as a finger lifting from a pad does not stop its sound.
  for (const i of down.values()) if ("entity" in kept[i]!.act.target) acts.push({ ...kept[i]!.act, down: false, at: length });
  // In order of time; acts that land together keep the order they came in (a tap's start before its stop).
  acts.sort((a, b) => a.at - b.at);
  if (placed?.grids === undefined) return { acts, length, origin };
  // Each grid by the loop's own beat.
  const grids = new Map<number, string>();
  for (const [beat, grid] of placed.grids) grids.set(Math.round(wrap(beat - origin, length)) % Math.max(1, Math.round(length)), grid);
  return { acts, length, origin, grids };
}

/**
 * Start playing a loop as loop number `n`, at `now` on the shared clock: where
 * the clock says it is, counted from its origin. Closed at once, unaligned,
 * that is its beginning.
 */
export function play(loop: Loop, n: number, now = loop.origin): LoopPlay {
  return { loop, owner: `${LOOP_OWNER}${n} `, position: wrap(now - loop.origin, loop.length), muted: false, held: new Map() };
}

/** The act as this loop does it: under its own owner, so it never cancels a finger's hold or another loop's. */
const as = (play: LoopPlay, act: Act): Act => ({ ...act, owner: play.owner + act.owner });

function track(play: LoopPlay, act: Act): void {
  if (!("entity" in act.target)) return;
  const key = keyOf(act.target, act.owner);
  if (act.down) play.held.set(key, act);
  else play.held.delete(key);
}

/**
 * Move a loop on by `dt` seconds: the acts it does, in order. An act at the
 * start of the stretch counts; one at its end waits for the next. The holds
 * let go at the very end of the loop come before it wraps.
 */
export function advance(play: LoopPlay, dt: number): Act[] {
  const { acts, length } = play.loop;
  const from = play.position;
  let to = from + dt;
  const due: Act[] = [];
  const take = (a: number, b: number, end: boolean) => {
    for (const act of acts) if (act.at >= a && (act.at < b || (end && act.at <= b))) due.push(as(play, act));
  };
  if (to < length) {
    take(from, to, false);
  } else {
    // Several passes in one stretch are not expected (a step is far shorter than a loop); one wrap is taken.
    take(from, length, true);
    to = (to - length) % length;
    take(0, to, false);
  }
  play.position = to;
  if (play.muted) return [];
  for (const act of due) track(play, act);
  return due;
}

/** Let go of everything a loop holds: for muting it, or removing it. */
export function letGo(play: LoopPlay): Act[] {
  const acts = [...play.held.values()].map((act) => ({ ...act, down: false }));
  play.held.clear();
  return acts;
}

/** Where a recording's acts fall, as marks for a ring: each start, with its stop if it has one, as fractions of `length`. */
export function marksOf(acts: readonly TimedAct[], length: number): { target: Target; from: number; to?: number }[] {
  const marks: { target: Target; from: number; to?: number }[] = [];
  const open = new Map<string, { target: Target; from: number; to?: number }>();
  const f = (at: number) => (length > 0 ? Math.min(at / length, 1) : 0);
  for (const act of acts) {
    const key = keyOf(act.target, act.owner);
    // Given again while down is a change of strength, not a new mark.
    if (act.down && open.has(key)) continue;
    if (act.down) {
      const mark = { target: act.target, from: f(act.at) };
      marks.push(mark);
      open.set(key, mark);
    } else {
      const mark = open.get(key);
      if (mark !== undefined) mark.to = f(act.at);
      open.delete(key);
    }
  }
  return marks;
}
