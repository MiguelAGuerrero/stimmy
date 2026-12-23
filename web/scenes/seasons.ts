// Seasons: one tree and three state machines that run side by side, each with
// its own rules, and none knowing of the others. What is seen is where all of
// them are at once, four seasons by three weathers by day and night: snow is
// the winter's look of what the storm blows, and stars are only the night's.
//
//   season    spring, summer, autumn, winter: a tap goes on to the next
//   weather   clear, storm while it is held, and a while of settling after it
//   light     day; dusk after six seconds alone, then night; any touch, dawn

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, played, TAPPED, turning, whileIn } from "./build.ts";

const ROUND = 168;
const inside = { clip: "inside" } as const;
const branch = (x: number, y: number, angle: number, length: number, width: number) =>
  ({ kind: "form", parent: "trunk", properties: { points: { rest: 2 }, pinch: { rest: 1 }, round: { rest: 1 }, radius: { rest: length / 2 }, stretch: { rest: width / length }, x: { rest: x }, y: { rest: y }, angle: { rest: angle }, ...colour("fill", 0.4, 0.05, 50) } }) as const;
const ground = (x: number, y: number, l: number) =>
  ({ kind: "disc", ...inside, properties: { radius: { rest: 150 }, stretch: { rest: 1.8 }, x: { rest: x }, y: { rest: y + 150 }, ...colour("fill", l, 0.11, 140) } }) as const;
/** A colour gone to, whatever else has moved it. Not for a copy: there it is over what its layout gives. */
const toward = (property: string, l: number, c: number, h: number) => ([["l", l], ["c", c], ["h", h]] as const).map(([part, value]) => ({ to: `${property}.${part}`, blend: "mix" as const, toward: value }));
const LEAF = "leaves › leaf (each)";
const FLAKES = 26;

