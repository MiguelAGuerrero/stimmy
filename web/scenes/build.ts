// What the study scenes share, written as data. The functions here write
// primitive nodes, as presets do; they live with the scenes because each is
// a stand-in for something the core does not have yet: an integrator
// (`turning`), sine and cosine (`around`), scattered values (`scatter`) and
// emission at a rate (`every`) (docs/visuals-gaps.md, "Written by hand").
// Copies are no longer written by hand: a definition repeats a block
// (`repeats`), and a placement repeats in a pattern (`repeat`), step 101.

import type { BehaviourUse, ComponentUse, NodeDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR } from "../../src/library/index.ts";
import type { Behaviour } from "../sources/voice.ts";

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
export const played = (plays: Behaviour, on: string | undefined, rests: Readonly<Record<string, number>>): ComponentUse => ({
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
