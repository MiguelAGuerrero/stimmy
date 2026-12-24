// Seasons: one tree and three charts of states that run side by side, each with
// its own rules, and none knowing of the others. What is seen is where all of
// them are at once, four seasons by three weathers by day and night: snow is
// the winter's look of what the storm blows, and stars are only the night's.
//
//   season    spring, summer, autumn, winter: a tap goes on to the next
//   weather   clear, storm while it is held, and a while of settling after it
//   light     day; dusk after six seconds alone, then night; any touch, dawn

import { chartRef, shareRef, type Condition, type EntityDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { after, chartBy, colour, HOLDS, LETS_GO, looks, played, TAPPED, TAPPED_ONLY, TAPS, turning } from "./build.ts";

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

/** What each of the three is on. */
const [SEASON, WEATHER, LIGHT] = ["leaves (path)", "trunk", "sky"] as const;
/** Six seconds since `read`, and not for ever: never touched, it stays day. */
const leftBy = (read: string): readonly Condition[] => [{ read: `${read} in 8`, test: "<", at: 0.25 }, { read: `${read} in 8`, test: ">", at: 0.02 }];
type Moves = Parameters<typeof looks>[3];
const blown = (by: number): Moves => [{ to: "gloom.opacity", scale: 0.85 * by }, { to: "sun.opacity", scale: -0.8 * by }, { to: "voice.level", scale: 0.3 * by }];
const DARK: Moves = [{ to: "dark.opacity", scale: 0.92 }, { to: "stars (path).opacity", scale: 1 }, { to: "sun.y", scale: 235 }, { to: "air.fill.h", scale: 45 }, { to: "air.strength", scale: -0.08 }, { to: "voice.bright", scale: -3000 }, { to: "voice.level", scale: -0.15 }];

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
  // Each on what it is seen in first: the season on the leaves, the weather on the tree, the light on the sky.
  charts: {
    [SEASON]: chartBy({
      spring: { at: [0, 0], comes: 1.8, goes: [{ to: "summer", when: TAPPED_ONLY, all: true }] },
      summer: { at: [280, 0], comes: 1.8, goes: [{ to: "autumn", when: TAPPED_ONLY, all: true }] },
      autumn: { at: [280, 220], comes: 1.8, goes: [{ to: "winter", when: TAPPED_ONLY, all: true }] },
      winter: { at: [0, 220], comes: 2.1, goes: [{ to: "spring", when: TAPPED_ONLY, all: true }] },
    }),
    [WEATHER]: chartBy({
      clear: { at: [0, 0], comes: 0.5, goes: [{ to: "storm", when: [HOLDS] }] },
      storm: { at: [280, 0], comes: 1.4, goes: [{ to: "settling", when: [LETS_GO] }] },
      settling: { at: [140, 200], comes: 3, goes: [{ to: "storm", when: [HOLDS] }, { to: "clear", when: [after(3)] }] },
    }),
    [LIGHT]: chartBy({
      day: { at: [0, 0], goes: [
        { to: "dusk", when: [...leftBy("tapRecent(hit)"), { read: "holdRecent(note) in 6", test: "<", at: 0.02 }], all: true },
        { to: "dusk", when: leftBy("holdRecent(note)"), all: true },
      ] },
      dusk: { at: [280, 0], comes: 5, goes: [{ to: "dawn", when: [TAPS, HOLDS] }, { to: "night", when: [after(5)] }] },
      night: { at: [280, 220], goes: [{ to: "dawn", when: [TAPS, HOLDS] }] },
      dawn: { at: [0, 220], comes: 1.6, goes: [{ to: "day", when: [after(1.6)] }] },
    }),
  },
  nodes: {
    // Where two of them meet: something is always in the air in autumn and winter, and in any storm.
    // How much wind there is: all of it in a storm, and some while it settles.
    dying: { op: "multiply", a: shareRef(WEATHER, "settling"), b: 0.25 },
    wind: { op: "add", a: shareRef(WEATHER, "storm"), b: "dying" },
    gusts: { op: "multiply", a: "wind", b: 0.9 },
    leafy: { op: "multiply", a: chartRef(SEASON, "autumn"), b: 0.55 },
    snowy: { op: "multiply", a: chartRef(SEASON, "winter"), b: 0.8 },
    falling: { op: "add", a: "leafy", b: "snowy" },
    calmer: { op: "compare", a: "gusts", test: "<", b: "falling" },
    most: { op: "mix", a: "gusts", b: "falling", t: "calmer" },
    "airborne to": { expression: "eases", in: { to: "most" }, knobs: { time: 0.5 } },
    airborne: { op: "add", a: "airborne to.amount", b: 0 },
    "fall rate": { op: "mix", a: 0.09, b: 0.5, t: "wind" },
    "wind rate": { op: "mix", a: 0.012, b: 0.42, t: "wind" },
    ...turning("fall", "fall rate"),
    ...turning("blow", "wind rate"),
    ...turning("gust", 0.9),
    gusting: { op: "wave", x: "gust", shape: "sine" },
    bent: { op: "mix", a: 0.4, b: 1, t: "gusting" },
    leaning: { op: "multiply", a: "bent", b: "wind" },
  },
  links: [],
  racks: {
    breathing: { behaviour: "breathes", on: "trunk", knobs: { period: 6 }, moves: [{ to: "trunk.angle", scale: 2 }, { to: "leaves (path).scale", scale: 0.05 }] },
    touched: { ...TAPPED, on: "leaves (path)", knobs: { rise: 0.08, fall: 0.5 }, moves: [{ to: `${LEAF}.scale`, scale: 0.35, blend: "multiply" }] },
    // Season.
    summer: looks(SEASON, "summer", "leaves (path)", [{ to: `${LEAF}.fill.h`, scale: 148 }, { to: `${LEAF}.fill.l`, scale: -0.16 }, { to: `${LEAF}.fill.c`, scale: 0.05 }, { to: "leaves (path).scale", scale: 0.16 }, ...toward("ground.fill", 0.66, 0.15, 135), { to: "sky.fill.l", scale: -0.05 }, { to: "sky.fill.c", scale: 0.04 }, { to: "sun.radius", scale: 8 }, { to: "voice.note", scale: 3 }]),
    autumn: looks(SEASON, "autumn", "leaves (path)", [{ to: `${LEAF}.fill.h`, scale: 50 }, { to: `${LEAF}.fill.l`, scale: -0.12 }, { to: `${LEAF}.fill.c`, scale: 0.07 }, { to: "leaves (path).scale", scale: 0.02 }, ...toward("ground.fill", 0.6, 0.1, 80), ...toward("far ground.fill", 0.68, 0.1, 75), ...toward("sky.fill", 0.85, 0.06, 80), ...Array.from({ length: FLAKES }, (_, i) => toward(`flake ${i + 1}.fill`, 0.7, 0.17, 408)).flat(), { to: "voice.note", scale: -4 }]),
    winter: looks(SEASON, "winter", "leaves (path)", [{ to: `${LEAF}.scale`, scale: -1 }, ...toward("ground.fill", 0.95, 0.015, 235), ...toward("far ground.fill", 0.88, 0.025, 240), ...toward("sky.fill", 0.76, 0.03, 250), { to: "sun.radius", scale: -5 }, ...Array.from({ length: FLAKES }, (_, i) => [...toward(`flake ${i + 1}.fill`, 0.98, 0.01, 235), { to: `flake ${i + 1}.pinch`, scale: 5 }, { to: `flake ${i + 1}.radius`, scale: -2 }]).flat(), { to: "voice.note", scale: 12 }]),
    // Weather.
    storm: looks(WEATHER, "storm", "trunk", blown(1)),
    settling: looks(WEATHER, "settling", "trunk", blown(0.25)),
    leans: { behaviour: "follows", on: "trunk", in: { value: "leaning" }, moves: [{ to: "trunk.angle", scale: 13 }, { to: "leaves (path).x", scale: 14 }, { to: "leaves (path).angle", scale: 12 }] },
    // Light.
    dusk: looks(LIGHT, "dusk", "sky", DARK),
    night: looks(LIGHT, "night", "sky", DARK),
  },
  exposes: { properties: [], events: {} },
};

export const SEASONS: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: { tree: { definition: TREE, racks: Object.keys(TREE.racks!), position: { x: 0, y: 0 } } },
};
