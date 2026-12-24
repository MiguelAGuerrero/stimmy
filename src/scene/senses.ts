// What a formula may read of the scene as it runs, by the words a person reads
// it by: how long it has run, a hold, where and how long ago a tap landed, a
// finger. The nodes that work them out are data the registry gives
// (src/library/senses.ts), so no input is named here. One that is read is
// `Live`, and what reads it nodes, shared as those of any live value are.
//
// Places are in pixels, in the frame of the group that reads them, so
// `tap.x - x` is how far a copy is from the tap, across.

import { type Node } from "../core/index.ts";
import { namesIn } from "./formula.ts";
import { atRest, isLive, type Emit, type Live, type Sums, type Val, type Vals } from "./live.ts";

/** The words, and what each is while nothing plays: a tap long ago, no finger, the first moment. */
export const SENSES = {
  time: 0,
  hold: 0,
  "tap.ago": 60,
  "tap.x": 0,
  "tap.y": 0,
  "finger.on": 0,
  "finger.x": 0,
  "finger.y": 0,
} as const satisfies Vals;
export type Sense = keyof typeof SENSES;
export const SENSE_WORDS = Object.keys(SENSES) as Sense[];
/** How far a copy is from a tap or from the finger, in pixels: only what sits somewhere in a layout has one. */
export const FAR_WORDS = ["tap.far", "finger.far"] as const;

/** How the words are worked out: nodes by name, reading each other and the scene's inputs, and which of them each word is. */
export interface SensesDefinition {
  readonly nodes: Readonly<Record<string, Node>>;
  readonly words: Readonly<Record<Sense, string>>;
}

type Entries = Readonly<Record<string, { readonly makes: unknown }>>;

/** The words a group's formulas read, wherever they are written in it. */
function readIn(thing: unknown, found: Set<Sense>, entries: Entries, seen: Set<string>): void {
  if (typeof thing === "string") {
    if (!/\b(time|hold|tap|finger)\b/.test(thing)) return;
    let names: readonly string[];
    try {
      names = namesIn(thing);
    } catch {
      return;
    }
    for (const name of names) {
      const far = /^(tap|finger)\.far$/.exec(name)?.[1];
      for (const word of far === undefined ? [name] : [`${far}.x`, `${far}.y`]) if (Object.hasOwn(SENSES, word)) found.add(word as Sense);
    }
  } else if (typeof thing === "object" && thing !== null) {
    // What a library entry it uses reads, once.
    const { use } = thing as { readonly use?: unknown };
    if (typeof use === "string" && !seen.has(use) && Object.hasOwn(entries, use)) {
      seen.add(use);
      readIn(entries[use]!.makes, found, entries, seen);
    }
    for (const [key, value] of Object.entries(thing)) if (key !== "racks" && key !== "reach") readIn(value, found, entries, seen);
  }
}

/**
 * The words `use` reads, live, under names of their own among a copy's numbers (`sense.time`). `root` names the group, `frame` is where
 * its path is: a place is brought into it.
 */
export function sensesOf(use: object, { senses, entries = {} }: { readonly senses?: SensesDefinition; readonly entries?: Entries }, frame: Vals, root: string, sums: Sums, emit: Emit): Vals {
  if (senses === undefined) return {};
  const read = new Set<Sense>();
  readIn(use, read, entries, new Set());
  if (read.size === 0) return {};
  const made = new Map<string, string>();
  // A node's name is known before it is written: a sum reads itself, a step ago.
  const write = (name: string): string => {
    const had = made.get(name);
    if (had !== undefined) return had;
    const id = `~${root}/sense ${name}`;
    made.set(name, id);
    const node = Object.fromEntries(Object.entries(senses.nodes[name]!).map(([key, value]) => [key, key !== "op" && typeof value === "string" && Object.hasOwn(senses.nodes, value) ? write(value) : value])) as unknown as Node;
    return emit(node, id);
  };
  const live = (word: Sense): Live => ({ ref: write(senses.words[word]), at: SENSES[word] });
  const out: Record<string, Val> = {};
  for (const word of ["time", "hold", "tap.ago", "finger.on"] as const) if (read.has(word)) out[`sense.${word}`] = live(word);
  for (const what of ["tap", "finger"] as const) {
    if (!read.has(`${what}.x`) && !read.has(`${what}.y`)) continue;
    const { x = 0, y = 0, angle = 0, scale = 1 } = frame;
    const [dx, dy] = [sums.subtract(live(`${what}.x`), x), sums.subtract(live(`${what}.y`), y)];
    const turn = sums.multiply(angle, Math.PI / 180);
    const [cos, sin] = [sums.maths("cos", turn), sums.maths("sin", turn)];
    // A group shrunk to nothing is nowhere: never divided by 0.
    const by = isLive(scale) ? sums.max(scale, 1e-3) : scale === 0 ? 1e-3 : scale;
    const put = (word: Sense, value: Val) => (out[`sense.${word}`] = isLive(value) ? { ref: value.ref, at: SENSES[word] } : atRest(value));
    put(`${what}.x`, sums.divide(sums.add(sums.multiply(dx, cos), sums.multiply(dy, sin)), by));
    put(`${what}.y`, sums.divide(sums.subtract(sums.multiply(dy, cos), sums.multiply(dx, sin)), by));
  }
  return out;
}

/** The words at rest, for what works a formula out by itself. */
export const SENSES_AT_REST: Readonly<Record<string, number>> = SENSES;

/** The words as a formula reads them: as they are among a copy's numbers, else at rest. */
export function sensed(numbers: Vals): Vals {
  const out: Record<string, Val> = { ...SENSES };
  for (const word of SENSE_WORDS) {
    const live = numbers[`sense.${word}`];
    if (live !== undefined) out[word] = live;
  }
  return out;
}

/** How far (`x`, `y`) is from where `what` is, in a scope that knows it. */
export function farFrom(what: "tap" | "finger", x: Val, y: Val, scope: Vals, sums: Sums): Val {
  const square = (value: Val): Val => sums.multiply(value, value);
  return sums.maths("sqrt", sums.add(square(sums.subtract(scope[`${what}.x`]!, x)), square(sums.subtract(scope[`${what}.y`]!, y))));
}
