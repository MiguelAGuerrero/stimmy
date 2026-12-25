// What the study scenes share, written as data. The functions here write
// primitive nodes, as presets do; they live with the scenes because each is
// a stand-in for something the core does not have yet: an integrator
// (`turning`), sine and cosine (`around`), scattered values (`scatter`) and
// emission at a rate (`every`) (docs/visuals-gaps.md, "Written by hand").
// Copies are no longer written by hand: a definition repeats a block
// (`repeats`), and a placement repeats in a pattern (`repeat`), step 101.

import { chartRef, shareRef, type BehaviourUse, type Chart, type ChartArrow, type ComponentUse, type Condition, type NodeDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR, LONGEST } from "../../src/library/index.ts";
import type { Behaviour, Play } from "../sources/voice.ts";

type Nodes = Record<string, NodeDefinition>;

/** Played by a tap: a pulse as high as the tap is hard, over the amount slider. A study's rack says what it is on and what it moves. */
export const TAPPED = { behaviour: "pulse", in: { beat: "hit", base: "expression" } } as const;

/** Played by a hold: it builds while held, and springs back past rest once let go. */
export const HELD = { behaviour: "swell", in: { hold: "note" } } as const;

/** Played by where a finger is, for what goes to it (`followsFinger`) or turns to it (`looksAtFinger`). */
export const FINGER = { finger: "finger", x: "fingerAcross", y: "fingerUp" } as const;
export const FOLLOWS = { behaviour: "followsFinger", in: FINGER } as const;
/** The same, led by a drag that began on it, and no farther than its edge: 1 is its own reach. */
export const LED = { behaviour: "followsFinger", in: { finger: "drag", x: "dragAcross", y: "dragUp" } } as const;

/** What a camera is played by: it goes to what is touched and comes nearer by `closer`, and home once left alone. Down it goes less far, so the ground stays in view. */
export const focuses = (camera: string, closer = 0.6, knobs: Readonly<Record<string, number>> = {}) => ({
  behaviour: "goesToTouch",
  on: camera,
  in: { touch: "touched", thing: "touchedThing", x: "touchedAcross", y: "touchedUp" },
  ...(Object.keys(knobs).length === 0 ? {} : { knobs }),
  moves: [{ to: `${camera}.x`, from: "across", scale: FINGER_FAR }, { to: `${camera}.y`, from: "up", scale: -0.7 * FINGER_FAR }, { to: `${camera}.zoom`, from: "amount", scale: closer }],
}) as const;

/**
 * `id`: a phase that turns `rate` cycles a second, adding up step by step, so
 * a change of rate changes its speed and never makes it jump. Built from an
 * age reset every step (which reads the step's length) and the phase's own
 * last value: the core has no integrator.
 */
export function turning(id: string, rate: string | number): Nodes {
  return {
    [`${id}.dt`]: { op: "age", reset: 1 },
    [`${id}.by`]: { op: "multiply", a: rate, b: `${id}.dt` },
    [`${id}.was`]: { op: "previous", x: id },
    [id]: { op: "add", a: `${id}.was`, b: `${id}.by` },
  };
}

/**
 * What turns a kaleidoscope, here and wherever one is added
 * (web/ui/effect-edits.ts): a slow spin of the effect `on`, faster the
 * further `by`, a motion a hold plays, has built, and with a build-up.
 */
export const turnsBy = (on: string, by: string): BehaviourUse => ({
  behaviour: "spins",
  on,
  // Turns a second.
  in: { speed: 0.006 },
  adds: { speed: [{ from: `${by}.amount`, amount: 0.14 }, { from: "mod", amount: 0.1 }] },
  moves: [{ to: `${on}.angle`, scale: 360 }],
});

/**
 * `id.x` and `id.y`: a point on a circle of `radius` (a node or a number),
 * `phase` cycles round (plus `offset`, a share of a turn), from the centre.
 * Five nodes a point: the core has no sine and cosine, only a wave from 0 to
 * 1, and no polar placement.
 */
