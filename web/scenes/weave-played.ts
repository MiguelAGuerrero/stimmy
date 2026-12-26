// Weave played: a minute of it written down as a hand's gestures
// (web/performed.ts, docs/visual-grammar.md), to hear and see how far its two
// instruments go. One finger, and nothing a person could not do.
//
//   a tune     ripples stay where they are, and threads go from note to note
//              over them: alike, an octave, a fifth, a third, and home
//   chords     more ripples come, and the three move a
//              step or stay, home, away, further, and home
//   their tone the first comes to a star, the threads to a net, and all three
//              are struck in turn
//   home       softened again, one after another they come to the same spacing

import type { Gesture, Performance } from "../performed.ts";
import { NEW } from "./weave.ts";

/** Seconds a beat. */
const BEAT = 0.75;
/** Where each is from the start: the first ripples, the threads, and the second ripples: far enough apart that each ripples draw a figure of their own with the threads. */
const [FIRST, THREADS, SECOND] = [[-65, -165], [-20, 235], [75, 25]] as const;
type Point = readonly [number, number];

function written(): Gesture[] {
  const out: Gesture[] = [];
  /** How far apart each one's lines are, by its heart, as shares of what they are when new. */
  const gaps = new Map<Point, number>();
  /** `sounds`: the beat it lands on, or, `lands`, the one it lifts on, as threads sound then. */
  const add = (sounds: number, lifts: boolean, lasts: number, rest: Omit<Gesture, "at" | "lasts">) => out.push({ at: sounds * BEAT - (lifts ? lasts : 0), lasts, ...rest });
  const tap = (beat: number, at: Point, hard = 0.7, lifts = false) => add(beat, lifts, 0.1, { from: at, hard });
  const tapLines = (beat: number, heart: Point, side: 1 | -1, hard: number, lifts = false) => tap(beat, [heart[0] + side * 60, heart[1]], hard, lifts);
  /** To a note, `ratio` times as high as a new one's, pulled out or in on one side of its heart. */
  const tune = (beat: number, heart: Point, ratio: number, side: 1 | -1, hard = 0.7) => {
    const [was, gap] = [gaps.get(heart) ?? 1, 1 / ratio];
    const took = Math.min(100, (110 * was) / gap);
    gaps.set(heart, gap);
    add(beat, heart === THREADS, 0.6, { from: [heart[0] + side * took, heart[1]], to: [heart[0] + (side * took * gap) / was, heart[1]], hard });
  };
  const turn = (beat: number, heart: Point, by: number, side: 1 | -1, hard = 0.7) => add(beat, heart === THREADS, 1.4, { from: [heart[0] + side * 80, heart[1]], round: { of: heart, by }, hard });

  // A tune.
  tap(1, FIRST);
  add(4, true, 0.7, { from: THREADS, to: [THREADS[0] + 96, THREADS[1]], hard: 0.7 });
  for (const [beat, ratio] of [[8, 2], [10, 3 / 2], [12, 5 / 4], [14, 4 / 3], [16, 3 / 2], [18, 5 / 4], [19, 9 / 8], [20, 1]] as const) tune(beat, THREADS, ratio, 1);

  // Chords: C, F, G and home, each part a step away or where it was.
  tap(24, SECOND);
  tune(26, SECOND, 5 / 4, -1);
  tune(29, THREADS, 3 / 2, 1);
  tune(32, SECOND, 4 / 3, -1);
  tune(34, THREADS, 5 / 3, 1);
  tune(37, FIRST, 15 / 16, 1);
  tune(38, SECOND, 9 / 8, -1);
  tune(40, THREADS, 3 / 2, 1);
  tune(43, FIRST, 1, 1);
  tune(44, SECOND, 5 / 4, -1);
  tune(46, THREADS, 2, 1);

  // Their tone, and all three in turn.
  turn(48, FIRST, 100, 1);
  turn(52, THREADS, 95, 1);
  for (let k = 0; k < 16; k++) {
    const [heart, side] = [[FIRST, 1], [SECOND, -1], [THREADS, 1], [SECOND, -1]][k % 4] as [Point, 1 | -1];
    tapLines(54 + k / 2, heart, side, 0.45 + 0.03 * k, heart === THREADS);
  }

  // Home.
  turn(64, THREADS, -110, 1);
  turn(65, FIRST, -110, 1, 0.5);
  tune(69, THREADS, 3 / 2, 1);
  tune(72, THREADS, 1, 1);
  tune(74, SECOND, 1, -1);
  add(77, false, 3, { from: [FIRST[0] - 60, FIRST[1]], hard: 0.6 });
  return out.sort((a, b) => a.at - b.at);
}

export const WEAVE_PLAYED: Performance = { on: "patterns", gestures: written() };
