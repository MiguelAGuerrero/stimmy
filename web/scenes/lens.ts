// Lens: a glass over a quiet field, and in it the same field as another world
// (docs/layers-plan.md). Nothing is drawn twice: two filters, a kaleidoscope
// and a change of colour, are done to what is beneath them and only where one
// disc, a mask, is.
//
//   at rest   the glass drifts over the field
//   a drag    it goes where the finger does
//   a hold    it opens, and what is in it turns
//   a tap     a wave goes out through the field, seen both ways

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

const SIZE = 74;
/** How far the finger leads it, in pixels. */
const REACH = 165;
/** The glass is a mask, a filter and a rim: all of it goes the same way. */
const GLASS = ["glass", "folded", "rim", "shine"] as const;
const goes = (way: "x" | "y", scale: number) => GLASS.map((part) => ({ to: `${part}.${way}`, scale }));

const FIELD = {
  components: {
    ground: { kind: "disc", properties: { radius: { rest: 178 }, ...colour("fill", 0.2, 0.04, 265) } },
    glass: { kind: "disc", mask: true, properties: { radius: { rest: SIZE } } },
    folded: { kind: "kaleidoscope", clip: "inside", properties: { folds: { rest: 5 }, scale: { rest: 1.5 } } },
    tinted: { kind: "adjust", clip: "inside", properties: { hue: { rest: 150 }, saturation: { rest: 2.4 }, brightness: { rest: 2.6 }, contrast: { rest: 1.15 } } },
    rim: { kind: "ring", properties: { radius: { rest: SIZE }, alpha: { rest: 0.8 }, ...colour("fill", 0.95, 0.04, 90) } },
    shine: { kind: "glow", properties: { radius: { rest: SIZE }, spread: { rest: 12 }, strength: { rest: 0.16 }, ...colour("fill", 0.9, 0.08, 80) } },
    voice: played(BEHAVIOURS.Freeze!, undefined, { level: 0.6, note: 64, wave: 0, bright: 6000 }),
  },
  order: ["ground", "field", "glass", "folded", "tinted", "shine", "rim"],
  arrangements: {
    field: {
      count: 61,
      steps: [{ use: "hex", knobs: { gap: 37 } }],
      each: {
        leaf: { kind: "form", properties: { radius: 15, points: 3, pinch: 0.8, round: 0.8, angle: "i * 47", "fill.l": 0.5, "fill.c": 0.09 } },
        seed: { kind: "disc", properties: { radius: 3.5, "fill.l": 0.72, "fill.c": 0.08 } },
      },
      gives: { hue: { along: "across", points: [{ at: 0, value: 205 }, { at: 1, value: 300 }] } },
      reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.8 }] } } },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    drifts: { behaviour: "breathes", on: "glass", knobs: { period: 13 }, moves: goes("x", 70) },
    bobs: { behaviour: "breathes", on: "glass", knobs: { period: 9 }, moves: goes("y", 50) },
    turning: { behaviour: "spins", on: "field (path)", in: { speed: 0.02 }, moves: [{ to: "field › leaf (each).angle", scale: 360 }] },
    opens: { ...HELD, on: "glass", knobs: { build: 1.2, release: 0.9 }, moves: [...["glass", "rim", "shine"].map((part) => ({ to: `${part}.radius`, scale: 46 })), { to: "folded.angle", scale: 120 }, { to: "shine.strength", scale: 0.25 }] },
    wave: { ...TAPPED, on: "field (path)", knobs: { rise: 0.1, fall: 0.6 }, moves: [{ to: "field › leaf (each).scale", scale: 0.55, blend: "multiply" }, { to: "field › leaf (each).fill.l", scale: 0.2 }] },
    across: { behaviour: "eases", on: "glass", in: { to: "dragAcross" }, knobs: { time: 0.08 }, moves: goes("x", REACH) },
    up: { behaviour: "eases", on: "glass", in: { to: "dragUp" }, knobs: { time: 0.08 }, moves: goes("y", -REACH) },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const LENS = {
  inputs: DEFAULT_INPUTS,
  entities: { lens: { definition: FIELD, racks: ["drifts", "bobs", "turning", "opens", "wave", "across", "up"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