export function around(id: string, phase: string, offset: number, radius: string | number): Nodes {
  return {
    [`${id}.at`]: { op: "add", a: phase, b: offset },
    [`${id}.cosAt`]: { op: "add", a: phase, b: offset + 0.25 },
    [`${id}.s`]: { op: "wave", x: `${id}.at`, shape: "sine" },
    [`${id}.c`]: { op: "wave", x: `${id}.cosAt`, shape: "sine" },
    [`${id}.sc`]: { op: "add", a: `${id}.s`, b: -0.5 },
    [`${id}.cc`]: { op: "add", a: `${id}.c`, b: -0.5 },
    [`${id}.r2`]: { op: "multiply", a: radius, b: 2 },
    [`${id}.y`]: { op: "multiply", a: `${id}.sc`, b: `${id}.r2` },
    [`${id}.x`]: { op: "multiply", a: `${id}.cc`, b: `${id}.r2` },
  };
}

/** `id`: a value with no randomness that still looks scattered: a phase turning fast at an odd rate, read as a saw. Carried by an event, it gives each spawned instance its own share. */
export function scatter(id: string, rate: number): Nodes {
  return {
    ...turning(`${id}.turn`, rate),
    [id]: { op: "wave", x: `${id}.turn`, shape: "saw" },
  };
}

/**
 * `id`: 1 on the step a phase turning `rate` times a second passes a whole
 * number: a steady stream of moments, as fast as `rate`, at most one a step.
 */
export function every(id: string, rate: string | number): Nodes {
  return {
    ...turning(`${id}.turn`, rate),
    [`${id}.saw`]: { op: "wave", x: `${id}.turn`, shape: "saw" },
    [`${id}.sawWas`]: { op: "previous", x: `${id}.saw` },
    [id]: { op: "compare", a: `${id}.saw`, test: "<", b: `${id}.sawWas` },
  };
}

/** OKLCH, as the components' colour channels want it: `{ "<name>.l": ..., ... }` rests. */
export function colour(name: string, l: number, c: number, h: number): Record<string, { rest: number }> {
  return { [`${name}.l`]: { rest: l }, [`${name}.c`]: { rest: c }, [`${name}.h`]: { rest: h } };
}

/** Links from `id.x` and `id.y` to a component's place. */
export function placeLinks(id: string, component: string) {
  return [
    { from: `${id}.x`, to: `${component}.x`, scale: 1 },
    { from: `${id}.y`, to: `${component}.y`, scale: 1 },
  ];
}

/** What a finger gives, all of which a voice played by touch hears. */
const HEARS = ["hit", "note", "drag", "dragAcross", "dragUp", "dragSpeed"] as const;

/**
 * A voice played by touch (docs/voices-plan.md), as adding one in the editor
 * writes it: what each part of a touch `plays` and what bends it, a behaviour
 * of the library or one written out; `on` a shape or a group, or on the whole
 * entity without one; and its properties' rests. It plays a tone of its own.
 */
export const played = (plays: Behaviour & Pick<Play, "tune">, on: string | undefined, rests: Readonly<Record<string, number>>): ComponentUse => ({
  kind: "voice",
  plays: { ...plays, ...(on === undefined ? {} : { on }) },
  hears: HEARS,
  properties: Object.fromEntries(Object.entries(rests).map(([name, rest]) => [name, { rest }])),
});

/** The input a played voice gives its entity: how loud what it sounds now is, 0 to 1 (web/ui/voices.ts, `voiceInput`). */
export const soundOf = (voice: string): string => `level of voice ${voice}`;

/** Left alone, it plays a note now and then (web/sources/voice.ts, `Muse`): what a voice's rest slot holds, in a scene that plays itself. */
export const MUSES = { how: "Muse", spot: "hit" } as const;

/**
 * What moves while a state machine is in one of its states, eased in and out
 * over `time`: `node` is the machine and `state` one of its states. The
 * machine says only where it is; each look is written once, by its state.
 */
export const whileIn = (node: string, state: string, on: string, time: number, moves: BehaviourUse["moves"]): BehaviourUse => ({
  behaviour: "eases",
  on,
  in: { to: `${node}=${state}` },
  knobs: { time },
  moves,
});

