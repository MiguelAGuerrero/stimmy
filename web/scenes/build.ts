// What the study scenes share, written as data. The functions here write
// primitive nodes, as presets do; they live with the scenes because each is
// a stand-in for something the core does not have yet: an integrator
// (`turning`), sine and cosine (`around`), scattered values (`scatter`) and
// emission at a rate (`every`) (docs/visuals-gaps.md, "Written by hand").
// Copies are no longer written by hand: a definition repeats a block
// (`repeats`), and a placement repeats in a pattern (`repeat`), step 101.

import type { Feeds, NodeDefinition } from "../../src/scene/index.ts";

type Nodes = Record<string, NodeDefinition>;

/**
 * The feeds every study entity has: a tap pulses its energy as hard as the
 * tap (the amount slider adds to it), a hold builds its heat, and a build-up
 * gives its build as it is. The same as the circle's, with build-up added.
 */
export const PLAYED: Feeds = {
  about: "a tap pulses its energy; a hold builds its heat; a build-up gives its build",
  nodes: {
    hitGate: { preset: "gate", input: "hit" },
    pulse: { expression: "pulse", in: { beat: "hitGate.on", height: "hit" } },
    lively: { op: "add", a: "pulse.amount", b: "expression" },
    swell: { expression: "swell", in: { hold: "note" } },
    building: { op: "multiply", a: "mod", b: 1 },
  },
  gives: { energy: "lively", heat: "swell.amount", build: "building" },
};

/** The parameters PLAYED gives. */
export const PLAYED_PARAMETERS = {
  energy: { min: 0, max: 1, about: "a tap: lively" },
  heat: { min: -1, max: 1, about: "a hold: tense; below 0 it springs out" },
  build: { min: 0, max: 1, about: "a build-up" },
} as const;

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
 * `turns`: degrees that drift slowly, faster the longer a hold is held (heat)
 * and with a build-up (build): what turns a kaleidoscope, here and wherever
 * one is added (web/ui/effect-edits.ts).
 */
export const TURNS: Nodes = {
  held: { op: "multiply", a: "heat", b: 0.14 },
  hurry: { op: "multiply", a: "build", b: 0.1 },
  pushed: { op: "add", a: "held", b: "hurry" },
  // Turns a second.
  pace: { op: "add", a: "pushed", b: 0.006 },
  ...turning("wheel", "pace"),
  turns: { op: "multiply", a: "wheel", b: 360 },
};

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
