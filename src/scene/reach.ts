// Reach: which of a group's copies hear an input, and when
// (docs/mockups/who-and-order.html, docs/stack-plan.md).
//
// A group (an arrangement) may say, for each input it hears, *who* answers it
// and in what *order*. Each copy then hears the input for itself: not at all
// if it is not picked, else later by its place in the order. What a copy does
// with what it hears is its motions' business: they play as they would
// for the whole group, one of each a copy, and cannot tell they were picked
// or delayed. A lighting console's phase spread over a selection.
//
// Who and order are formulas of the copy's numbers and of the touch, given or
// from the library. They are worked out once, as a touch lands; from then the
// touch's values are kept, a step each, and each copy reads them as they were.
//
// Or, as a layout gives its slots anything (given.ts), by curves along where
// they are: `delay`, the seconds each waits, and `strength`, how much of the
// input it hears, none for one that does not answer. Each says over the old.
//
//   the copy    x y (where it is as the touch lands), i n t u hash, and `far`, how far
//               the farthest copy is from the middle
//   the touch   tx ty (where it landed: the middle if nowhere), `tap` (how
//               many came before it) and `nearest` (the copy it is nearest)

import type { Link, Property } from "../core/index.ts";
import { evaluate, hash, type Formula, type Scope } from "./formula.ts";
import { mergeBy, type Shape } from "./inputs.ts";
import { checkGiven, givenEach, type Given } from "./given.ts";
import type { EntryUse } from "./arrange.ts";
import type { Registry } from "./entity.ts";
import type { Chart, Charted } from "./chart.ts";
import type { Touching } from "./touched.ts";

/** How one input reaches a group's copies. */
export interface Reach {
  /** The copies that hear it: a `who` or `select` entry's use, or a formula that is not 0 for them. All if absent. */
  readonly who?: Formula | EntryUse;
  /** When each hears it, 0 for the first to 1 for the last: an `order` entry's use, or a formula. Together if absent. */
  readonly order?: Formula | EntryUse;
  /** Seconds from the first to the last. */
  readonly over?: number;
  /** Seconds each copy waits, in place of `order` and `over`. */
  readonly delay?: Given;
  /** How much of the input each copy hears, 0 to 1, in place of `who`. */
  readonly strength?: Given;
}

/** What an `order` entry makes. */
export interface OrderMade {
  readonly order: Formula;
}

/** Seconds from first to last, unless a reach says. */
export const REACH_OVER = 0.8;
/** The longest a copy may wait, in seconds: how much of an input is kept. */
const LONGEST = 10;
/** What a delay and a strength may be. */
export const DELAY = { min: 0, max: LONGEST } as const;
export const STRENGTH = { min: 0, max: 1 } as const;
/** The most touches travelling through a group at once, for one input: past it the oldest is let go. */
const TOUCHES = 16;

/** One input's reach through one group, as an expanded definition keeps it. */
export interface Reached {
  readonly arrangement: string;
  readonly input: string;
  /** What each copy hears it as, when not by its own name (a chart's, src/scene/chart.ts). */
  readonly as?: string;
  readonly reach: Reach;
  /** The group's path: a touch is worked out in its frame. */
  readonly path: string;
  /** Each copy's numbers at rest. */
  readonly copies: readonly Scope[];
  /** What each copy is called, where they are the instances of a component inside copies of others (`Arrangement.instances`). */
  readonly names?: readonly string[];
}

/** Whether a reach says anything of who answers or when: one that does not is as none, its copies playing as the group. */
export const says = (reach: Reach): boolean => reach.who !== undefined || reach.order !== undefined || reach.delay !== undefined || reach.strength !== undefined;

/** A motion played a copy at a time: which copies' inputs it hears, and where each of its moves goes. */
export interface Spread {
  readonly copies: number;
  /** For one only some copies play (`BehaviourUse.slots`): whether each does. */
  readonly plays?: readonly boolean[];
  /** Each input that reaches the copies on their own, and what copy `i` hears it as (`heardBy`). */
  readonly inputs: readonly string[];
  readonly arrangement: string;
  /** The properties each copy has for itself: a move of one goes to each copy's (`ownOf`). */
  readonly own: ReadonlySet<string>;
  /** The knob each copy has a number of its own for (`ExpressionDefinition.each`). */
  readonly each?: string;
  /** Where each copy is at rest, in the frame of the group's path. */
  readonly at: readonly { readonly x: number; readonly y: number }[];
  /** For a component's instances: what each is called, and the path they are placed in. */
  readonly names?: readonly string[];
  readonly path?: string;
}

/** What reaches add to a definition when it is expanded: made afresh each time, never kept. */
export interface ReachedParts {
  readonly inputs: readonly Reached[];
  /** By rack: the groups whose copies each play it for themselves. */
  readonly racks: Readonly<Record<string, readonly Spread[]>>;
  /** Each copy's own version of what they move, and the links that start it from the group's. */
  readonly properties: Readonly<Record<string, Property>>;
  readonly links: readonly Link[];
  /** The layouts whose slots' looks follow the touch (touched.ts). */
  readonly touching: readonly Touching[];
  /** The groups whose copies have states, or read each other. */
  readonly charted?: readonly Charted[];
  /** The states their components brought, by the path that has them (component.ts). */
  readonly charts?: Readonly<Record<string, Chart>>;
}

