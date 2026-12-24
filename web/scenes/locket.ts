// Locket: opened by three things in turn, and it remembers how far you are.
// One chart of states holds the place, and each looks like the rings opened by
// then. The states inside the first (none, one, two, three) count its taps and
// start again if they stop. Nothing says what to do but the ring itself: it lights as
// it is given what it wants.
//
//   sealed   three taps: a lamp for each
//   warm     a hold of a second and a half: the ring fills as it lasts
//   tuned    four steady taps: the petals sway in time
//   open     the jewel. A hold of a second closes it
//
// The wrong touch shakes it and takes it back one ring; so does leaving it
// eight seconds.

import { chartRef, shareRef, type Condition, type EntityDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { after, chartBy, colour, heldFor, HOLDS, IN_TIME, LETS_GO, looks, played, TAPPED, TAPPED_ONLY } from "./build.ts";

const lamp = (i: number) => {
  const a = ((i - 1) / 3) * 2 * Math.PI - Math.PI / 2;
  return { kind: "disc", parent: "case", properties: { radius: { rest: 11 }, x: { rest: Math.cos(a) * 128 }, y: { rest: Math.sin(a) * 128 }, ...colour("fill", 0.36, 0.05, 280) } } as const;
};
/** Seconds of the hold it wants. */
const HOLD = 1.5;
/** No tap for a while. */
const PAUSED: Condition = { read: "tapRecent(hit)", test: "<", at: 0.6 };

type Moves = Parameters<typeof looks>[3];
const inState = (state: string, moves: Moves) => looks("", state, "case", moves);
const lit = (i: number): Moves => [{ to: `lamp ${i}.fill.l`, scale: 0.5 }, { to: `lamp ${i}.fill.c`, scale: 0.1 }, { to: `lamp ${i}.fill.h`, scale: -200 }, { to: `lamp ${i}.radius`, scale: 4 }];
const ALL_LIT: Moves = [1, 2, 3].flatMap(lit);
// What each ring opened adds to those before it.
const FIRST: Moves = [{ to: "outer.fill.l", scale: 0.12 }, { to: "outer.fill.c", scale: 0.05 }, { to: "outer.fill.h", scale: 80 }, { to: "halo.strength", scale: 0.1 }, { to: "voice.note", scale: 5 }];
const SECOND: Moves = [{ to: "warmth.radius", scale: 30 }, { to: "petals › petal (each).fill.l", scale: 0.16 }, { to: "halo.strength", scale: 0.12 }, { to: "voice.note", scale: 2 }];
const THIRD: Moves = [{ to: "petals › petal (each).y", scale: -44 }, { to: "petals (path).angle", scale: 90 }, { to: "petals (path).scale", scale: 0.12 }, { to: "inner.fill.l", scale: 0.12 }, { to: "shine.strength", scale: 0.75 }, { to: "shine.spread", scale: 40 }, { to: "jewel.radius", scale: 12 }, { to: "halo.strength", scale: 0.35 }, { to: "halo.spread", scale: 40 }, { to: "voice.note", scale: 5 }, { to: "voice.bright", scale: 4000 }];
/** All of them at once, each property moved once. */
const summed = (...all: readonly Moves[]): Moves => {
  const by = new Map<string, number>();
  for (const { to, scale = 1 } of all.flat()) by.set(to, +((by.get(to) ?? 0) + scale).toFixed(4));
  return [...by].map(([to, scale]) => ({ to, scale }));
};

const CASE: EntityDefinition = {
  components: {
    // Unseen: what shakes, and carries all of it.
    case: { kind: "pivot" },
    halo: { kind: "glow", parent: "case", properties: { radius: { rest: 100 }, spread: { rest: 50 }, strength: { rest: 0.06 }, ...colour("fill", 0.78, 0.14, 75) } },
    outer: { kind: "disc", parent: "case", properties: { radius: { rest: 150 }, ...colour("fill", 0.27, 0.045, 280) } },
    "lamp 1": lamp(1),
    "lamp 2": lamp(2),
    "lamp 3": lamp(3),
    middle: { kind: "disc", parent: "case", properties: { radius: { rest: 106 }, ...colour("fill", 0.35, 0.06, 285) } },
    // Fills as it is held, from the middle out to its ring.
    warmth: { kind: "disc", parent: "case", properties: { radius: { rest: 76 }, ...colour("fill", 0.72, 0.16, 50) } },
    inner: { kind: "disc", parent: "case", properties: { radius: { rest: 78 }, ...colour("fill", 0.24, 0.05, 285) } },
    shine: { kind: "glow", parent: "case", properties: { radius: { rest: 14 }, spread: { rest: 20 }, strength: { rest: 0 }, ...colour("fill", 0.85, 0.13, 180) } },
    jewel: { kind: "form", parent: "case", properties: { radius: { rest: 30 }, points: { rest: 6 }, pinch: { rest: 4 }, round: { rest: 6 }, ...colour("fill", 0.87, 0.12, 180) } },
    voice: played(BEHAVIOURS.Tremble!, undefined, { level: 0.6, note: 57, wave: 0, bright: 3500 }),
  },
  order: ["halo", "outer", "lamp 1", "lamp 2", "lamp 3", "middle", "warmth", "inner", "shine", "jewel", "petals"],
  arrangements: {
    // Closed over the jewel.
    petals: {
      parent: "case",
      count: 8,
      steps: [{ use: "ring", knobs: { radius: 34 } }, { use: "face out" }],
      each: { petal: { kind: "form", properties: { radius: 38, points: 2, pinch: 0.7, round: 0.7, "fill.l": 0.58, "fill.c": 0.13, "fill.h": 320 } } },
      gives: { hue: { along: "every other", points: [{ at: 0, value: 305 }, { at: 1, value: 335 }] } },
    },
  },
  properties: {},
  nodes: {
    // How far the hold it wants has got.
    held: { preset: "gate", input: "note", threshold: 0.05 },
    loose: { op: "compare", a: "held", test: "==", b: 0 },
    holding: { op: "age", reset: "loose", limit: 9 },
    share: { op: "divide", a: "holding", b: HOLD },
    whole: { op: "clamp", x: "share", min: 0, max: 1 },
    warming: { op: "multiply", a: "whole", b: shareRef("", "warm") },
    ticking: { preset: "oscillator", low: 0, high: 1, period: 1.2 },
    hint: { op: "multiply", a: "ticking", b: shareRef("", "tuned") },
    wrong: { op: "add", a: chartRef("", "refused"), b: chartRef("", "slipped") },
  },
  charts: {
    "": chartBy({
      // Its taps are counted by the states inside it, and only while it is sealed: a pause, and it starts again.
      sealed: { at: [0, 0], goes: [{ to: "warm", when: [{ read: chartRef("", "three"), test: ">", at: 0.5 }] }, { to: "refused", when: [heldFor(HOLD)] }] },
      none: { in: "sealed", at: [0, 0], comes: 0.3, goes: [{ to: "one", when: TAPPED_ONLY, all: true }] },
      one: { in: "sealed", at: [240, 0], comes: 0.15, goes: [{ to: "two", when: TAPPED_ONLY, all: true }, { to: "none", when: [PAUSED] }] },
      two: { in: "sealed", at: [240, 130], comes: 0.15, goes: [{ to: "three", when: TAPPED_ONLY, all: true }, { to: "none", when: [PAUSED] }] },
      three: { in: "sealed", at: [0, 130], comes: 0.15 },
      warm: { at: [300, 330], goes: [{ to: "tuned", when: [heldFor(HOLD)], over: 0.4 }, { to: "refused", when: TAPPED_ONLY, all: true }, { to: "sealed", when: [after(8), LETS_GO], all: true }] },
      tuned: { at: [300, 520], goes: [{ to: "open", when: [IN_TIME] }, { to: "slipped", when: [{ ...HOLDS, rises: true }] }, { to: "warm", when: [after(8), { read: "tapRecent(hit)", test: "<", at: 0.02 }], all: true }] },
      open: { at: [-90, 520], comes: 0.9, goes: [{ to: "sealed", when: [heldFor(1)] }] },
      // Back a ring, with a shake on the way.
      slipped: { at: [470, 425], goes: [{ to: "warm", when: [after(0.5)] }] },
      refused: { at: [90, 330], comes: 0.5, goes: [{ to: "sealed", when: [after(0.5)] }] },
    }),
  },
  links: [],
  racks: {
    one: inState("one", lit(1)),
    two: inState("two", [...lit(1), ...lit(2)]),
    three: inState("three", ALL_LIT),
    warm: inState("warm", [...ALL_LIT, ...FIRST]),
    slipped: inState("slipped", [...ALL_LIT, ...FIRST]),
    tuned: inState("tuned", [...ALL_LIT, ...summed(FIRST, SECOND)]),
    open: inState("open", [...ALL_LIT, ...summed(FIRST, SECOND, THIRD)]),
    fills: { behaviour: "eases", on: "warmth", in: { to: "warming" }, knobs: { time: 0.08 }, moves: [{ to: "warmth.radius", scale: 30 }] },
    shakes: { behaviour: "tremble", on: "case", in: { by: "wrong" }, moves: [{ to: "case.x", scale: 12 }, { to: "case.angle", scale: 3 }] },
    "in time": { behaviour: "swing", on: "petals (path)", in: { beat: "hit" }, knobs: { depth: 1, lapse: 1.5, settle: 0.5 }, moves: [{ to: "petals (path).angle", scale: 9 }] },
    pressed: { ...TAPPED, on: "case", knobs: { rise: 0.05, fall: 0.3 }, moves: [{ to: "case.scale", scale: -0.04 }, { to: "petals (path).scale", scale: 0.07 }] },
    turning: { behaviour: "spins", on: "jewel", in: { speed: 0.03 }, moves: [{ to: "jewel.angle", scale: 360 }] },
    // Tuned, it hints at a beat of its own.
    waits: { behaviour: "follows", on: "petals (path)", in: { value: "hint" }, moves: [{ to: "petals (path).scale", scale: 0.09 }] },
  },
  exposes: { properties: [], events: {} },
};

export const LOCKET: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: { locket: { definition: CASE, racks: Object.keys(CASE.racks!), position: { x: 0, y: 0 } } },
};
