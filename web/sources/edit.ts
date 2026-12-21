// Editing a loop by hand: the loop editor's piano roll (docs/loop-editor-plan.md,
// mockup docs/mockups/loop-editor.html). Pure: a loop in, a new loop out, its
// acts still in order of time, so it is tested as data.
//
//   editable  a loop ready to edit: every mark its own (a loop repeated to fill
//             a bar shares marks between its copies), what it was made from
//             forgotten, so ½ and ×2 work from the edit
//   hitsOf    what the editor draws and moves: a hit is the marks one press
//             made, together. A group's copies start together; a tap that
//             became a hold is a tap mark and a hold mark that starts where
//             the tap ends
//   move, stretch, remove, copy, strengthen, quantize   on a hit's marks
//
// Times are a loop's own (beats from its start); where a hit sits on the
// shared clock is `origin + at`, and the grid is the clock's, so quantize and
// snap take the loop's origin.

import type { Target } from "../acts.ts";
import type { Loop, TimedAct } from "./loop.ts";

const EPS = 1e-9;
/** A hold's shortest, in beats, when stretched. */
export const SHORTEST_HOLD = 1 / 16;
/** A hold mark that starts this close (beats) to where a tap of the same press ended is the same press. */
const SAME_PRESS = 0.25;

const wrap = (x: number, m: number) => ((x % m) + m) % m;
const sorted = (acts: TimedAct[]) => acts.sort((a, b) => a.at - b.at);
const keyOf = (target: Target, owner: string) => ("entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`);

/**
 * A loop ready to edit, every mark its own and numbered afresh, with what
 * each new mark was before (to carry a mark's trig across).
 */
export function editable(loop: Loop): { loop: Loop; was: Map<number, number | undefined> } {
  const was = new Map<number, number | undefined>();
  const open = new Map<string, number>();
  let next = 0;
  const acts = loop.acts.map((act): TimedAct => {
    const key = keyOf(act.target, act.owner);
    let mark = open.get(key);
    if (act.down && mark === undefined) {
      mark = next++;
      was.set(mark, act.mark);
      // A source played is not held: it plays out, so it has no stop to wait for.
      if ("entity" in act.target) open.set(key, mark);
    } else if (!act.down) {
      open.delete(key);
      // A stop with no start in the loop (a hold from before it began) stays as it is.
      if (mark === undefined) return act;
    }
    return { ...act, mark: mark! };
  });
  return { loop: { acts, length: loop.length, origin: loop.origin }, was };
}

/** What one press made: its marks, where it starts and ends, how strong it began. */
export interface Hit {
  readonly marks: readonly number[];
  readonly target: Target;
  readonly from: number;
  /** Where its last stop is; none for a sound, which plays out. */
  readonly to?: number;
  readonly value: number;
  /** Has a mark the person held (`holds`): its end can be stretched. */
  readonly hold: boolean;
}

interface Mark {
  readonly mark: number;
  readonly target: Target;
  readonly owner: string;
  readonly from: number;
  to?: number;
  readonly value: number;
}

function marksIn(loop: Loop): Mark[] {
  const marks = new Map<number, Mark>();
  for (const act of loop.acts) {
    if (act.mark === undefined) continue;
    const it = marks.get(act.mark);
    if (it === undefined) {
      if (act.down) marks.set(act.mark, { mark: act.mark, target: act.target, owner: act.owner, from: act.at, value: act.value ?? 1 });
    } else if (!act.down) it.to = act.at;
  }
  return [...marks.values()].sort((a, b) => a.from - b.from || a.mark - b.mark);
}

/** The hits of an editable loop, in order of time. `holds` says which targets are held (a span), not tapped. */
export function hitsOf(loop: Loop, holds: (target: Target) => boolean): Hit[] {
  type Building = { marks: number[]; target: Target; owner: string; from: number; to?: number; value: number; hold: boolean };
  const hits: Building[] = [];
  for (const m of marksIn(loop)) {
    const held = holds(m.target);
    const into = [...hits].reverse().find((h) =>
      h.owner === m.owner &&
      // A group's copies, together.
      (Math.abs(h.from - m.from) < EPS ||
        // A tap that became a hold: the hold starts where the tap ended.
        (held && !h.hold && h.to !== undefined && Math.abs(m.from - h.to) <= SAME_PRESS)));
    if (into === undefined) {
      hits.push({ marks: [m.mark], target: m.target, owner: m.owner, from: m.from, ...(m.to !== undefined ? { to: m.to } : {}), value: m.value, hold: held });
      continue;
    }
    into.marks.push(m.mark);
    if (m.to !== undefined) into.to = Math.max(into.to ?? m.to, m.to);
    if (held && !into.hold) {
      into.hold = true;
      into.target = m.target;
    }
  }
  return hits.map(({ owner: _owner, ...hit }) => hit);
}

const within = (marks: readonly number[]) => {
  const set = new Set(marks);
  return (act: TimedAct) => act.mark !== undefined && set.has(act.mark);
};

/**
 * A hit moved `by` beats: its start wraps round the loop, and the rest of it
 * follows. A stop that would pass the loop's end is let go at the end, and a
 * change of strength past it goes, so a hold never runs past its loop.
 */
export function move(loop: Loop, marks: readonly number[], by: number): Loop {
  const mine = within(marks);
  const starts = loop.acts.filter((a) => mine(a) && a.down).map((a) => a.at);
  if (starts.length === 0) return loop;
  const from = Math.min(...starts);
  const shift = wrap(from + by, loop.length) - from;
  const acts: TimedAct[] = [];
  for (const act of loop.acts) {
    if (!mine(act)) {
      acts.push(act);
      continue;
    }
    const at = act.at + shift;
    if (act.down && at >= loop.length - EPS) continue;
    acts.push({ ...act, at: Math.min(at, loop.length) });
  }
  return { ...loop, acts: sorted(acts) };
}

/** A hit's held marks let go at `to` (beats from the loop's start), between a little after they start and the loop's end. */
export function stretch(loop: Loop, marks: readonly number[], to: number, holds: (target: Target) => boolean): Loop {
  const mine = within(marks);
  const starts = new Map<number, number>();
  for (const act of loop.acts) if (mine(act) && act.down && !starts.has(act.mark!)) starts.set(act.mark!, act.at);
  const acts = loop.acts
    .map((act) => {
      if (!mine(act) || act.down || !holds(act.target)) return act;
      return { ...act, at: Math.min(loop.length, Math.max(starts.get(act.mark!)! + SHORTEST_HOLD, to)) };
    })
    // A change of strength after its own stop goes.
    .filter((act, _, all) => !(mine(act) && act.down && all.some((s) => !s.down && s.mark === act.mark && s.at < act.at - EPS)));
  return { ...loop, acts: sorted(acts) };
}

export function remove(loop: Loop, marks: readonly number[]): Loop {
  const mine = within(marks);
  return { ...loop, acts: loop.acts.filter((act) => !mine(act)) };
}

/** A copy of a hit, starting at `at` (wrapped round the loop), under new marks: the loop and the copy's marks. */
export function copy(loop: Loop, marks: readonly number[], at: number): { loop: Loop; marks: number[] } {
  const mine = within(marks);
  const ours = loop.acts.filter(mine);
  if (ours.length === 0) return { loop, marks: [] };
  let next = Math.max(-1, ...loop.acts.map((a) => a.mark ?? -1)) + 1;
  const renamed = new Map<number, number>();
  for (const act of ours) if (!renamed.has(act.mark!)) renamed.set(act.mark!, next++);
  const fresh = ours.map((act) => ({ ...act, mark: renamed.get(act.mark!)! }));
  const from = Math.min(...ours.filter((a) => a.down).map((a) => a.at));
  const added = [...renamed.values()];
  const withCopy: Loop = { ...loop, acts: sorted([...loop.acts, ...fresh]) };
  return { loop: move(withCopy, added, at - from), marks: added };
}

/** A hit's strength: its first start's value, `value`; its changes of strength keep their share of it. */
export function strengthen(loop: Loop, marks: readonly number[], value: number): Loop {
  const mine = within(marks);
  const first = loop.acts.find((a) => mine(a) && a.down);
  if (first === undefined) return loop;
  const was = first.value ?? 1;
  const clamp = (v: number) => Math.min(1, Math.max(0.05, v));
  return { ...loop, acts: loop.acts.map((act) => (mine(act) && act.down ? { ...act, value: clamp(was > EPS ? ((act.value ?? 1) / was) * value : value) } : act)) };
}

/** Where `at` (a loop's time) lands on the clock's grid of `step` beats, in the loop's time. */
export const snapped = (loop: Loop, at: number, step: number): number => (step > 0 ? Math.round((loop.origin + at) / step) * step - loop.origin : at);

/**
 * Hits moved toward the clock's grid of `step` beats by `amount` (0 to 1): 1
 * onto it, ½ halfway, so the feel can stay.
 */
export function quantize(loop: Loop, hits: readonly Hit[], step: number, amount: number): Loop {
  let out = loop;
  for (const hit of hits) {
    const by = (snapped(loop, hit.from, step) - hit.from) * amount;
    if (Math.abs(by) > EPS) out = move(out, hit.marks, by);
  }
  return out;
}

/** The loop later on the clock by `by` beats: every hit moves together, nothing wraps. */
export const slide = (loop: Loop, by: number): Loop => ({ ...loop, origin: loop.origin + by });
