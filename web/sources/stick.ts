// The stick under the scene in Play (web/ui/stick.ts; docs/loops-plan.md, "The
// stick"): where a thumb on it is, read as what it gives to all that is played
// meanwhile. Pure.
//
//   up      a generator that runs while something is held: a roll, faster the
//           further
//   aside   one that runs after what is played: an echo, the same to either
//           side, its echoes further apart the further
//           up and aside at once give both
//   down    the last beats played, kept as a loop: more the further
//   out     past its rim: what sounds now is left going by itself
//
// A direction holds a row of generators (./generate.ts), nearest first, and
// nothing here knows which: another generator is another row.

import type { Given } from "./fx.ts";
import { echoGenerator, rollGenerator, type Generator } from "./generate.ts";

export interface Direction {
  readonly name: string;
  /** What it gives, from the least pushed to the most. */
  readonly generators: readonly Generator[];
}

/** How strong each echo is of the one before. */
const FADE = 0.6;
export const UP: Direction = { name: "Roll", generators: [1 / 2, 1 / 3, 1 / 4, 1 / 6, 1 / 8].map(rollGenerator) };
export const ASIDE: Direction = { name: "Echo", generators: [1 / 4, 1 / 2, 3 / 4, 1].map((gap) => echoGenerator(gap, FADE)) };
/** Beats kept, from the least pulled to the most. */
export const KEEPS = [1, 2, 4, 8] as const;

/** Of the stick's radius: how far a thumb goes before it gives anything, and past where it leaves what sounds going. */
export const DEAD = 0.24;
export const OUT = 1.4;

export interface StickAt {
  readonly given?: Given;
  readonly keep?: number;
  readonly out: boolean;
}

/** `list`'s one for `share` of the way from DEAD to the rim. */
const along = <T>(list: readonly T[], push: number): T => list[Math.round(Math.min(1, Math.max(0, (push - DEAD) / (1 - DEAD))) * (list.length - 1))]!;

/** What a thumb gives, `x` to the right of where it landed and `y` below it, in the stick's radii. */
export function readStick(x: number, y: number): StickAt {
  if (y > DEAD && y > Math.abs(x)) return { keep: along(KEEPS, y), out: false };
  const held = -y > DEAD ? along(UP.generators, -y) : undefined;
  const after = Math.abs(x) > DEAD ? along(ASIDE.generators, Math.abs(x)) : undefined;
  if (held === undefined && after === undefined) return { out: false };
  return { given: { ...(held === undefined ? {} : { held }), ...(after === undefined ? {} : { after }) }, out: Math.hypot(x, y) > OUT };
}
