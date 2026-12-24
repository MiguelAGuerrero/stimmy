// Garden: five flowers at dusk, each an entity of its own, so each is touched,
// opened and heard by itself. Asleep they are buds; a tap opens one for as long
// as it is kept company, and sets its petals going one after another. No two
// are laid out alike: a daisy and a poppy are rings, a dahlia is a sunflower's
// spiral of petals, an allium one of stars, a lily two rings in turn.
//
//   a tap     the flower wakes and opens, and the view goes to it; left for
//             nine seconds, it sleeps, and the view comes home
//   a hold    it drinks: taller, brighter, and its light goes out over the rest
//   a drag    it leans to the finger
//   the sky   a tap sends the fireflies up, its stars twinkle from there, and
//             the view comes home

import type { ArrangementRoot, EntityDefinition, Made, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, focuses, HELD, LED, played, TAPPED } from "./build.ts";

/** Where the ground is, down from the middle. */
const GROUND = 158;
const leafy = (radius: number, l: number, c: number, more: object = {}): Made => ({ kind: "form", properties: { radius, points: 2, pinch: 0.7, round: 0.7, "fill.l": l, "fill.c": c, ...more } });
const ringOf = (count: number, radius: number, held: Made, start = 0.75): ArrangementRoot => ({ count, steps: [{ use: "ring", knobs: { radius, start } }, { use: "face out" }], each: { petal: held } });
const hues = (from: number, to: number) => ({ hue: { along: "every other" as const, points: [{ at: 0, value: from }, { at: 1, value: to }] } });

interface Flower {
  readonly at: number;
  /** How tall it stands. */
  readonly tall: number;
  readonly hue: number;
  readonly note: number;
  /** Rings, or whatever they are, of petals, back to front. */
  readonly petals: Readonly<Record<string, ArrangementRoot>>;
  /** How large its middle is; none for one that is all petals. */
  readonly heart: number;
  /** Degrees its petals fold by, asleep. */
  readonly folds: number;
}
const FLOWERS: Readonly<Record<string, Flower>> = {
  daisy: { at: -146, tall: 150, hue: 95, note: 57, heart: 11, folds: 0, petals: { petals: { ...ringOf(16, 25, leafy(17, 0.95, 0.03, { stretch: 0.85, "fill.h": 100 })) } } },
  dahlia: { at: -72, tall: 236, hue: 15, note: 62, heart: 0, folds: 0, petals: { petals: { count: 42, steps: [{ use: "seeds", knobs: { spread: 6 } }, { set: { scale: "0.45 + 0.75 * u", k: "u" } }, { use: "face out" }], each: { petal: leafy(15, "0.82 - 0.28 * k" as unknown as number, 0.18, { stretch: 1.1, "fill.h": "35 - 45 * k" }) } } } },
  lily: { at: 4, tall: 138, hue: 300, note: 64, heart: 6, folds: 24, petals: { back: { ...ringOf(6, 27, leafy(28, 0.62, 0.17, { stretch: 1.05 })), gives: hues(300, 285) }, front: { ...ringOf(6, 22, leafy(23, 0.8, 0.12, { stretch: 0.9 }), 0.75 + 1 / 12), gives: hues(320, 335) } } },
  allium: { at: 80, tall: 240, hue: 280, note: 69, heart: 0, folds: 0, petals: { petals: { count: 40, steps: [{ use: "seeds", knobs: { spread: 5 } }, { use: "spin", knobs: { by: 23 } }], each: { petal: { kind: "polygon", properties: { radius: "5.5 + 2 * hash", sides: 6, star: 0.55, "fill.l": "0.66 + 0.2 * hash", "fill.c": 0.15, "fill.h": "285 + 35 * hash" } } } } } },
  poppy: { at: 148, tall: 164, hue: 35, note: 74, heart: 8, folds: 0, petals: { petals: { ...ringOf(5, 19, { kind: "form", properties: { radius: 23, points: 3, pinch: 4.5, round: 8, angle: 180, "fill.l": 0.68, "fill.c": 0.2, "fill.h": 38, alpha: 0.82 } }) } } },
};

