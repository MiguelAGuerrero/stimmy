// Dawn: a landscape made of what is in front of what (docs/layers-plan.md).
// Everything is clipped inside one disc, the sky: stars, a sun behind the far
// hills, three ridges, each nearer and darker, and over them all two washes of
// colour, the dawn's, that light what they lie on (Soft light, Overlay). The
// hills are the same plain discs by night and by day.
//
//   a hold    the sun comes up, as long as it is held; let go, it sinks slowly
//   a tap     a star goes up from the finger, over the hills, and the others
//             twinkle from there on; by day, the sun flares
//   a drag    the ridges slide past each other, the near ones further

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";
import { each } from "./pictured.ts";

const ROUND = 168;
const inside = { clip: "inside" } as const;
/** A ridge: a wide low disc, its top at `y`. */
const hill = (x: number, y: number, radius: number, stretch: number, l: number, c: number, h: number) =>
  ({ kind: "disc", ...inside, properties: { radius: { rest: radius }, stretch: { rest: stretch }, x: { rest: x }, y: { rest: y + radius }, ...colour("fill", l, c, h) } }) as const;
const wash = (blend: string, l: number, c: number, h: number) =>
  ({ kind: "disc", ...inside, blend, properties: { radius: { rest: ROUND }, opacity: { rest: 0 }, ...colour("fill", l, c, h) } }) as const;

const LAND = {
  components: {
    air: { kind: "glow", properties: { radius: { rest: ROUND }, spread: { rest: 26 }, strength: { rest: 0.12 }, ...colour("fill", 0.6, 0.12, 280) } },
    sky: { kind: "disc", properties: { radius: { rest: ROUND }, ...colour("fill", 0.27, 0.075, 275) } },
    // Wide and soft behind the sun: the light in the air.
    haze: { kind: "glow", ...inside, properties: { radius: { rest: 26 }, spread: { rest: 90 }, strength: { rest: 0 }, y: { rest: 95 }, ...colour("fill", 0.75, 0.15, 45) } },
    sun: { kind: "disc", ...inside, properties: { radius: { rest: 34 }, y: { rest: 95 }, ...colour("fill", 0.93, 0.1, 85) } },
    "far left": hill(-78, 24, 120, 1.5, 0.46, 0.05, 280),
    "far right": hill(88, 40, 120, 1.5, 0.43, 0.05, 282),
    middle: hill(-30, 66, 130, 1.9, 0.34, 0.05, 275),
    near: hill(70, 102, 130, 1.8, 0.23, 0.04, 270),
    warmth: wash("soft", 0.85, 0.16, 55),
    blaze: wash("overlay", 0.72, 0.17, 30),
    edge: { kind: "ring", properties: { radius: { rest: ROUND }, alpha: { rest: 0.35 }, ...colour("fill", 0.85, 0.06, 280) } },
    voice: played({ slots: { rest: { how: "Breathe", spot: "release" }, hold: { how: "Freeze", spot: "release" }, touch: { how: "Once", spot: "attack" } }, bends: { across: [{ to: "pitch", amount: 0.25 }] } }, undefined, { level: 0.4, note: 45, wave: 1, bright: 900 }),
  },
  order: ["air", "sky", "stars", "haze", "sun", "far left", "far right", "middle", "near", "struck", "warmth", "blaze", "edge"],
  arrangements: {
    // Where it is touched the land is lit, and a star leaves for the sky.
    struck: {
      count: 6,
      emits: { life: 1.5, on: "tap", rate: 0 },
      path: { clip: "inside" },
      steps: [{ set: { way: "rad(34 * (hash(throw * 7 + 1) - 0.5) + 14)", up: "260 * (1 - (1 - t) ^ 2.2)", x: "thrown(tap.x)", y: "thrown(tap.y)" } }],
      each: {
        light: { kind: "glow", blend: "add", properties: { spread: "20 + 95 * sqrt(t)", strength: "0.75 * min(1, t * 16) * (1 - t) ^ 2", "fill.l": 0.72, "fill.c": 0.11, "fill.h": "265 + 60 * hash(throw)" } },
        ring: { kind: "ring", blend: "add", properties: { radius: "8 + 120 * sqrt(t)", width: "3 * (1 - t) + 0.5", alpha: "0.8 * (1 - t) ^ 2", "fill.l": 0.9, "fill.c": 0.06, "fill.h": 280 } },
        tail: { ...each("streak", [0.95, 0.05, 90], [0.6, 0.12, 290], { frame: 3, x: "(up - 34) * sin(way)", y: "0 - (up - 34) * cos(way)", angle: "deg(way)", radius: "62 * (1 - t) + 8", stretch: 0.32, alpha: "min(1, t * 12) * (1 - t)" }), blend: "add" },
        star: { ...each("glimmer", [0.99, 0.04, 90], [0.8, 0.12, 70], { frame: 2, x: "up * sin(way)", y: "0 - up * cos(way)", radius: "26 * (1 - t) + 4", alpha: "min(1, t * 12) * min(1, 3 * (1 - t))" }), blend: "add" },
      },
    },
    stars: {
      count: 46,
      path: { clip: "inside", y: -50 },
      steps: [{ use: "seeds", knobs: { spread: 21 } }],
      each: { star: { kind: "disc", properties: { radius: "0.9 + 1.5 * hash", "fill.l": 0.92, "fill.c": 0.04, "fill.h": "60 + 200 * hash" } } },
      reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.9 }] } } },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    rise: {
      ...HELD,
      on: "sun",
      knobs: { build: 3.5, release: 5 },
      moves: [
        { to: "sun.y", scale: -150 }, { to: "haze.y", scale: -150 }, { to: "haze.strength", scale: 0.6 }, { to: "sun.radius", scale: 6 },
        { to: "sky.fill.l", scale: 0.36 }, { to: "sky.fill.c", scale: 0.03 }, { to: "sky.fill.h", scale: -40 },
        { to: "warmth.opacity", scale: 0.9 }, { to: "blaze.opacity", scale: 0.45 },
        { to: "stars (path).opacity", scale: -1 }, { to: "air.fill.h", scale: 125 }, { to: "air.strength", scale: 0.25 },
        { to: "voice.note", scale: 12 }, { to: "voice.bright", scale: 3200 }, { to: "voice.level", scale: 0.25 },
      ],
    },
    twinkle: { ...TAPPED, on: "stars (path)", knobs: { rise: 0.08, fall: 0.8 }, moves: [{ to: "stars › star (each).radius", scale: 4 }, { to: "haze.spread", scale: 40 }, { to: "sun.radius", scale: 8 }] },
    breathing: { behaviour: "breathes", on: "sky", knobs: { period: 8 }, moves: [{ to: "air.strength", scale: 0.12 }, { to: "sun.radius", scale: 3 }] },
    // Nearer is further: the whole of its depth.
    past: {
      behaviour: "eases",
      on: "near",
      in: { to: "dragAcross" },
      knobs: { time: 0.25 },
      moves: [{ to: "stars (path).x", scale: -4 }, { to: "sun.x", scale: -8 }, { to: "haze.x", scale: -8 }, { to: "far left.x", scale: -16 }, { to: "far right.x", scale: -16 }, { to: "middle.x", scale: -38 }, { to: "near.x", scale: -75 }],
    },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const DAWN = {
  inputs: DEFAULT_INPUTS,
  entities: { dawn: { definition: LAND, racks: ["rise", "twinkle", "breathing", "past"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
