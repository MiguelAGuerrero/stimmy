// A loop: the person's acts, recorded with their times and played back over
// and over as a source of its own (docs/loops-plan.md). Pure: times are given,
// never read from a clock, so it is tested as data.
//
//   record   a hold given again while down changes its strength, and is kept
//            as it came; the first act starts the recording at 0, so a loop never begins
//            with silence; acts by loops are never recorded
//   close    the loop's length runs to the moment it is closed. A stop with no
//            start in the recording is dropped; a hold still down is let go
//            at the loop's end
//   play     each step gives the acts whose time it passes, wrapping at the
//            end; a muted loop keeps its time and gives nothing. What a loop
//            holds is its own, under its own owner, and is let go of when it
//            is muted or removed

import { isLoopOwner, LOOP_OWNER, type Act, type Target } from "../acts.ts";

/** An act at a time: seconds from the loop's start. */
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
  readonly acts: readonly TimedAct[];
  /** Seconds. */
  readonly length: number;
}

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

/** Close a recording at `now`: a loop, or nothing if no act was recorded. */
export function close(recording: Recording, now: number): Loop | undefined {
  if (recording.start === undefined || recording.acts.length === 0) return undefined;
  const length = Math.max(now - recording.start, SHORTEST_LOOP);
  const acts: TimedAct[] = [];
  const down = new Map<string, TimedAct>();
  for (const act of recording.acts) {
    const key = keyOf(act.target, act.owner);
    if (act.down) {
      down.set(key, act);
      acts.push(act);
    } else if (down.delete(key)) {
      acts.push(act);
    }
  }
  // A hold still down is let go at the end. A source started plays out: it is
  // not stopped, as a finger lifting from a pad does not stop its sound.
  for (const act of down.values()) if ("entity" in act.target) acts.push({ ...act, down: false, at: length });
  return { acts, length };
}

/** Start playing a loop as loop number `n`, from its beginning. */
export function play(loop: Loop, n: number): LoopPlay {
  return { loop, owner: `${LOOP_OWNER}${n} `, position: 0, muted: false, held: new Map() };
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
