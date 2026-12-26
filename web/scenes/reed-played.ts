// Reed played: Beethoven's Ode to Joy, its first two lines, by a finger that
// only presses, slides and lifts (web/performed.ts). Its notes are nearly all
// a step apart and its two lines nearly alike, so what a step and a repeat
// look like can be seen by what is heard.

import type { Gesture, Performance } from "../performed.ts";
import { EACH, NOTES } from "./reed.ts";

/** Seconds a beat. */
export const BEAT = 0.55;
/** Which note, counted up from the lowest, and for how many beats. */
type Note = readonly [note: number, beats: number];
const line = (end: readonly Note[]): Note[] => [...[2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2].map((note) => [note, 1] as const), ...end];
const TUNE: readonly Note[] = [...line([[2, 1.5], [1, 0.5], [1, 2]]), ...line([[1, 1.5], [0, 0.5], [0, 2]])];
/** How much of its time a note sounds. */
const SOUNDS = 0.72;

function gestures(): Gesture[] {
  let beat = 2;
  return TUNE.map(([note, beats]) => {
    const at = beat * BEAT;
    beat += beats;
    return { at, lasts: beats * BEAT * SOUNDS, from: [90, EACH * ((NOTES - 1) / 2 - note)], hard: 0.7 };
  });
}
export const REED_PLAYED: Performance = { on: "reed", gestures: gestures() };