/** What copy `i` (from 0) of `arrangement` hears `input` as. */
export const heardBy = (arrangement: string, i: number, input: string): string => `~${arrangement}/${i + 1}/${input}`;
/** Copy `i`'s own version of the property `ref`. */
export const ownOf = (arrangement: string, i: number, ref: string): string => `~${arrangement}/${i + 1}/${ref}`;

/**
 * What copy `i` of `arrangement` has where `text` names a thing all its copies hold: its component there
 * ("level of voice row › bell (each)" is "level of voice row 2 bell" for the second), or a property of that.
 * Undefined where it names none. Of a group of several inside a copy, the first of them. `names` are the copies'
 * own, for a component's instances.
 */
export function thingOf(text: string, arrangement: string, i: number, names?: readonly string[]): string | undefined {
  const at = text.indexOf(`${arrangement} › `);
  const end = text.indexOf(" (each)");
  if (end < 0 || at < 0 || (at > 0 && text[at - 1] !== " ")) return undefined;
  if (names !== undefined) return `${text.slice(0, at)}${[names[i], ...text.slice(at + arrangement.length + 3, end).split(" › ")].join(" 1 ")}${text.slice(end + " (each)".length)}`;
  const [group, ...inner] = text.slice(at, end).split(" › ");
  return `${text.slice(0, at)}${group} ${i + 1} ${inner.join(" 1 ")}${text.slice(end + " (each)".length)}`;
}
/** Whether it is one heard, rather than a property. */
export const isThing = (text: string, arrangement: string): boolean => text.endsWith(" (each)") && thingOf(text, arrangement, 0) !== undefined;

/** A `who` or an `order` as a formula, and its knobs. */
function meant(what: Formula | EntryUse, registry: Registry): { readonly formula: Formula; readonly knobs: Scope } {
  if (typeof what !== "object") return { formula: what, knobs: {} };
  const entry = Object.hasOwn(registry.entries ?? {}, what.use) ? registry.entries![what.use]! : undefined;
  if (entry === undefined) throw new Error(`no library entry is called "${what.use}"`);
  const makes = entry.makes as { readonly where?: Formula; readonly order?: Formula; readonly set?: unknown };
  const formula = makes.order ?? (makes.set === undefined ? makes.where : undefined);
  if (formula === undefined) throw new Error(`"${what.use}" says neither who answers nor in what order`);
  const knobs: Record<string, number> = {};
  for (const [knob, spec] of Object.entries(entry.knobs ?? {})) knobs[knob] = Math.min(spec.max, Math.max(spec.min, Number(what.knobs?.[knob] ?? spec.default)));
  return { formula, knobs };
}

/** Where a touch landed, in the frame of the group's path; `tap`, how many came before. */
export interface Landed {
  readonly x: number;
  readonly y: number;
  readonly tap: number;
}

/**
 * When each copy hears a touch, in seconds after the first that does; -1 for
 * one that does not. So a lone copy answers at once, wherever it is.
 */
export function waitsOf(reach: Reach, copies: readonly Scope[], landed: Landed, registry: Registry): number[] {
  return hearsOf(reach, copies, landed, registry).waits;
}

/** The same, and how much of the touch each copy hears, 0 to 1. */
export function hearsOf(reach: Reach, copies: readonly Scope[], landed: Landed, registry: Registry): { readonly waits: number[]; readonly strengths: number[] } {
  const spots = copies.map((copy) => ({ x: copy.x!, y: copy.y!, u: copy.u! }));
  const { delay, strength } = reach;
  const strengths = strength === undefined ? copies.map(() => 1) : givenEach(strength, spots, STRENGTH, landed);
  const { who: _who, ...unpicked } = reach;
  const waits = answersOf(strength === undefined ? reach : unpicked, copies, landed, registry);
  const delays = delay === undefined ? undefined : givenEach(delay, spots, DELAY, landed);
  return { waits: waits.map((wait, i) => (wait < 0 || strengths[i] === 0 ? -1 : delays?.[i] ?? wait)), strengths };
}

/** By who and order alone. */
function answersOf(reach: Reach, copies: readonly Scope[], landed: Landed, registry: Registry): number[] {
  let far = 0;
  let nearest = 0;
  let least = Infinity;
  copies.forEach((copy, i) => {
    far = Math.max(far, Math.hypot(copy.x!, copy.y!));
    const away = Math.hypot(copy.x! - landed.x, copy.y! - landed.y);
    if (away < least) [least, nearest] = [away, i];
  });
  const who = meant(reach.who ?? 1, registry);
  const order = meant(reach.order ?? 0, registry);
  const over = Math.min(LONGEST, Math.max(0, reach.over ?? REACH_OVER));
  const touch = { tx: landed.x, ty: landed.y, tap: landed.tap, nearest, far: far || 1 };
  let first = Infinity;
  const waits = copies.map((copy) => {
    if (evaluate(who.formula, { ...who.knobs, ...copy, ...touch }) === 0) return -1;
    const wait = Math.min(1, Math.max(0, evaluate(order.formula, { ...order.knobs, ...copy, ...touch }))) * over;
    first = Math.min(first, wait);
    return wait;
  });
  return waits.map((wait) => (wait < 0 ? -1 : wait - first));
}

