// Wind bells: five of glass under a veranda, that no one plays
// (docs/voices-case-studies.md). Each hangs and swings as a weight does, at
// the pace its own cord gives it, and rings as it swings back through the
// middle, as loud as it was going. So there is no tune written anywhere: it is
// what the wind and five lengths of cord make of one another.
//
//   a finger    brushes past them, and each swings the way it went, as hard
//   a tap       knocks one; on the air, it is a puff of wind that opens from
//               there, with petals on it, and the bells swing away from it
//   a hold      is wind, more of it the longer it lasts, and petals on it
//   rung enough the lantern is lit, one ring at a time, and night comes down;
//               left alone, the evening comes back
//
// Each bell is a thing of its own, and tells the evening that it rang.

import { soundNumber } from "../../src/library/index.ts";
import type { ComponentUse, EntityDefinition, NodeDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { chartBy, colour, looks } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, each, everywhere, ridge, sounding } from "./pictured.ts";

const BELLS = [
  { x: -140, cord: 78, note: 81, hue: 25 },
  { x: -72, cord: 140, note: 74, hue: 215 },
  { x: 0, cord: 100, note: 86, hue: 130 },
  { x: 70, cord: 172, note: 77, hue: 330 },
  { x: 138, cord: 112, note: 79, hue: 75 },
] as const;
/** How far up the beam is they hang from. */
const BEAM = -246;

/** `id`: 1 on the step `of` comes to be more than `at`. */
const rising = (id: string, of: string, at: number): Record<string, NodeDefinition> => ({
  [`${id} is`]: { op: "compare", a: of, test: ">", b: at },
  [`${id} was`]: { op: "previous", x: `${id} is` },
  [id]: { op: "compare", a: `${id} is`, test: ">", b: `${id} was` },
});
/** The wind: a breath of it always, in gusts that cross from the left, and as much as a touch has raised. */
const wind = (late: number, often: number): Record<string, NodeDefinition> => ({
  dt: { op: "age", reset: 1 },
  clock: { op: "age", reset: 0 },
  "raised was": { op: "previous", x: "raised" },
  "raises by": { op: "multiply", a: "dt", b: 0.7 },
  raised: { op: "mix", a: "raised was", b: "touched", t: "raises by" },
  here: { op: "add", a: "clock", b: -late },
  "slow at": { op: "multiply", a: "here", b: 0.071 },
  "quick at": { op: "multiply", a: "here", b: often },
  slow: { op: "wave", x: "slow at", shape: "sine" },
  quick: { op: "wave", x: "quick at", shape: "sine" },
  gusts: { op: "multiply", a: "slow", b: "quick" },
  much: { op: "multiply", a: "raised", b: 7 },
  most: { op: "add", a: "much", b: 0.6 },
  wind: { op: "multiply", a: "gusts", b: "most" },
});

