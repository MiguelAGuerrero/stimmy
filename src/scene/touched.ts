// Looks that follow the touch (docs/slots-plan.md): what a layout gives its
// slots by how near each is to where it was last touched. A curve along
// "touch" is worked out afresh as each touch lands, for every copy; a copy
// takes its new value when it hears that touch, as late and as strongly as
// the group's reach says (reach.ts), glides there, and keeps it until the next.
//
// Until something touches it, a layout is as if touched at its middle: what it
// is at rest. The patch reads, for each copy and look, how far it is from
// that (`offBy`), so an entity nothing touches is as it was made.

import { givenEach, LOOKS, type Across, type Look, type Spot, type Touched } from "./given.ts";
import { hearsOf, type Reach, type Sent } from "./reach.ts";
import type { Frame } from "./arrange.ts";
import type { Registry } from "./entity.ts";
import type { Scope } from "./formula.ts";

/** One layout's looks that follow the touch, as an expanded definition keeps them. */
export interface Touching {
  /** The layout, by what it was made as. */
  readonly name: string;
  /** The component its copies are nested in, and where it is in that: a touch is worked out there. */
  readonly on: string | undefined;
  readonly frame: Frame;
  readonly copies: readonly Scope[];
  readonly looks: Readonly<Partial<Record<Look, Across>>>;
  /** How each input reaches its copies, for the group itself: together, at once, without. */
  readonly reach: Readonly<Record<string, Reach>>;
}

/** What copy `i` (from 0) of the layout `name` is off its rest by, in `look`. */
export const offBy = (name: string, i: number, look: Look): string => `~${name}/${i + 1}/off ${look}`;

/** How long a value takes to get most of the way to its next, in seconds: never a jump. */
const GLIDE = 0.08;

/** A touch some copies have still to hear. */
interface Coming {
  readonly by: string;
  readonly at: Touched;
  /** Where the copies were as it landed. */
  readonly spots: readonly Spot[];
  readonly waits: readonly number[];
  readonly strengths: readonly number[];
  age: number;
}
/** One layout's looks, running. */
export interface Leaning {
  of: Touching;
  coming: Coming[];
  /** Who touches it now: the same finger is one touch until it lifts. */
  held: string[];
  /** How many touches have come, by input. */
  readonly count: Record<string, number>;
  /** The touch each copy last heard, and how much of it. */
  heard: ({ readonly at: Touched; readonly spots: readonly Spot[]; readonly strength: number } | undefined)[];
  /** How far off its rest each copy is now, and is going, by look. */
  now: Record<string, number[]>;
  to: Record<string, number[]>;
  /** Whether any is still on its way. */
  moving: boolean;
}

const spotsOf = (copies: readonly Scope[]): Spot[] => copies.map((copy) => ({ x: copy.x!, y: copy.y!, u: copy.u! }));

export function leaning(of: Touching): Leaning {
  return { of, coming: [], held: [], count: {}, heard: of.copies.map(() => undefined), now: {}, to: {}, moving: false };
}

/** Where each look goes, by the touch each copy last heard. */
function aim(running: Leaning): void {
  const { of, heard } = running;
  const spots = spotsOf(of.copies);
  const touches = new Map(heard.flatMap((one) => (one === undefined ? [] : [[one.at, one.spots] as const])));
  running.to = {};
  for (const [look, curve] of Object.entries(of.looks) as [Look, Across][]) {
    const rest = givenEach(curve, spots, LOOKS[look]);
    const by = new Map([...touches].map(([at, then]) => [at, givenEach(curve, then, LOOKS[look], at)]));
    running.to[look] = heard.map((one, i) => (one === undefined ? 0 : (by.get(one.at)![i]! - rest[i]!) * one.strength));
    running.now[look] ??= spots.map(() => 0);
  }
  running.moving = true;
}

/** One step: `given`, each a touch by its input, in the layout's frame; `copies` its copies where they are now; `out` gets how far each copy is off its rest. */
export function lean(running: Leaning, of: Touching, given: readonly (Sent & { readonly input: string })[], copies: readonly Scope[], out: Record<string, number>, dt: number, registry: Registry): void {
  if (running.of !== of) {
    // Changed as it runs: it goes on from where it is, unless its copies are others.
    if (running.heard.length !== of.copies.length) Object.assign(running, leaning(of));
    else {
      running.of = of;
      running.now = Object.fromEntries(Object.entries(running.now).filter(([look]) => Object.hasOwn(of.looks, look)));
      aim(running);
    }
  }
  const held: string[] = [];
  for (const { input, by, at } of given) {
    if (at === undefined) continue;
    const key = `${input} ${by}`;
    held.push(key);
    if (running.held.includes(key)) continue;
    const tap = running.count[input] ?? 0;
    running.count[input] = tap + 1;
    const landed = { ...at, tap };
    const { waits, strengths } = hearsOf(of.reach[input] ?? {}, copies, landed, registry);
    running.coming.push({ by: key, at: landed, spots: spotsOf(copies), waits, strengths, age: 0 });
  }
  running.held = held;
  if (running.coming.length > 0) {
    let heard = false;
    for (const touch of running.coming) {
      touch.waits.forEach((wait, i) => {
        // Heard once, on the step its wait is over.
        if (wait < 0 || wait > touch.age + dt / 2 || (touch.age > 0 && wait <= touch.age - dt / 2)) return;
        running.heard[i] = { at: touch.at, spots: touch.spots, strength: touch.strengths[i]! };
        heard = true;
      });
      touch.age += dt;
    }
    running.coming = running.coming.filter((touch) => touch.waits.some((wait) => wait > touch.age - dt / 2));
    if (heard) aim(running);
  }
  const share = 1 - Math.exp(-dt / GLIDE);
  let moving = false;
  for (const [look, now] of Object.entries(running.now)) {
    const { min, max } = LOOKS[look as Look];
    const to = running.to[look]!;
    for (let i = 0; i < now.length; i++) {
      const left = to[i]! - now[i]!;
      if (Math.abs(left) < (max - min) * 1e-4) now[i] = to[i]!;
      else {
        now[i] = now[i]! + left * share;
        moving = true;
      }
      if (now[i] !== 0) out[offBy(of.name, i, look as Look)] = now[i]!;
    }
  }
  running.moving = moving;
}

/** Whether nothing of it is on its way. */
export const isStill = (running: Leaning): boolean => running.coming.length === 0 && !running.moving;