const TREE: EntityDefinition = {
  components: {
    air: { kind: "glow", properties: { radius: { rest: ROUND }, spread: { rest: 24 }, strength: { rest: 0.2 }, ...colour("fill", 0.75, 0.1, 230) } },
    sky: { kind: "disc", properties: { radius: { rest: ROUND }, ...colour("fill", 0.84, 0.07, 225) } },
    sun: { kind: "disc", ...inside, properties: { radius: { rest: 20 }, x: { rest: 92 }, y: { rest: -92 }, ...colour("fill", 0.96, 0.1, 95) } },
    "far ground": ground(-60, 74, 0.72),
    ground: ground(40, 92, 0.62),
    // Sways from its foot: all of the tree is on it.
    trunk: { kind: "pivot", ...inside, properties: { y: { rest: 112 } } },
    bole: branch(0, -58, 0, 150, 30),
    left: branch(-24, -104, -38, 92, 15),
    right: branch(26, -110, 36, 96, 15),
    // Over the leaves and the hills, under the edge: what the weather and the hour do to all of it.
    gloom: { kind: "disc", ...inside, blend: "multiply", properties: { radius: { rest: ROUND }, opacity: { rest: 0 }, ...colour("fill", 0.55, 0.05, 260) } },
    dark: { kind: "disc", ...inside, blend: "multiply", properties: { radius: { rest: ROUND }, opacity: { rest: 0 }, ...colour("fill", 0.36, 0.11, 275) } },
    edge: { kind: "ring", properties: { radius: { rest: ROUND }, alpha: { rest: 0.4 }, ...colour("fill", 0.9, 0.05, 230) } },
    voice: played({ slots: { rest: { how: "Breathe", spot: "release" }, touch: { how: "Once", spot: "attack" }, hold: { how: "Sparkle", spot: "release" } }, bends: {} }, undefined, { level: 0.4, note: 64, wave: 0, bright: 4500 }),
  },
  order: ["air", "sky", "stars", "sun", "far ground", "ground", "trunk", ...Array.from({ length: FLAKES }, (_, i) => `flake ${i + 1}`), "gloom", "dark", "edge"],
  arrangements: {
    leaves: {
      parent: "trunk",
      count: 34,
      path: { y: -140 },
      steps: [{ use: "seeds", knobs: { spread: 13 } }],
      each: { leaf: { kind: "disc", properties: { radius: "15 + 9 * hash", "fill.l": "0.8 + 0.09 * hash", "fill.c": 0.1, "fill.h": "350 + 14 * hash" } } },
      // From the finger on: a season arrives across the tree.
      reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: 0.5 }] } } },
    },
    stars: {
      count: 30,
      path: { clip: "inside", y: -70, opacity: 0 },
      steps: [{ use: "seeds", knobs: { spread: 24 } }],
      each: { star: { kind: "disc", properties: { radius: "0.8 + 1.4 * hash", "fill.l": 0.95, "fill.c": 0.03, "fill.h": 90 } } },
    },
  },
  repeats: {
    // What is in the air: each falls on its own clock, all of them as fast as the wind has it.
    flake: {
      count: FLAKES,
      components: { flake: { kind: "form", clip: "inside", properties: { radius: { rest: 6 }, points: { rest: 2 }, pinch: { rest: 0.8 }, round: { rest: 0.8 }, y: { rest: -175 }, x: { rest: -170 }, opacity: { rest: 0 }, ...colour("fill", 0.9, 0.08, 350) } } },
      nodes: {
        late: { op: "multiply", a: "@index", b: 0.7549 },
        at: { op: "add", a: "fall", b: "late" },
        down: { op: "wave", x: "at", shape: "saw" },
        aside: { op: "multiply", a: "@index", b: 0.5698 },
        drift: { op: "add", a: "aside", b: "blow" },
        over: { op: "wave", x: "drift", shape: "saw" },
        spin: { op: "multiply", a: "at", b: 720 },
      },
      links: [{ from: "down", to: "flake.y", scale: 350 }, { from: "over", to: "flake.x", scale: 340 }, { from: "spin", to: "flake.angle", scale: 1 }, { from: "airborne", to: "flake.opacity", scale: 1 }],
    },
  },
  properties: {},
  nodes: {
    // What they are told.
    landed: { preset: "gate", input: "hit" },
    held: { preset: "gate", input: "note", threshold: 0.05 },
    // A hold lands as a tap too: it is one only if it is let go before it is a hold.
    tapped: { op: "compare", a: "landed.off", test: ">", b: "held.on" },
    any: { op: "add", a: "hit", b: "note" },
    alone: { op: "age", reset: "any", limit: 9 },
    // Not before it was ever touched, when it has been alone for as long as can be: it opens by day.
    lasting: { op: "compare", a: "alone", test: ">=", b: 6 },
    since: { op: "compare", a: "alone", test: "<", b: 9 },
    left: { op: "multiply", a: "lasting", b: "since" },
    season: {
      initial: "spring",
      states: {
        spring: { phase: { phase: "hold", value: 0 }, on: { tapped: "summer" } },
        summer: { phase: { phase: "hold", value: 1 }, on: { tapped: "autumn" } },
        autumn: { phase: { phase: "hold", value: 2 }, on: { tapped: "winter" } },
        winter: { phase: { phase: "hold", value: 3 }, on: { tapped: "spring" } },
      },
    },
    // Its value is how much wind there is.
    weather: {
      initial: "clear",
      states: {
        clear: { phase: { phase: "ramp", to: 0, duration: 0.5, curve: "easeOut" }, on: { held: "storm" } },
        storm: { phase: { phase: "ramp", to: 1, duration: 1.4, curve: "easeIn" }, on: { "held.off": "settling" } },
        settling: { phase: { phase: "ramp", to: 0.25, duration: 3, curve: "easeOut" }, on: { held: "storm", done: "clear" } },
      },
    },
    // How dark it is.
    light: {
      initial: "day",
      states: {
        day: { phase: { phase: "hold", value: 0 }, on: { left: "dusk" } },
        dusk: { phase: { phase: "ramp", to: 1, duration: 5, curve: "easeInOut" }, on: { any: "dawn", done: "night" } },
        night: { phase: { phase: "hold", value: 1 }, on: { any: "dawn" } },
        dawn: { phase: { phase: "ramp", to: 0, duration: 1.6, curve: "easeOut" }, on: { done: "day" } },
      },
    },
    // Where two of them meet: something is always in the air in autumn and winter, and in any storm.
    gusts: { op: "multiply", a: "weather", b: 0.9 },
    leafy: { op: "multiply", a: "season=autumn", b: 0.55 },
    snowy: { op: "multiply", a: "season=winter", b: 0.8 },
    falling: { op: "add", a: "leafy", b: "snowy" },
    calmer: { op: "compare", a: "gusts", test: "<", b: "falling" },
    most: { op: "mix", a: "gusts", b: "falling", t: "calmer" },
    "airborne to": { expression: "eases", in: { to: "most" }, knobs: { time: 0.5 } },
    airborne: { op: "add", a: "airborne to.amount", b: 0 },
    "fall rate": { op: "mix", a: 0.09, b: 0.5, t: "weather" },
    "wind rate": { op: "mix", a: 0.012, b: 0.42, t: "weather" },
    ...turning("fall", "fall rate"),
    ...turning("blow", "wind rate"),
    ...turning("gust", 0.9),
    gusting: { op: "wave", x: "gust", shape: "sine" },
    bent: { op: "mix", a: 0.4, b: 1, t: "gusting" },
    leaning: { op: "multiply", a: "bent", b: "weather" },
  },
  links: [],
  racks: {
    breathing: { behaviour: "breathes", on: "trunk", knobs: { period: 6 }, moves: [{ to: "trunk.angle", scale: 2 }, { to: "leaves (path).scale", scale: 0.05 }] },
    touched: { ...TAPPED, on: "leaves (path)", knobs: { rise: 0.08, fall: 0.5 }, moves: [{ to: `${LEAF}.scale`, scale: 0.35, blend: "multiply" }] },
    // Season.
    summer: whileIn("season", "summer", "leaves (path)", 0.6, [{ to: `${LEAF}.fill.h`, scale: 148 }, { to: `${LEAF}.fill.l`, scale: -0.16 }, { to: `${LEAF}.fill.c`, scale: 0.05 }, { to: "leaves (path).scale", scale: 0.16 }, ...toward("ground.fill", 0.66, 0.15, 135), { to: "sky.fill.l", scale: -0.05 }, { to: "sky.fill.c", scale: 0.04 }, { to: "sun.radius", scale: 8 }, { to: "voice.note", scale: 3 }]),
    autumn: whileIn("season", "autumn", "leaves (path)", 0.6, [{ to: `${LEAF}.fill.h`, scale: 50 }, { to: `${LEAF}.fill.l`, scale: -0.12 }, { to: `${LEAF}.fill.c`, scale: 0.07 }, { to: "leaves (path).scale", scale: 0.02 }, ...toward("ground.fill", 0.6, 0.1, 80), ...toward("far ground.fill", 0.68, 0.1, 75), ...toward("sky.fill", 0.85, 0.06, 80), ...Array.from({ length: FLAKES }, (_, i) => toward(`flake ${i + 1}.fill`, 0.7, 0.17, 408)).flat(), { to: "voice.note", scale: -4 }]),
    winter: whileIn("season", "winter", "leaves (path)", 0.7, [{ to: `${LEAF}.scale`, scale: -1 }, ...toward("ground.fill", 0.95, 0.015, 235), ...toward("far ground.fill", 0.88, 0.025, 240), ...toward("sky.fill", 0.76, 0.03, 250), { to: "sun.radius", scale: -5 }, ...Array.from({ length: FLAKES }, (_, i) => [...toward(`flake ${i + 1}.fill`, 0.98, 0.01, 235), { to: `flake ${i + 1}.pinch`, scale: 5 }, { to: `flake ${i + 1}.radius`, scale: -2 }]).flat(), { to: "voice.note", scale: 12 }]),
    // Weather.
    blows: { behaviour: "follows", on: "trunk", in: { value: "weather" }, moves: [{ to: "gloom.opacity", scale: 0.85 }, { to: "sun.opacity", scale: -0.8 }, { to: "voice.level", scale: 0.3 }] },
    leans: { behaviour: "follows", on: "trunk", in: { value: "leaning" }, moves: [{ to: "trunk.angle", scale: 13 }, { to: "leaves (path).x", scale: 14 }, { to: "leaves (path).angle", scale: 12 }] },
    // Light.
    darkens: { behaviour: "follows", on: "sky", in: { value: "light" }, moves: [{ to: "dark.opacity", scale: 0.92 }, { to: "stars (path).opacity", scale: 1 }, { to: "sun.y", scale: 235 }, { to: "air.fill.h", scale: 45 }, { to: "air.strength", scale: -0.08 }, { to: "voice.bright", scale: -3000 }, { to: "voice.level", scale: -0.15 }] },
  },
  exposes: { properties: [], events: {} },
};

export const SEASONS: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: { tree: { definition: TREE, racks: Object.keys(TREE.racks!), position: { x: 0, y: 0 } } },
};
