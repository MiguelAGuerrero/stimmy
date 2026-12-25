// Breath: an ember, and the smoke that comes off it. The smoke is not shapes
// but an image (docs/images-plan.md), thrown over and over: each puff is one of
// four pictures, turned its own way, growing, cooling from the ember's colour
// to the night's, and coming apart. A second kind, thinner, is laid on as
// light, so the smoke is lit from within.
//
//   at rest   it smoulders
//   a tap     a breath on it: the ember flares, and puffs burst from it
//   a hold    it burns up, and smokes thicker and faster the longer
//   a drag    the smoke leans to the finger

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, played, TAPPED } from "./build.ts";

/** How far down the ember is, and how far from the middle a touch at the scene's edge is. */
const EMBER = 128;
const REACH = 190;

/** Each its own way: which version, how it is turned and how it goes on turning, and a sway that widens as it rises. */
const drifting = (width: number, sway: number, spin: number) => ({
  set: {
    x: `x + (hash(throw * 7 + 5) - 0.5) * ${width} + ${sway} * t * sin(age * 0.9 + 6.28 * hash(throw * 7 + 6))`,
    angle: `360 * hash(throw * 7 + 3) + ${spin} * (2 * hash(throw * 7 + 4) - 1) * age`,
    version: "floor(4 * hash(throw * 7 + 8))",
  },
});

const smoke: ArrangementRoot = {
  count: 60,
  emits: { life: 6.5, rate: 5 },
  path: { y: EMBER - 14 },
  steps: [{ use: "flies", knobs: { speed: 50, uneven: 0.4, spread: 26 } }, drifting(26, 26, 16)],
  each: {
    puff: {
      kind: "image",
      properties: {
        picture: 0,
        frame: "version",
        radius: "35 + 95 * sqrt(t)",
        dissolve: "0.42 * t",
        alpha: "0.55 * min(1, t * 9) * min(1, (1 - t) * 2.5)",
        // Lit by the ember while it is near it.
        "fill.l": "0.78 - 0.12 * t",
        "fill.c": "0.035 + 0.1 * max(0, 1 - 3.5 * t)",
        "fill.h": "mix(415, 300, t) % 360",
        "shade.l": "0.2 + 0.12 * max(0, 1 - 4 * t)",
        "shade.c": "0.035 + 0.08 * max(0, 1 - 4 * t)",
        "shade.h": "mix(385, 290, min(1, t * 3)) % 360",
      },
    },
  },
};

const wisps: ArrangementRoot = {
  count: 34,
  emits: { life: 6, rate: 3 },
  path: { y: EMBER - 40 },
  steps: [{ use: "flies", knobs: { speed: 54, uneven: 0.3, spread: 12 } }, drifting(12, 18, 7)],
  each: {
    wisp: {
      kind: "image",
      // Light: added to the smoke, which costs no picture of its own.
      blend: "add",
      properties: {
        picture: 1,
        frame: "version",
        radius: "65 + 85 * t",
        dissolve: "0.3 * t",
        alpha: "0.3 * min(1, t * 6) * (1 - t)",
        "fill.l": "0.85 - 0.2 * t",
        "fill.c": 0.07,
        "fill.h": "mix(75, -95, t)",
        "shade.l": 0.4,
        "shade.c": 0.09,
        "shade.h": "mix(40, -75, t)",
      },
    },
  },
};

/** What a tap throws: three at once, each its own way. */
const puffs: ArrangementRoot = {
  count: 6,
  emits: { life: 3.2, on: "tap" },
  path: { y: EMBER - 14 },
  steps: [{ use: "flies", knobs: { speed: 100, uneven: 0.2, spread: 40 } }, drifting(10, 30, 26)],
  each: Object.fromEntries([-1, 0, 1].map((side) => [["left", "middle", "right"][side + 1]!, {
    kind: "image",
    properties: {
      picture: 0,
      frame: `(version + ${side + 1}) % 4`,
      x: `${side * 46} * sqrt(t)`,
      radius: "26 + 110 * sqrt(t)",
      angle: side * 120,
      dissolve: "0.75 * t",
      alpha: "0.7 * min(1, t * 14) * min(1, (1 - t) * 1.6)",
      "fill.l": 0.8,
      "fill.c": "0.035 + 0.1 * max(0, 1 - 4 * t)",
      "fill.h": "mix(415, 310, min(1, 1.6 * t)) % 360",
      "shade.l": 0.28,
      "shade.c": 0.06,
      "shade.h": "mix(385, 300, min(1, t * 3)) % 360",
    },
  }])),
};

export const EMBERS = {
  components: {
    // A large faint ring, so a tap anywhere is a tap on the ember.
    reach: { kind: "ring", properties: { radius: { rest: REACH }, alpha: { rest: 0 }, ...colour("fill", 0.6, 0.02, 40) } },
    warmth: { kind: "glow", properties: { spread: { rest: 95 }, stretch: { rest: 1.5 }, strength: { rest: 0.22 }, y: { rest: EMBER + 10 }, ...colour("fill", 0.52, 0.17, 40) } },
    light: { kind: "glow", properties: { spread: { rest: 20 }, stretch: { rest: 1.8 }, strength: { rest: 0.6 }, y: { rest: EMBER + 4 }, ...colour("fill", 0.75, 0.17, 52) } },
    voice: played(BEHAVIOURS.Hum!, undefined, { level: 0.35, note: 45, wave: 1, bright: 700 }),
  },
  // Its light is over the smoke that hides it.
  order: ["reach", "warmth", "smoke", "wisps", "puffs", "light"],
  arrangements: { smoke, wisps, puffs },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    flares: { ...TAPPED, on: "light", knobs: { rise: 0.06, fall: 0.9 }, moves: [{ to: "light.strength", scale: 0.25 }, { to: "light.spread", scale: 26 }, { to: "warmth.strength", scale: 0.4 }] },
    burns: {
      behaviour: "charges",
      on: "light",
      in: { hold: "note" },
      knobs: { build: 2.5, release: 0.8, fall: 1.4 },
      moves: [
        { to: "smoke (path).rate", from: "charge", scale: 4.2 },
        { to: "wisps (path).rate", from: "charge", scale: 2.6 },
        { to: "smoke (path).flies.speed", from: "charge", scale: 45 },
        { to: "wisps (path).flies.speed", from: "charge", scale: 45 },
        { to: "light.spread", from: "charge", scale: 22 },
        { to: "warmth.strength", from: "charge", scale: 0.4 },
      ],
    },
    smoulders: { behaviour: "breathes", on: "light", knobs: { period: 5 }, moves: [{ to: "light.spread", scale: 5 }, { to: "warmth.strength", scale: 0.08 }] },
    leans: { behaviour: "eases", on: "light", in: { to: "dragAcross" }, knobs: { time: 0.3 }, moves: ["smoke", "wisps", "puffs"].map((which) => ({ to: `${which} (path).flies.aim`, scale: 34 })) },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const BREATH: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: { ember: { definition: EMBERS, racks: Object.keys(EMBERS.racks), position: { x: 0, y: 0 } } },
};