/** Throws if a reach cannot be worked out: as its group is made, not at the first touch. */
export function checkReach(reach: Reach, copies: readonly Scope[], registry: Registry): void {
  if (reach.delay !== undefined) checkGiven("delay", reach.delay);
  if (reach.strength !== undefined) checkGiven("strength", reach.strength);
  waitsOf(reach, copies, { x: 0, y: 0, tap: 0 }, registry);
}

/** The numbers a formula of who or order reads of each copy at rest. */
export const copyScope = (at: { readonly x: number; readonly y: number }, i: number, n: number): Scope => ({ x: at.x, y: at.y, i, n, t: i / n, u: n > 1 ? i / (n - 1) : 0, hash: hash(i) });

/** A touch (or a stretch of sound) on its way through a group. */
interface Travelling {
  /** Whose it is, so two fingers travel apart. */
  readonly by: string;
  /** Steps each copy waits; -1 for one that never hears it. */
  readonly waits: readonly number[];
  /** How much of it each copy hears. */
  readonly strengths: readonly number[];
  readonly longest: number;
  /** Its value at each step since `from` steps after it began. */
  readonly values: number[];
  from: number;
  /** Steps since it began. */
  age: number;
  ended: boolean;
}

/** One input's reach through one group, running. */
export interface Reaching {
  readonly touches: Travelling[];
  /** How many have come. */
  count: number;
}

/** An input given this step, by whom, and where it landed in the group's frame. */
export interface Sent {
  readonly by: string;
  readonly value: number;
  readonly at?: { readonly x: number; readonly y: number };
}

/**
 * One step: what is `given` now begins or goes on travelling, and `heard`
 * gets what each copy hears of it, under its own name (`heardBy`). `copies`
 * are its copies where they are now (where.ts).
 */
export function travel(reached: Reached, running: Reaching, given: readonly Sent[], copies: readonly Scope[], shape: Shape | undefined, heard: Record<string, number>, dt: number, registry: Registry): void {
  const { touches } = running;
  const now = new Map<string, Sent>();
  for (const one of given) {
    if (one.value === 0) continue;
    const had = now.get(one.by);
    now.set(one.by, had === undefined ? one : { ...had, value: mergeBy(shape, had.value, one.value) });
  }
  for (const touch of touches) {
    if (touch.ended) continue;
    const goes = now.get(touch.by);
    if (goes === undefined) touch.ended = true;
    else {
      touch.values.push(goes.value);
      now.delete(touch.by);
    }
  }
  for (const [by, one] of now) {
    const hears = hearsOf(reached.reach, copies, { x: one.at?.x ?? 0, y: one.at?.y ?? 0, tap: running.count++ }, registry);
    const waits = hears.waits.map((wait) => (wait < 0 ? -1 : Math.round(wait / dt)));
    touches.push({ by, waits, strengths: hears.strengths, longest: Math.max(0, ...waits), values: [one.value], from: 0, age: 0, ended: false });
    if (touches.length > TOUCHES) touches.shift();
  }
  for (let i = 0; i < reached.copies.length; i++) {
    let value: number | undefined;
    for (const touch of touches) {
      const wait = touch.waits[i]!;
      if (wait < 0) continue;
      const was = touch.values[touch.age - wait - touch.from];
      if (was !== undefined) value = mergeBy(shape, value, was * touch.strengths[i]!);
    }
    if (value !== undefined) heard[heardBy(reached.arrangement, i, reached.as ?? reached.input)] = value;
  }
  for (let k = touches.length - 1; k >= 0; k--) {
    const touch = touches[k]!;
    touch.age++;
    // Every copy has heard the last of it.
    if (touch.ended && touch.age - touch.from > touch.longest + touch.values.length) touches.splice(k, 1);
    // A long one (a sound's level) keeps only what is still to be heard.
    else if (touch.values.length > 2 * touch.longest + 2400) {
      const past = touch.values.length - touch.longest - 1;
      touch.values.splice(0, past);
      touch.from += past;
    }
  }
}

/** `value` (a rack's input) with each reached input named as copy `i` hears it. */
export function asHeard<T extends string | number>(value: T, spread: Spread, i: number): T {
  if (typeof value !== "string") return value;
  if (spread.inputs.includes(value)) return heardBy(spread.arrangement, i, value) as T;
  return (isThing(value, spread.arrangement) ? thingOf(value, spread.arrangement, i, spread.names) : value) as T;
}
