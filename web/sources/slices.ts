// Slices: a sound's beats as cue points (docs/loops-plan.md, "The next
// stage"; mockup docs/mockups/dj.html, 5). Each beat starts a slice that runs
// to the next beat, or to the end of the part that plays; played, a slice
// sounds that stretch with the marks in it (step 93's part, read from a mark).
//
// A slice is a source of its own, `sound:<id>#<n>`, so a pad, a loop and the
// effects start it as they start a whole sound.

import { isSpan, type Mark } from "./clip.ts";
import type { Part } from "./trim.ts";

/** Beats closer than this, in seconds, are one cue point. */
export const SLICE_NEAR = 0.02;

/** The slices of a sound: from each of its beats (moment marks) within `part` to the next, the last to the part's end. */
export function slicesOf(marks: readonly Mark[], part: Part): Part[] {
  const beats: number[] = [];
  for (const at of marks.filter((mark) => !isSpan(mark)).map((mark) => (mark as { at: number }).at).sort((a, b) => a - b)) {
    if (at < part.start - 1e-9 || at >= part.end - SLICE_NEAR) continue;
    if (beats.length === 0 || at - beats.at(-1)! >= SLICE_NEAR) beats.push(at);
  }
  return beats.map((start, i) => ({ start, end: beats[i + 1] ?? part.end }));
}

/** A slice's source name. */
export const sliceSource = (id: string, n: number) => `sound:${id}#${n}`;

/** A sound source's id and slice, if it names one: `sound:<id>` or `sound:<id>#<n>`. */
export function parseSoundSource(source: string): { id: string; slice?: number } | undefined {
  const found = /^sound:([^#]+)(?:#(\d+))?$/.exec(source);
  if (found === null) return undefined;
  return found[2] === undefined ? { id: found[1]! } : { id: found[1]!, slice: Number(found[2]) };
}
