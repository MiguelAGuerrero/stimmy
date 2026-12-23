// Lattice: petals that cancel where they cross (docs/layers-plan.md). Each
// petal of a ring is laid on the ones before it by Difference, so an overlap is
// not one petal over another but a shape of its own, and there are many more
// shapes than petals. Two rings turn against each other, and the pattern
// between them never stops changing.
//
//   a tap     a wave goes round the petals
//   a hold    they lean in and the crossings fold up, then open again
//   a drag    turns the rings against each other

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

const petals = (count: number, radius: number, size: number, l: number, hues: readonly [number, number], c: number): ArrangementRoot => ({
  count,
  // Only a folder: its petals meet the other ring's too.
  path: { blend: "through" },
  steps: [{ use: "ring", knobs: { radius } }, { use: "face out" }],
  each: { petal: { kind: "form", blend: "difference", properties: { radius: size, points: 2, pinch: 0.7, round: 0.7, stretch: 1.15, "fill.l": l, "fill.c": c } } },
  gives: { hue: { along: "every other", points: [{ at: 0, value: hues[0] }, { at: 1, value: hues[1] }] } },
  reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: 0.7 }] } } },
});
const each = (ring: "outer" | "inner", property: string) => `${ring} › petal (each).${property}`;

const FLOWER = {
  components: {
    halo: { kind: "glow", properties: { radius: { rest: 60 }, spread: { rest: 80 }, strength: { rest: 0.14 }, ...colour("fill", 0.6, 0.16, 290) } },
    heart: { kind: "disc", blend: "difference", properties: { radius: { rest: 24 }, ...colour("fill", 0.95, 0.06, 80) } },
    voice: played(BEHAVIOURS.Echo!, undefined, { level: 0.6, note: 62, wave: 0, bright: 6000 }),
  },
  order: ["halo", "outer", "inner", "heart"],
  arrangements: {
    outer: petals(10, 92, 70, 0.8, [200, 330], 0.13),
    inner: petals(6, 52, 58, 0.86, [95, 60], 0.15),
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    turning: { behaviour: "spins", on: "outer (path)", in: { speed: 0.012 }, moves: [{ to: "outer (path).angle", scale: 360 }, { to: "inner (path).angle", scale: -540 }] },
    breathing: { behaviour: "breathes", on: "outer (path)", knobs: { period: 8 }, moves: [{ to: "inner (path).scale", scale: 0.22 }, { to: "heart.radius", scale: 7 }, { to: "halo.strength", scale: 0.12 }] },
    folds: { ...HELD, on: "outer (path)", knobs: { build: 1.6, release: 1.3 }, moves: [{ to: each("outer", "angle"), scale: 70 }, { to: each("inner", "angle"), scale: -70 }, { to: each("outer", "stretch"), scale: 0.5 }, { to: "outer (path).scale", scale: -0.16 }, { to: "heart.radius", scale: 26 }] },
    wave: { ...TAPPED, on: "outer (path)", knobs: { rise: 0.1, fall: 0.6 }, moves: [{ to: each("outer", "radius"), scale: 14 }, { to: each("inner", "radius"), scale: 16 }, { to: "heart.radius", scale: 10 }] },
    twist: { behaviour: "eases", on: "outer (path)", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: "outer (path).angle", scale: 60 }, { to: "inner (path).angle", scale: -60 }] },
    spread: { behaviour: "eases", on: "inner (path)", in: { to: "dragUp" }, knobs: { time: 0.2 }, moves: [{ to: "inner (path).scale", scale: 0.5 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const LATTICE = {
  inputs: DEFAULT_INPUTS,
  entities: { lattice: { definition: FLOWER, racks: ["turning", "breathing", "folds", "wave", "twist", "spread"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