// ---------------------------------------------------------------- states
//
// A thing's states are its chart (src/scene/chart.ts), written here as the
// States view would make it, so that they are seen and changed there as any.

/** A tap landing. */
export const TAPS: Condition = { read: "hit", test: ">", at: 0.1, rises: true };
export const HOLDS: Condition = { read: "note", test: ">", at: 0.1 };
export const LETS_GO: Condition = { read: "note", test: "<", at: 0.1 };
/** A tap let go, all of it so: a hold lands as a tap too, and is given in its place as that ends. */
export const TAPPED_ONLY: readonly Condition[] = [{ read: "hit", test: "<", at: 0.1, rises: true }, LETS_GO];
/** Held for `seconds`, as it comes to be that long: once let go, how long it was is still remembered. Four at most. */
export const heldFor = (seconds: number): Condition => ({ read: "holdLength(note)", test: ">", at: seconds / LONGEST, rises: true });
/** So long in the state it leaves. */
export const after = (seconds: number): Condition => ({ read: "time", test: ">", at: seconds });
/** The fourth of four taps at an even pace. */
export const IN_TIME: Condition = { read: "tapSteady(hit)", test: ">", at: 0.5, rises: true };

/** An arrow to `to`: any of `when`, or `all` of it. */
interface Goes extends Omit<ChartArrow, "from"> {}
/**
 * A chart from its states, each by its name with where it is drawn, the state
 * it is inside, and where it goes. An arrow takes as long as the state it goes
 * to says (`comes`), unless it says itself.
 */
export function chartBy(states: Readonly<Record<string, { readonly at: readonly [number, number]; readonly in?: string; readonly comes?: number; readonly goes?: readonly Goes[] }>>): Chart {
  return {
    states: Object.fromEntries(Object.entries(states).map(([name, { at: [x, y], in: box }]) => [name, { name, ...(box === undefined ? {} : { in: box }), x, y }])),
    arrows: Object.fromEntries(Object.entries(states).flatMap(([from, { goes = [] }]) => goes.map((arrow, k) => {
      const over = arrow.over ?? states[arrow.to]!.comes;
      const again = goes.slice(0, k).filter(({ to }) => to === arrow.to).length;
      return [`${from} to ${arrow.to}${again === 0 ? "" : ` ${again + 1}`}`, { from, ...arrow, ...(over === undefined ? {} : { over }) }];
    }))),
  };
}

/**
 * The chart of a group of `path` whose copies set one another off, as fire or
 * nerves do: one that is touched, or beside one that is `lit`, is lit in turn
 * (`every` seconds later), then is spent for a while and cannot be. From this
 * rule alone a touch goes out as a wave, two waves that meet put each other
 * out, and one that goes round a ring ends where it is met. All that are lit
 * add to `charge`, which leaks: a value for the rest of the scene to go by.
 */
export function spreads(path: string, { every, lit, spent, gains, leaks }: { readonly every: number; readonly lit: number; readonly spent: number; readonly gains: number; readonly leaks: number }): Chart {
  const chart = chartBy({
    all: { at: [0, 0] },
    quiet: { at: [0, 0], in: "all", comes: 0.8, goes: [{ to: "lit", when: [TAPS, { of: "nearest", read: chartRef(path, "lit"), test: ">", at: 0.5, ago: every }] }] },
    lit: { at: [240, 0], in: "all", comes: 0.18, goes: [{ to: "spent", when: [after(lit)] }] },
    spent: { at: [120, 160], in: "all", comes: 1.4, goes: [{ to: "quiet", when: [after(spent)] }] },
  });
  return {
    ...chart,
    states: { ...chart.states, all: { ...chart.states.all!, does: { charge: -leaks } }, lit: { ...chart.states.lit!, does: { charge: gains } } },
    values: { charge: { name: "charge", start: 0 } },
  };
}
/** What a state of the chart on `chart` ("" for the whole entity) looks like: moved as far as it is on. */
export const looks = (chart: string, state: string, on: string, moves: BehaviourUse["moves"]): BehaviourUse => ({ behaviour: "follows", on, in: { value: shareRef(chart, state) }, moves });
