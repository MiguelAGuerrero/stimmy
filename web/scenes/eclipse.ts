// Eclipse: three inks over a sun, and what a blend makes of them
// (docs/layers-plan.md). Cyan, magenta and yellow each Multiply what is
// beneath, so two of them over the sun make red, green or blue, and all three
// make night. The flower in front is Difference: dark on the bright sun, and
// lit once it is covered.
//
//   at rest   the inks go round slowly, the sun in all their colours
//   a hold    they gather: a total eclipse, and the corona comes out behind it
//   a tap     they part for a moment, and the flower opens
//   a drag    the inks go with the finger

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

/** How far each ink's middle is from the sun's. */
const APART = 50;
const ink = (l: number, c: number, h: number, turn: number) => ({
  kind: "disc",
  parent: "inks",
  blend: "multiply",
  properties: { radius: { rest: 84 }, x: { rest: Math.cos(turn) * APART }, y: { rest: Math.sin(turn) * APART }, ...colour("fill", l, c, h) },
});
const third = (2 * Math.PI) / 3;
const INKS = { cyan: 0, magenta: third, yellow: 2 * third } as const;
/** Moves of every ink along its own way out, `by` pixels. */
const outward = (by: number) => Object.entries(INKS).flatMap(([name, turn]) => [{ to: `${name}.x`, scale: Math.cos(turn) * by }, { to: `${name}.y`, scale: Math.sin(turn) * by }]);

const SKY = {
  components: {
    halo: { kind: "glow", properties: { radius: { rest: 80 }, spread: { rest: 40 }, strength: { rest: 0.18 }, ...colour("fill", 0.8, 0.13, 65) } },
    sun: { kind: "disc", properties: { radius: { rest: 80 }, ...colour("fill", 0.95, 0.07, 95) } },
    // Unseen: what carries the three. Each meets the sun, and those behind it, by itself.
    inks: { kind: "pivot", blend: "through" },
    cyan: ink(0.87, 0.14, 200, INKS.cyan),
    magenta: ink(0.7, 0.27, 340, INKS.magenta),
    yellow: ink(0.94, 0.19, 105, INKS.yellow),
    drone: played({ slots: { rest: { how: "Breathe", spot: "release" }, hold: { how: "Freeze", spot: "release" } }, bends: { across: [{ to: "pitch", amount: 0.3 }] } }, undefined, { level: 0.35, note: 50, wave: 1, bright: 1800 }),
  },
  order: ["halo", "corona", "sun", "inks", "flower"],
  arrangements: {
    corona: {
      count: 12,
      path: { opacity: 0.12 },
      steps: [{ use: "ring", knobs: { radius: 92 } }, { use: "face out" }],
      each: { flare: { use: "petal", knobs: { size: 46 } } },
      gives: { hue: { along: "every other", points: [{ at: 0, value: 55 }, { at: 1, value: 20 }] }, height: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0.7 }] } },
    },
    // One picture, then one Difference: its petals do not cancel each other.
    flower: {
      count: 8,
      path: { blend: "difference" },
      steps: [{ use: "ring", knobs: { radius: 22 } }, { use: "face out" }],
      each: { petal: { kind: "form", properties: { radius: 17, points: 2, pinch: 0.7, round: 0.7, "fill.l": 0.9, "fill.c": 0.08, "fill.h": 70 } } },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    turning: { behaviour: "spins", on: "inks", in: { speed: 0.04 }, moves: [{ to: "inks.angle", scale: 360 }, { to: "flower (path).angle", scale: -180 }, { to: "corona (path).angle", scale: 60 }] },
    breathing: { behaviour: "breathes", on: "sun", knobs: { period: 7 }, moves: [...outward(14), { to: "halo.strength", scale: 0.12 }] },
    gather: {
      ...HELD,
      on: "inks",
      knobs: { build: 1.6, release: 1.4 },
      moves: [...outward(-APART), { to: "corona (path).opacity", scale: 0.88 }, { to: "corona (path).scale", scale: 0.16 }, { to: "halo.strength", scale: 0.45 }, { to: "halo.spread", scale: 40 }, { to: "flower (path).scale", scale: 0.35 }, { to: "drone.note", scale: -7 }, { to: "drone.level", scale: 0.35 }],
    },
    part: { ...TAPPED, on: "inks", knobs: { rise: 0.1, fall: 0.9 }, moves: [...outward(34), { to: "flower (path).scale", scale: 0.5 }, { to: "drone.bright", scale: 2500 }] },
    across: { behaviour: "eases", on: "inks", in: { to: "dragAcross" }, knobs: { time: 0.12 }, moves: [{ to: "inks.x", scale: 110 }] },
    up: { behaviour: "eases", on: "inks", in: { to: "dragUp" }, knobs: { time: 0.12 }, moves: [{ to: "inks.y", scale: -110 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const ECLIPSE = {
  inputs: DEFAULT_INPUTS,
  entities: { eclipse: { definition: SKY, racks: ["turning", "breathing", "gather", "part", "across", "up"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