const bell = ({ cord, note, hue }: (typeof BELLS)[number], i: number): EntityDefinition => {
  // As a weight on a cord: the longer, the slower.
  const pull = -((2 * Math.PI / (0.95 + cord / 150)) ** 2);
  const glass = (l: number, c: number, alpha: number) => ({ ...colour("fill", l, c, hue), alpha: { rest: alpha } });
  const components: Record<string, ComponentUse> = {
    reach: { kind: "ring", properties: { radius: { rest: 34 }, tall: { rest: 1.9 }, y: { rest: 22 }, alpha: { rest: 0 } } },
    hangs: { kind: "pivot", properties: { y: { rest: -cord } } },
    cord: { kind: "free", parent: "hangs", properties: { radius: { rest: cord / 28 }, corners: { rest: 4 }, tall: { rest: 20 }, stretch: { rest: 32 / cord }, y: { rest: cord / 2 - 14 }, alpha: { rest: 0.7 }, ...colour("fill", 0.85, 0.05, 60) } },
    halo: { kind: "glow", parent: "hangs", properties: { radius: { rest: 12 }, spread: { rest: 26 }, strength: { rest: 0.12 }, y: { rest: cord }, ...colour("fill", 0.8, 0.13, hue) } },
    // The clapper's cord and the paper the wind takes, a little after the bell.
    paper: { kind: "pivot", parent: "hangs", properties: { y: { rest: cord + 12 } } },
    thread: { kind: "free", parent: "paper", properties: { radius: { rest: 13 }, corners: { rest: 4 }, tall: { rest: 2 }, stretch: { rest: 0.07 }, y: { rest: 18 }, ...colour("fill", 0.8, 0.05, 60) } },
    strip: { kind: "free", parent: "paper", properties: { radius: { rest: 33 }, corners: { rest: 4 }, stretch: { rest: 0.36 }, y: { rest: 56 }, rounding: { rest: 2 }, ...colour("fill", 0.9, 0.055, hue) } },
    band: { kind: "free", parent: "paper", properties: { radius: { rest: 33 }, corners: { rest: 4 }, stretch: { rest: 0.36 }, tall: { rest: 0.16 }, y: { rest: 73 }, ...colour("fill", 0.62, 0.17, hue) } },
    mark: { kind: "disc", parent: "paper", properties: { radius: { rest: 4.5 }, y: { rest: 46 }, ...colour("fill", 0.62, 0.17, hue) } },
    clapper: { kind: "disc", parent: "paper", properties: { radius: { rest: 5 }, y: { rest: 0 }, ...colour("fill", 0.95, 0.05, hue) } },
    // The glass: thin, brighter to one side, with a flower painted on it.
    glass: { kind: "form", parent: "hangs", properties: { radius: { rest: 30 }, points: { rest: 4 }, pinch: { rest: 2 }, round: { rest: 2 }, tall: { rest: 0.9 }, y: { rest: cord }, ...glass(0.85, 0.09, 0.42), strokeWidth: { rest: 2 }, ...colour("stroke", 0.95, 0.06, hue) } },
    shine: { kind: "glow", parent: "glass", clip: "inside", properties: { spread: { rest: 15 }, strength: { rest: 0.55 }, x: { rest: -13 }, y: { rest: -11 }, ...colour("fill", 0.95, 0.05, hue) } },
    lip: { kind: "disc", parent: "hangs", properties: { radius: { rest: 19 }, tall: { rest: 0.2 }, y: { rest: cord + 24 }, ...colour("fill", 0.35, 0.08, hue), strokeWidth: { rest: 2 }, ...colour("stroke", 0.97, 0.04, hue) } },
    cap: { kind: "disc", parent: "hangs", properties: { radius: { rest: 5 }, tall: { rest: 0.7 }, y: { rest: cord - 28 }, ...colour("fill", 0.95, 0.05, hue) } },
    rings: { kind: "voice", strikes: ["rang"], properties: { level: { rest: 0 }, note: { rest: note }, wave: { rest: soundNumber("glass") }, bright: { rest: 6500 }, strike: { rest: 0.95 }, ring: { rest: 2.8 }, space: { rest: 0.6 }, echo: { rest: 0.18 } } },
  };
  return {
    components,
    order: ["reach", "halo", "cord", "thread", "strip", "band", "mark", "lip", "clapper", "glass", "shine", "flower", "cap"],
    arrangements: {
      flower: {
        parent: "glass",
        count: 5,
        path: { x: 6, y: 5 },
        steps: [{ use: "ring", knobs: { radius: 6 } }],
        each: { petal: { kind: "disc", properties: { radius: 4.4, "fill.l": 0.7, "fill.c": 0.19, "fill.h": hue + 20 } } },
      },
    },
    properties: {},
    nodes: {
      // Gusts nearly as often as it swings, so they add up, and then do not.
      ...wind(i * 1.1, 0.9 / (0.95 + cord / 150)),
      // Brushed: as far as the finger went since the step before, if it was near.
      "finger was": { op: "previous", x: "finger" },
      "across was": { op: "previous", x: "fingerAcross" },
      "minus was": { op: "multiply", a: "across was", b: -1 },
      "went at all": { op: "add", a: "fingerAcross", b: "minus was" },
      "went while there": { op: "multiply", a: "went at all", b: "finger was" },
      went: { op: "multiply", a: "went while there", b: "finger" },
      "x two": { op: "multiply", a: "fingerAcross", b: "fingerAcross" },
      "y two": { op: "multiply", a: "fingerUp", b: "fingerUp" },
      "x far": { op: "multiply", a: "x two", b: -26 },
      "y far": { op: "multiply", a: "y two", b: -9 },
      far: { op: "add", a: "x far", b: "y far" },
      nearly: { op: "add", a: "far", b: 1 },
      near: { op: "clamp", x: "nearly", min: 0, max: 1 },
      "went near": { op: "multiply", a: "went", b: "near" },
      brushed: { op: "multiply", a: "went near", b: 7 },
      ...rising("tapped", "hit", 0.05),
      "from there": { op: "compare", a: "tapAcross", test: "<", b: 0 },
      aside: { op: "mix", a: -2.1, b: 2.1, t: "from there" },
      knocked: { op: "multiply", a: "tapped", b: "aside" },
      // The swing itself: pulled back by its weight, slowed by the air.
      "at was": { op: "previous", x: "at", initial: 0.02 * (i - 2) },
      "speed was": { op: "previous", x: "speed" },
      weight: { op: "multiply", a: "at was", b: pull },
      air: { op: "multiply", a: "speed was", b: -0.34 },
      "back and air": { op: "add", a: "weight", b: "air" },
      pushes: { op: "add", a: "back and air", b: "wind" },
      gains: { op: "multiply", a: "pushes", b: "dt" },
      "gains, brushed": { op: "add", a: "gains", b: "brushed" },
      puffed: { op: "multiply", a: "puff", b: 1.8 },
      touches: { op: "add", a: "knocked", b: "puffed" },
      "gains, all": { op: "add", a: "gains, brushed", b: "touches" },
      "speed now": { op: "add", a: "speed was", b: "gains, all" },
      speed: { op: "clamp", x: "speed now", min: -4, max: 4 },
      moves: { op: "multiply", a: "speed", b: "dt" },
      "at now": { op: "add", a: "at was", b: "moves" },
      at: { op: "clamp", x: "at now", min: -1.1, max: 1.1 },
      // Rung on the way through the middle, one way only, and not by a mere stir.
      ...rising("through", "at", 0),
      hard: { op: "add", a: "speed", b: -0.3 },
      "hard enough": { op: "compare", a: "hard", test: ">", b: 0 },
      rung: { op: "multiply", a: "through", b: "hard enough" },
      "how hard": { op: "multiply", a: "hard", b: 0.42 },
      strength: { op: "clamp", x: "how hard", min: 0.12, max: 1 },
      beat: { op: "multiply", a: "rung", b: "strength" },
      swings: { op: "multiply", a: "at", b: -57.3 },
      "paper was": { op: "previous", x: "paper at" },
      "paper by": { op: "multiply", a: "dt", b: 5 },
      "paper to": { op: "multiply", a: "speed", b: -14 },
      "paper at": { op: "mix", a: "paper was", b: "paper to", t: "paper by" },
    },
    links: [
      { from: "swings", to: "hangs.angle", scale: 1 },
      { from: "paper at", to: "paper.angle", scale: -1 },
    ],
    racks: {
      glows: { behaviour: "pulse", on: "halo", in: { beat: "beat" }, knobs: { rise: 0.03, fall: 1.1 }, moves: [{ to: "halo.strength", scale: 0.8 }, { to: "halo.spread", scale: 26 }, { to: "glass.alpha", scale: 0.4 }, { to: "flower (path).scale", scale: 0.35 }] },
      sways: { behaviour: "breathes", on: "paper", knobs: { period: 2.3 + i * 0.4 }, moves: [{ to: "paper.angle", scale: 5 }] },
    },
    exposes: { properties: [], events: { rang: { when: "rung", carry: { strength: "strength" } } } },
  };
};