/** One flower: a stem that leans from its foot, and a head at the end of it. The head is its middle, so a touch near that is its. */
function flower(name: string, { tall, hue, note, petals, heart, folds }: Flower): EntityDefinition {
  const names = Object.keys(petals);
  const each = (ring: string, property: string) => `${ring} › petal (each).${property}`;
  const wave = { delay: { along: "order" as const, points: [{ at: 0, value: 0 }, { at: 1, value: 0.45 }] } };
  const blade = (side: 1 | -1, up: number) => ({ kind: "form", parent: "stem", properties: { radius: { rest: 27 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.7 }, x: { rest: side * 17 }, y: { rest: -tall * up }, angle: { rest: side * 48 }, ...colour("fill", 0.42, 0.09, 150) } }) as const;
  return {
    components: {
      stem: { kind: "pivot", properties: { y: { rest: tall } } },
      stalk: { kind: "disc", parent: "stem", properties: { radius: { rest: 7 }, stretch: { rest: 0.32 }, tall: { rest: tall / 14 }, y: { rest: -tall / 2 }, ...colour("fill", 0.46, 0.09, 150) } },
      "left leaf": blade(-1, 0.2),
      "right leaf": blade(1, 0.34),
      head: { kind: "pivot", parent: "stem", properties: { y: { rest: -tall } } },
      aura: { kind: "glow", parent: "head", properties: { radius: { rest: 16 }, spread: { rest: 26 }, strength: { rest: 0.06 }, ...colour("fill", 0.75, 0.15, hue) } },
      ...(heart === 0 ? {} : { heart: { kind: "disc", parent: "head", properties: { radius: { rest: heart }, ...colour("fill", name === "poppy" ? 0.25 : 0.85, name === "poppy" ? 0.05 : 0.15, name === "poppy" ? 300 : 85) } } }),
      voice: played(BEHAVIOURS.Echo!, undefined, { level: 0.55, note, wave: 1, bright: 5000 }),
    },
    order: ["stalk", "left leaf", "right leaf", "aura", ...names, ...(heart === 0 ? [] : ["heart"])],
    arrangements: Object.fromEntries(Object.entries(petals).map(([ring, root]) => [ring, { ...root, parent: "head", path: { scale: 0.62 }, reach: { hit: wave } }])),
    properties: {},
    nodes: {},
    links: [],
    racks: {
      // Awake: one tap, until nine seconds go by with nothing.
      awake: { behaviour: "state", on: "head", in: { tap: "hit" }, knobs: { taps: 1, steady: 0, within: 1, quiet: 8, ease: 1.1 }, moves: [...names.map((ring, i) => ({ to: `${ring} (path).scale`, scale: 0.62, ago: 0.12 * i })), { to: "aura.strength", scale: 0.22 }, { to: "aura.spread", scale: 18 }, ...(folds === 0 ? [] : names.map((ring) => ({ to: `${ring} (path).angle`, scale: folds })))] },
      touched: { ...TAPPED, on: names[0] + " (path)", knobs: { rise: 0.08, fall: 0.6 }, moves: names.flatMap((ring) => [{ to: each(ring, "scale"), scale: 0.3 }, { to: each(ring, "fill.l"), scale: 0.1 }]) },
      nods: { ...TAPPED, on: "stem", knobs: { rise: 0.1, fall: 0.9 }, moves: [{ to: "head.y", scale: 9 }, { to: "left leaf.angle", scale: -14 }, { to: "right leaf.angle", scale: 14 }] },
      drinks: { ...HELD, on: "stem", knobs: { build: 1.8, release: 1.2 }, moves: [{ to: "stem.scale", scale: 0.14 }, { to: "aura.strength", scale: 0.2 }, { to: "aura.spread", scale: 24 }, ...names.map((ring) => ({ to: `${ring} (path).scale`, scale: 0.16 }))] },
      leans: { ...LED, on: "stem", knobs: { quick: 9, bounce: 0.5 }, moves: [{ to: "stem.angle", from: "across", scale: 24 }, { to: "head.angle", from: "across", scale: 20 }] },
      // The air is never quite still.
      sways: { behaviour: "breathes", on: "stem", knobs: { period: 5 + (tall % 7) * 0.5 }, moves: [{ to: "stem.angle", scale: tall % 4 === 0 ? 3 : -3 }, { to: "head.angle", scale: tall % 4 === 0 ? 5 : -5 }] },
    },
    exposes: { properties: [], events: {} },
  } as EntityDefinition;
}

