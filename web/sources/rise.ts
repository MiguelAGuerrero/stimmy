// A build-up: a continuous event with a start, an end and a rise between them
// (docs/mockups/control-pane.html, step 214). It is kept as a span mark whose
// `rise` is points a share of the way along, and edited as a level lane's
// points are, in the sound's seconds: `riseLane` gives those, `withRise` keeps
// them. Until step 214 it was a level drawn over the whole sound; `asBuildUps`
// brings those forward, giving the same values.

import { rises } from "../vocabulary.ts";
import type { Mark, SpanMark } from "./clip.ts";
import type { LevelLane, LevelPoint } from "./levels.ts";
import { SHORTEST } from "./marks.ts";

/** A new build-up's rise: from nothing to all of it, gathering. */
export const RISE: readonly LevelPoint[] = [
  { at: 0, value: 0, curve: "in" },
  { at: 1, value: 1 },
];

/** Each mark's rise in the sound's seconds, kept, so the same mark gives the same points. */
const lanes = new WeakMap<SpanMark, readonly LevelPoint[]>();

/** `mark`'s rise as a lane's points, in the sound's seconds. */
export function riseLane(mark: SpanMark): readonly LevelPoint[] {
  let points = lanes.get(mark);
  if (points === undefined) {
    points = (mark.rise ?? []).map((p) => ({ ...p, at: mark.start + p.at * (mark.end - mark.start) }));
    lanes.set(mark, points);
  }
  return points;
}

/** `mark` with `points`, in the sound's seconds, as its rise, kept within it; with none, a new build-up's. */
export function withRise(mark: SpanMark, points: readonly LevelPoint[]): SpanMark {
  if (points.length === 0) return { ...mark, rise: RISE };
  const inside = points.every((p) => p.at >= mark.start && p.at <= mark.end);
  const next = { ...mark, rise: points.map((p) => ({ ...p, at: Math.min(1, Math.max(0, (p.at - mark.start) / (mark.end - mark.start))) })) };
  if (inside) lanes.set(next, points);
  return next;
}

/**
 * A sound's build-ups drawn as lanes, as events: each from where its line
 * leaves nothing to where it is back at it, or the sound's own ends, as a
 * lane holds its first and last values. Undefined where it has none.
 */
export function asBuildUps(sound: { readonly marks: readonly Mark[]; readonly levels?: readonly LevelLane[] | undefined; readonly length: number }): { marks: readonly Mark[]; levels: readonly LevelLane[] } | undefined {
  const old = (sound.levels ?? []).filter((lane) => rises(lane.word));
  if (old.length === 0) return undefined;
  const made = old.flatMap(({ word, points }): SpanMark[] => {
    const [first, last] = [points[0], points.at(-1)];
    if (first === undefined || last === undefined || sound.marks.some((mark) => mark.word === word)) return [];
    if (points.every((p) => p.value === 0 && p.curve !== "wobble")) return [];
    let start = first.value === 0 ? first.at : 0;
    let end = last.value === 0 ? last.at : sound.length;
    if (end - start < SHORTEST) [start, end] = [0, sound.length];
    return [withRise({ word, start, end, strength: 1 }, points)];
  });
  return { marks: [...sound.marks, ...made], levels: sound.levels!.filter((lane) => !rises(lane.word)) };
}