const EVENING: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.42, 0.105, 300),
    glow: { kind: "glow", properties: { spread: { rest: 170 }, stretch: { rest: 5 }, strength: { rest: 0.95 }, y: { rest: 190 }, ...colour("fill", 0.8, 0.15, 45) } },
    moon: { kind: "disc", properties: { radius: { rest: 46 }, x: { rest: 78 }, y: { rest: 60 }, ...colour("fill", 0.93, 0.05, 75) } },
    "moon light": { kind: "glow", parent: "moon", anchor: "edge", properties: { spread: { rest: 60 }, strength: { rest: 0.3 }, ...colour("fill", 0.85, 0.09, 60) } },
    // The veranda: its beam, its posts, its rail.
    beam: { kind: "free", properties: { radius: { rest: 620 }, corners: { rest: 4 }, stretch: { rest: 3 }, tall: { rest: 0.17 }, y: { rest: BEAM - 74 }, ...colour("fill", 0.17, 0.045, 35) } },
    edge: { kind: "free", properties: { radius: { rest: 620 }, corners: { rest: 4 }, stretch: { rest: 3 }, tall: { rest: 0.05 }, y: { rest: BEAM - 21 }, ...colour("fill", 0.3, 0.075, 40) } },
    rail: { kind: "free", properties: { radius: { rest: 620 }, corners: { rest: 4 }, stretch: { rest: 3 }, tall: { rest: 0.05 }, y: { rest: 246 }, ...colour("fill", 0.24, 0.06, 35) } },
    floor: { kind: "free", properties: { radius: { rest: 620 }, corners: { rest: 4 }, stretch: { rest: 3 }, tall: { rest: 0.13 }, y: { rest: 372 }, ...colour("fill", 0.15, 0.04, 35) } },
    // The lantern on the rail.
    warm: { kind: "glow", properties: { radius: { rest: 14 }, spread: { rest: 80 }, strength: { rest: 0.03 }, x: { rest: -112 }, y: { rest: 204 }, ...colour("fill", 0.8, 0.15, 60) } },
    foot: { kind: "free", properties: { radius: { rest: 24 }, corners: { rest: 4 }, tall: { rest: 0.24 }, x: { rest: -112 }, y: { rest: 237 }, ...colour("fill", 0.16, 0.04, 35) } },
    lantern: { kind: "free", properties: { radius: { rest: 42 }, corners: { rest: 4 }, stretch: { rest: 0.82 }, tall: { rest: 1 }, rounding: { rest: 14 }, x: { rest: -112 }, y: { rest: 204 }, ...colour("fill", 0.42, 0.1, 45), strokeWidth: { rest: 2 }, ...colour("stroke", 0.2, 0.05, 35) } },
    flame: { kind: "glow", parent: "lantern", clip: "inside", properties: { spread: { rest: 24 }, tall: { rest: 1.3 }, strength: { rest: 0 }, y: { rest: 6 }, ...colour("fill", 0.95, 0.12, 80) } },
    hat: { kind: "free", properties: { radius: { rest: 26 }, corners: { rest: 4 }, tall: { rest: 0.2 }, x: { rest: -112 }, y: { rest: 172 }, ...colour("fill", 0.16, 0.04, 35) } },
    air: sounding("wind", 0.05, 1900, 57),
    night: sounding("crickets", 0, 9000),
  },
  order: ["reach", "sky", "glow", "stars", "moon light", "moon", "hills", "land", "petals", "puffs", "warm", "rail", "floor", "foot", "lantern", "flame", "ribs", "hat", "beam", "edge"],
  arrangements: {
    stars: {
      count: 60,
      path: { y: -90, opacity: 0 },
      steps: [{ set: { x: "1100 * (hash(i + 1) - 0.5)", y: "300 * (hash(i + 80) - 0.5)" } }, { use: "twinkle", knobs: { amount: 0.4, period: 4 } }],
      each: { star: { kind: "disc", properties: { radius: "0.7 + 1.1 * hash", "fill.l": 0.95, "fill.c": 0.04, "fill.h": "200 + 100 * hash" } } },
    },
    ribs: { count: 4, path: { x: -112, y: 204 }, steps: [{ set: { y: "13 * (i - 1.5)" } }], each: { rib: { kind: "free", properties: { radius: 33, stretch: 1.04, tall: 0.05, corners: 4, "fill.l": 0.25, "fill.c": 0.07, "fill.h": 40, alpha: 0.6 } } } },
    hills: ridge(4, 118, 66, 0.4, 0.105, 320),
    land: ridge(9, 178, 44, 0.25, 0.075, 305),
    puffs: {
      count: 5,
      emits: { life: 1.8, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)", out: "1 - (1 - t) ^ 2.5" } }],
      each: {
        air: { ...each("twirl", [0.95, 0.05, 50], [0.7, 0.11, 330], { radius: "28 + 120 * out", angle: "150 * out + 360 * hash(throw)", alpha: "0.6 * min(1, t * 14) * (1 - t) ^ 1.5" }), blend: "screen" },
        ...Object.fromEntries(Array.from({ length: 9 }, (_, k) => {
          const way = `(rad(${40 * k} + 30 * hash(throw * 9 + ${k})) + 1.1 * out)`;
          const far = `(12 + (70 + 85 * hash(throw * 9 + ${k + 20})) * out)`;
          return [`petal ${k + 1}`, { kind: "form", properties: { x: `${far} * cos${way}`, y: `${far} * sin${way} + 50 * t * t`, radius: `10 + 5 * hash(throw * 9 + ${k + 40})`, points: 2, pinch: 0.8, round: 0.8, stretch: `0.35 + 0.5 * wave(age * 0.9 + ${k / 9})`, angle: `${70 * k} + 220 * out`, "fill.l": 0.8, "fill.c": 0.15, "fill.h": 350 + 3 * k, alpha: "min(1, t * 20) * min(1, 2.5 * (1 - t))" } }];
        })),
      },
    },
    petals: {
      count: 40,
      emits: { life: 6, rate: 1.2 },
      steps: [{ set: { x: "-330 + 118 * age + 260 * (hash(throw * 7 + 3) - 0.5)", y: "420 * (hash(throw * 7 + 1) - 0.62) + 26 * age + 20 * sin(1.6 * age + throw)", angle: "360 * hash(throw * 7 + 2) + 110 * age" } }],
      each: { petal: { kind: "form", properties: { radius: "5 + 4 * hash(throw * 7 + 4)", points: 2, pinch: 0.8, round: 0.8, stretch: "0.35 + 0.5 * wave(age * 0.7 + throw)", "fill.l": 0.86, "fill.c": 0.09, "fill.h": "350 + 25 * hash(throw * 7 + 5)", alpha: "min(1, 6 * t) * min(1, 6 * (1 - t))" } } },
    },
  },
  properties: {},
  nodes: {
    ...wind(0, 0.5),
    // What a tap on the air is to each bell: away from it, and less the farther off it is.
    ...written({
      puffs: "hit > 0.05 and was(hit) <= 0.05",
      ...Object.fromEntries(BELLS.flatMap(({ x }, i) => [[`off${i + 1}`, `${x / 300} - hitAcross`], [`puff${i + 1}`, `(2 * (off${i + 1} >= 0) - 1) * (1 - 0.6 * min(1, abs(off${i + 1})))`]])),
    }),
    // Every ring lights the lantern a little, and it burns down by itself.
    "light was": { op: "previous", x: "light" },
    "burns by": { op: "multiply", a: "dt", b: -0.055 },
    burns: { op: "multiply", a: "light was", b: "burns by" },
    burnt: { op: "add", a: "light was", b: "burns" },
    "a ring": { op: "multiply", a: "rung", b: 0.035 },
    kindled: { op: "add", a: "burnt", b: "a ring" },
    light: { op: "clamp", x: "kindled", min: 0, max: 1 },
  },
  charts: {
    "": chartBy({
      evening: { at: [0, 0], comes: 7, goes: [{ to: "nightfall", when: [{ read: "light", test: ">", at: 0.72 }] }] },
      nightfall: { at: [260, 0], comes: 5, goes: [{ to: "evening", when: [{ read: "light", test: "<", at: 0.18 }] }] },
    }),
  },
  links: [
    { from: "light", to: "flame.strength", scale: 1 },
    { from: "light", to: "warm.strength", scale: 0.55 },
    { from: "light", to: "lantern.fill.l", scale: 0.34 },
    { from: "light", to: "lantern.fill.c", scale: 0.07 },
    { from: "raised", to: "petals (path).rate", scale: 7 },
    { from: "raised", to: "air.level", scale: 0.4 },
    { from: "raised", to: "air.note", scale: 7 },
  ],
  racks: {
    falls: looks("", "nightfall", "sky", [{ to: "sky.fill.l", scale: -0.24 }, { to: "sky.fill.h", scale: -32 }, { to: "glow.strength", scale: -0.55 }, { to: "glow.fill.h", scale: -100 }, { to: "stars (path).opacity", scale: 1 }, { to: "moon.y", scale: -90 }, { to: "moon.fill.l", scale: 0.04 }, { to: "hills › hill (each).fill.l", scale: -0.17 }, { to: "land › hill (each).fill.l", scale: -0.12 }, { to: "night.level", scale: 0.13 }]),
    flickers: { behaviour: "drifts", on: "flame", knobs: { period: 1.7 }, moves: [{ to: "flame.x", from: "across", scale: 5 }, { to: "flame.y", from: "up", scale: -5 }] },
  },
  exposes: { properties: [], events: { puffed: { when: "puffs", carry: Object.fromEntries(BELLS.map((_, i) => [`puff${i + 1}`, `puff${i + 1}`])) } } },
};

export const WIND_BELLS: SceneDefinition = {
  inputs: { ...DEFAULT_INPUTS, rung: { shape: "moment", meaning: "one of the bells rang", label: "rung" }, puff: { shape: "direction", meaning: "a puff of wind that reaches it, from the left or the right", label: "puff" } },
  entities: {
    evening: { definition: EVENING, racks: Object.keys(EVENING.racks!), position: { x: 0, y: 0 } },
    ...Object.fromEntries(BELLS.map((it, i) => {
      const definition = bell(it, i);
      return [`bell ${i + 1}`, { definition, racks: Object.keys(definition.racks!), position: { x: it.x, y: BEAM + it.cord } }];
    })),
  },
  routes: BELLS.flatMap((_, i) => [
    { from: `bell ${i + 1}`, on: "rang", give: { to: "evening", input: "rung", value: 1 } },
    { from: "evening", on: "puffed", give: { to: `bell ${i + 1}`, input: "puff", value: `puff${i + 1}` } },
  ]),
};