/** The sky's own middle is the moon: from there, where the scene's is. */
const MOON = { x: 34, y: -132 } as const;
const hill = (x: number, y: number, l: number, h: number) => ({ kind: "disc", properties: { radius: { rest: 160 }, stretch: { rest: 2.4 }, x: { rest: x - MOON.x }, y: { rest: y + 160 - MOON.y }, ...colour("fill", l, 0.05, h) } }) as const;
const inTurn = { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.8 }] } } as const;
const SKY = {
  components: {
    dusk: { kind: "glow", properties: { spread: { rest: 130 }, stretch: { rest: 2.4 }, strength: { rest: 0.5 }, x: { rest: -MOON.x }, y: { rest: 170 - MOON.y }, ...colour("fill", 0.62, 0.16, 330) } },
    night: { kind: "glow", properties: { spread: { rest: 190 }, stretch: { rest: 1.6 }, strength: { rest: 0.34 }, ...colour("fill", 0.45, 0.13, 275) } },
    moon: { kind: "disc", properties: { radius: { rest: 21 }, ...colour("fill", 0.95, 0.04, 95) } },
    "moon light": { kind: "glow", parent: "moon", anchor: "edge", properties: { spread: { rest: 26 }, strength: { rest: 0.3 }, ...colour("fill", 0.85, 0.08, 95) } },
    // The dark of it, clipped to it: a crescent.
    "moon shade": { kind: "disc", parent: "moon", clip: "inside", properties: { radius: { rest: 20 }, x: { rest: -9 }, y: { rest: -4 }, ...colour("fill", 0.3, 0.07, 285) } },
    air: played(BEHAVIOURS.Sparkle!, undefined, { level: 0.35, note: 79, wave: 0, bright: 7000 }),
    far: hill(-130, 108, 0.3, 260),
    near: hill(120, 136, 0.24, 200),
  },
  order: ["night", "dusk", "stars", "moon", "moon shade", "moon light", "far", "near", "fireflies"],
  arrangements: {
    stars: {
      count: 40,
      path: { x: -MOON.x, y: -70 - MOON.y },
      steps: [{ use: "scatter", knobs: { radius: 230, seed: 3 } }, { use: "twinkle", knobs: { amount: 0.35, period: 3.5 } }],
      each: { star: { kind: "form", properties: { radius: "0.8 + 1.5 * hash", points: 0, "fill.l": 0.93, "fill.c": 0.05, "fill.h": "60 + 220 * hash", alpha: 0.65 } } },
      reach: { hit: inTurn },
    },
    fireflies: {
      count: 16,
      path: { x: -MOON.x, y: 40 - MOON.y },
      steps: [{ use: "scatter", knobs: { radius: 170, seed: 8 } }, { use: "orbit", knobs: { radius: 16, period: 7, ripple: 5 } }, { use: "bob", knobs: { height: 10, period: 3.7, ripple: 3 } }],
      each: { fly: { kind: "glow", properties: { radius: 0, spread: 7, strength: "0.45 + 0.4 * hash", "fill.l": 0.9, "fill.c": 0.16, "fill.h": 105 } } },
      reach: { hit: inTurn },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    twinkles: { ...TAPPED, on: "stars (path)", knobs: { rise: 0.08, fall: 0.8 }, moves: [{ to: "stars › star (each).radius", scale: 2.6 }] },
    rises: { ...TAPPED, on: "fireflies (path)", knobs: { rise: 0.35, fall: 2.2 }, moves: [{ to: "fireflies › fly (each).y", scale: -70 }, { to: "fireflies › fly (each).spread", scale: 6 }] },
    drifting: { behaviour: "drifts", on: "fireflies (path)", knobs: { period: 14 }, moves: [{ to: "fireflies (path).x", from: "across", scale: 22 }, { to: "fireflies (path).y", from: "up", scale: 14 }] },
    glowing: { ...HELD, on: "moon", knobs: { build: 2, release: 2 }, moves: [{ to: "moon light.spread", scale: 40 }, { to: "moon shade.x", scale: -16 }, { to: "night.strength", scale: 0.12 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

/** The whole scene: its camera goes to the flower that is touched, and comes home as it sleeps. */
const WHOLE = {
  effects: { camera: { kind: "camera" } },
  properties: {},
  nodes: {},
  links: [],
  racks: { "goes to touch": focuses("camera", 0.5, { quick: 3.5, quiet: 9 }) },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const GARDEN: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  root: "scene",
  entities: {
    sky: { definition: SKY, racks: ["twinkles", "rises", "drifting", "glowing"], position: MOON },
    ...Object.fromEntries(Object.entries(FLOWERS).map(([name, its]) => {
      const definition = flower(name, its);
      return [name, { definition, racks: Object.keys(definition.racks!), position: { x: its.at, y: GROUND - its.tall } }];
    })),
    scene: { definition: WHOLE, racks: Object.keys(WHOLE.racks), position: { x: 0, y: 0 }, label: "whole scene" },
  },
};
