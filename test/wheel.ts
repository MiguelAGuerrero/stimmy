// Two compositions of the library in one entity, one on a turning wheel: what
// tests hold arrangements by, as Garden was until step 345.

import type { EntityDefinition, SceneDefinition } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { HELD, TAPPED, turning } from "../web/scenes/build.ts";

export const GARDEN_ENTITY = {
  components: {
    // Nothing to see: it turns and sizes the mandala nested in it.
    wheel: { kind: "disc", properties: { radius: { rest: 0 } } },
  },
  // The sky behind.
  order: ["sky", "wheel"],
  arrangements: {
    sky: { use: "constellation", knobs: { radius: 230, stars: 110 } },
    flower: { use: "mandala", knobs: { petals: 12, radius: 62 }, parent: "wheel" },
  },
  properties: {},
  nodes: {
    breath: { preset: "oscillator", low: 0, high: 1, period: 7 },
    breathes: { op: "multiply", a: "breath", b: 0.05 },
    swells: { op: "multiply", a: "puff.amount", b: 0.25 },
    draws: { op: "multiply", a: "draw in.amount", b: -0.3 },
    open1: { op: "add", a: "breathes", b: "swells" },
    open: { op: "add", a: "open1", b: "draws" },
    hurry: { op: "multiply", a: "mod", b: 0.15 },
    pace: { op: "add", a: "hurry", b: 0.02 },
    ...turning("clock", "pace"),
    spin: { op: "multiply", a: "clock", b: 360 },
  },
  links: [
    { from: "spin", to: "wheel.angle", scale: 1 },
    { from: "open", to: "wheel.scale", scale: 1 },
  ],
  racks: {
    puff: { ...TAPPED, on: "wheel", moves: [] },
    "draw in": { ...HELD, on: "wheel", moves: [] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const GARDEN = {
  inputs: DEFAULT_INPUTS,
  entities: { garden: { definition: GARDEN_ENTITY, racks: ["puff", "draw in"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
