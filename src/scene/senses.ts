// What a formula may read of the scene as it runs, by the words a person reads
// it by: how long it has run, in seconds and in beats, how fast the beat goes, a hold, where and how long ago a tap landed, a
// finger. The nodes that work them out are data the registry gives
// (src/library/senses.ts), so no input is named here. One that is read is
// `Live`, and what reads it nodes, shared as those of any live value are.
//
// Places are in pixels, in the frame of the group that reads them, so
// `tap.x - x` is how far a copy is from the tap, across.

import type { RackWords } from "./motions.ts";
import { type Node } from "../core/index.ts";
import type { Registry } from "./entity.ts";
import { CONSTANTS } from "./formula.ts";
import { SENDS } from "./sent.ts";
import { atRest, isLive, type Emit, type Live, type Sums, type Val, type Vals } from "./live.ts";

/** The words, and what each is while nothing plays: a tap long ago, no finger, the first moment. */
export const SENSES = {
  time: 0,
  beat: 0,
  tempo: 60,
  hold: 0,
  "hold.played": 0,
  tap: 0,
  "tap.lands": 0,
  drag: 0,
  "tap.ago": 60,
  "tap.x": 0,
  "tap.y": 0,
  "finger.on": 0,
  "finger.x": 0,
  "finger.y": 0,
} as const satisfies Vals;
export type Sense = keyof typeof SENSES;
/** A hold as it is played, 0 or as strong as it is held: what a motion given `hold` hears, as how it comes up and goes is that motion's to say. */
export const PLAYED = "hold.played";
/** A tap on the one step it lands, as strong as it is: what a shape's `sends` reads as `tap`, each landing one thing sent (sent.ts). */
export const LANDS = "tap.lands";
/** Where a tap landed on the scene, whatever group reads it: what `sends` measures from. */
export const TAPPED = { x: "sense.tapped.x", y: "sense.tapped.y" } as const;
export const SENSE_WORDS = (Object.keys(SENSES) as Sense[]).filter((word) => word !== PLAYED && word !== LANDS);
/** How far a copy is from a tap or from the finger, in pixels: only what sits somewhere in a layout has one. */
export const FAR_WORDS = ["tap.far", "finger.far"] as const;
/** How near a finger is, 1 under it and 0 a `near` away, for what has a far. */
export const NEAR = "near";
/** What a formula reads that is on the entity rather than of a copy: kept among a copy's numbers under a name of its own. */
const RACK = "sense.rack:";

/** How the words are worked out: nodes by name, reading each other and the scene's inputs, and which of them each word is. */
export interface SensesDefinition {
  readonly nodes: Readonly<Record<string, Node>>;
  readonly words: Readonly<Record<Sense, string>>;
  /** How far, in pixels, a finger is felt by what reads `near`. */
  readonly near: number;
}

type Entries = Readonly<Record<string, { readonly makes: unknown }>>;

/** What a group's formulas read: the words, and the entity's motions. */
interface Read {
  readonly senses: Set<Sense>;
  readonly racks: Set<string>;
}

/** The words a group's formulas read, wherever they are written in it. */
function readIn(thing: unknown, read: Read, racks: RackWords, entries: Entries, seen: Set<string>, sends = false): void {
  const { senses: found } = read;
  if (typeof thing === "string") {
    // By its names alone: it may call the group's own functions, which are read where they are written.
    for (const name of thing.match(/[A-Za-z_][\w.]*/g) ?? []) {
      if (racks.has(name)) read.racks.add(name);
      if (name === NEAR) for (const word of ["finger.on", "finger.x", "finger.y"] as const) found.add(word);
      if (name === "hold") found.add(PLAYED);
      if (name === "tap" && sends) found.add(LANDS);
      const far = /^(tap|finger)\.far$/.exec(name)?.[1];
      for (const word of far === undefined ? [name] : [`${far}.x`, `${far}.y`]) if (Object.hasOwn(SENSES, word)) found.add(word as Sense);
    }
  } else if (typeof thing === "object" && thing !== null) {
    // What a library entry it uses reads, once.
    const { use } = thing as { readonly use?: unknown };
    if (typeof use === "string" && !seen.has(use) && Object.hasOwn(entries, use)) {
      seen.add(use);
      readIn(entries[use]!.makes, read, racks, entries, seen);
    }
    for (const [key, value] of Object.entries(thing)) if (key !== "racks" && key !== "reach") readIn(value, read, racks, entries, seen, key === SENDS);
  }
}

/**
 * The words `use` reads, live, under names of their own among a copy's numbers (`sense.time`). `root` names the group, `frame` is where
 * its path is: a place is brought into it.
 */
export function sensesOf(use: object, registry: Pick<Registry, "senses" | "entries">, frame: Vals, root: string, sums: Sums, emit: Emit, racks: RackWords = new Map()): Vals {
  const { senses, entries = {} } = registry;
  if (senses === undefined) return {};
  const reads: Read = { senses: new Set(), racks: new Set() };
  readIn(use, reads, racks, entries, new Set());
  const read = reads.senses;
  const others: Record<string, Val> = {};
  for (const word of reads.racks) {
    const from = racks.get(word)!;
    const refs = (typeof from === "string" ? [from] : from).map((x) => emit({ op: "previous", x }));
    others[`${RACK}${word}`] = { ref: refs[0] ?? emit({ op: "constant", value: 0 }), at: 0, ...(typeof from === "string" ? {} : { each: refs }) };
  }
  if (read.size === 0) return others;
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
  const out: Record<string, Val> = others;
  for (const word of ["time", "beat", "tempo", "hold", PLAYED, "tap", LANDS, "drag", "tap.ago", "finger.on"] as const) if (read.has(word)) out[`sense.${word}`] = live(word);
  if (read.has("tap.x")) [out[TAPPED.x], out[TAPPED.y]] = [live("tap.x"), live("tap.y")];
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

/**
 * Every word written in `use`, at rest, among a copy's numbers as a motion's name is: for what lays a group out by itself
 * (its guide, where its copies are) and is not told the entity's motions, which come to nothing while nobody plays.
 * They come before all else a formula reads, so only a word that nothing else is is read so.
 */
export function wordsAtRest(use: object): Vals {
  const out: Record<string, Val> = {};
  const read = (thing: unknown): void => {
    if (typeof thing === "string") for (const name of thing.match(/[A-Za-z_][\w.]*/g) ?? []) if (!Object.hasOwn(CONSTANTS, name)) out[`${RACK}${name}`] = 0;
    if (typeof thing === "object" && thing !== null) for (const one of Object.values(thing)) read(one);
  };
  read(use);
  return out;
}

/** The words at rest, for what works a formula out by itself. */
export const SENSES_AT_REST: Readonly<Record<string, number>> = SENSES;

/** The words as a formula reads them: as they are among a copy's numbers, else at rest. */
export function sensed(numbers: Vals): Vals {
  const out: Record<string, Val> = { ...SENSES };
  for (const key in numbers) if (key.startsWith(RACK)) out[key.slice(RACK.length)] = numbers[key]!;
  for (const word of [...SENSE_WORDS, PLAYED, LANDS] as const) {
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

/** How near a finger is to (`x`, `y`), felt as far as `reach`: 1 under it, 0 that far off or where there is none. */
export const nearTo = (x: Val, y: Val, scope: Vals, reach: number, sums: Sums): Val =>
  sums.multiply(sums.clamp(sums.subtract(1, sums.divide(farFrom("finger", x, y, scope, sums), reach)), 0, 1), scope["finger.on"]!);
