// Locket: opened by three things in turn, and it remembers how far you are.
// One machine (`stage`) holds the place, and its value, 0 to 3, is all that is
// seen of it: each ring opens over its own part of that. A second machine
// inside the first (`count`) counts the taps of the first ring and starts
// again if they stop. Nothing says what to do but the ring itself: it lights as
// it is given what it wants.
//
//   sealed   three taps: a lamp for each
//   warm     a hold of a second and a half: the ring fills as it lasts
//   tuned    four steady taps: the petals sway in time
//   open     the jewel. A hold of a second closes it
//
// The wrong touch shakes it and takes it back one ring; so does leaving it
// eight seconds.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, played, TAPPED, whileIn } from "./build.ts";

/** One if all are so: flags multiplied. */
const and = (a: string, b: string) => ({ op: "multiply", a, b }) as const;
const at = (stage: string) => `stage=${stage}`;
const to = (value: number) => ({ phase: "ramp", to: value, duration: 0.7, curve: "easeInOut" }) as const;
const lamp = (i: number) => {
  const a = ((i - 1) / 3) * 2 * Math.PI - Math.PI / 2;
  return { kind: "disc", parent: "case", properties: { radius: { rest: 11 }, x: { rest: Math.cos(a) * 128 }, y: { rest: Math.sin(a) * 128 }, ...colour("fill", 0.36, 0.05, 280) } } as const;
};
/** How far the machine is through one ring, 0 to 1. */
const part = (n: number) => ({ [`past ${n}`]: { op: "add", a: "stage", b: -n }, [`ring ${n + 1}`]: { op: "clamp", x: `past ${n}`, min: 0, max: 1 } }) as const;
const opens = (ring: number, moves: Parameters<typeof whileIn>[4]) => ({ behaviour: "follows", on: "case", in: { value: `ring ${ring}` }, moves }) as const;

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
    // A hold lands as a tap too, and is one only if it is let go before it is a hold.
    landed: { preset: "gate", input: "hit" },
    held: { preset: "gate", input: "note", threshold: 0.05 },
    tapped: { op: "compare", a: "landed.off", test: ">", b: "held.on" },
    taps: { op: "history", when: "landed.on", size: 4 },
    beat: { preset: "steadyBeat", from: "taps" },
    loose: { op: "compare", a: "held", test: "==", b: 0 },
    holding: { op: "age", reset: "loose", limit: 9 },
    warmed: { op: "compare", a: "holding", test: ">=", b: 1.5 },
    any: { op: "add", a: "hit", b: "note" },
    alone: { op: "age", reset: "any", limit: 9 },
    left: { op: "compare", a: "alone", test: ">=", b: 8 },
    pausing: { op: "compare", a: "alone", test: ">=", b: 1.6 },
    // Where it was a step ago: what the machine is told may depend on where it is, but not on where that takes it.
    "was sealed": { op: "previous", x: at("sealed"), initial: 1 },
    "was tuned": { op: "previous", x: at("tuned") },
    "was open": { op: "previous", x: at("open") },
    // Counted only while it is sealed; a pause, or going on, and it starts again.
    counted: and("tapped", "was sealed"),
    unsealed: { op: "compare", a: "was sealed", test: "==", b: 0 },
    over: { op: "add", a: "unsealed", b: "pausing" },
    count: {
      initial: "none",
      states: {
        none: { phase: { phase: "hold", value: 0 }, on: { counted: "one" } },
        one: { phase: { phase: "ramp", to: 1, duration: 0.15, curve: "easeOut" }, on: { over: "none", counted: "two" } },
        two: { phase: { phase: "ramp", to: 2, duration: 0.15, curve: "easeOut" }, on: { over: "none", counted: "three" } },
        three: { phase: { phase: "ramp", to: 3, duration: 0.15, curve: "easeOut" }, on: { over: "none" } },
      },
    },
    // In time only since this ring came round: the fourth of its own taps.
    waiting: { op: "compare", a: "was tuned", test: "==", b: 0 },
    since: { op: "age", reset: "waiting", limit: 9 },
    bar: { op: "multiply", a: "beat.interval", b: 3 },
    whole: { op: "compare", a: "since", test: ">", b: "bar" },
    ontime: and("landed.on", "beat"),
    sounded: and("ontime", "whole"),
    stage: {
      initial: "sealed",
      states: {
        sealed: { phase: to(0), on: { "count=three": "warm", warmed: "refused" } },
        warm: { phase: to(1), on: { warmed: "tuned", tapped: "refused", left: "sealed" } },
        tuned: { phase: to(2), on: { sounded: "open", "held.on": "slipped", left: "warm" } },
        open: { phase: to(3), on: { closing: "sealed" } },
        // Back a ring, with a shake on the way.
        slipped: { phase: { phase: "ramp", to: 1, duration: 0.5, curve: "easeOut" }, on: { done: "warm" } },
        refused: { phase: { phase: "ramp", to: 0, duration: 0.5, curve: "easeOut" }, on: { done: "sealed" } },
      },
    },
    // Open, a new hold closes it.
    shut: { op: "compare", a: "was open", test: "==", b: 0 },
    openFor: { op: "age", reset: "shut", limit: 9 },
    newly: { op: "compare", a: "holding", test: "<", b: "openFor" },
    firmly: { op: "compare", a: "holding", test: ">=", b: 1 },
    closing: and("newly", "firmly"),
    ...part(0),
    ...part(1),
    ...part(2),
    // Each lamp by the count, and all of them once past it.
    "lit low": { op: "compare", a: "count", test: "<", b: "ring 1 lamps" },
    lit: { op: "mix", a: "count", b: "ring 1 lamps", t: "lit low" },
    "ring 1 lamps": { op: "multiply", a: "ring 1", b: 3 },
    "lit 1": { op: "clamp", x: "lit", min: 0, max: 1 },
    "past one": { op: "add", a: "lit", b: -1 },
    "lit 2": { op: "clamp", x: "past one", min: 0, max: 1 },
    "past two": { op: "add", a: "lit", b: -2 },
    "lit 3": { op: "clamp", x: "past two", min: 0, max: 1 },
    // How far the hold it wants has got.
    share: { op: "divide", a: "holding", b: 1.5 },
    whileWarm: and("share", at("warm")),
    "warming low": { op: "compare", a: "whileWarm", test: "<", b: "ring 2" },
    warming: { op: "mix", a: "whileWarm", b: "ring 2", t: "warming low" },
    filled: { op: "clamp", x: "warming", min: 0, max: 1 },
    ticking: { preset: "oscillator", low: 0, high: 1, period: 1.2 },
    hint: and("ticking", at("tuned")),
    wrong: { op: "add", a: at("refused"), b: at("slipped") },
  },
  links: [],
  racks: {
    ...Object.fromEntries([1, 2, 3].map((i) => [`lights ${i}`, { behaviour: "follows", on: `lamp ${i}`, in: { value: `lit ${i}` }, moves: [{ to: `lamp ${i}.fill.l`, scale: 0.5 }, { to: `lamp ${i}.fill.c`, scale: 0.1 }, { to: `lamp ${i}.fill.h`, scale: -200 }, { to: `lamp ${i}.radius`, scale: 4 }] }])),
    fills: { behaviour: "eases", on: "warmth", in: { to: "filled" }, knobs: { time: 0.08 }, moves: [{ to: "warmth.radius", scale: 30 }] },
    "first opens": opens(1, [{ to: "outer.fill.l", scale: 0.12 }, { to: "outer.fill.c", scale: 0.05 }, { to: "outer.fill.h", scale: 80 }, { to: "halo.strength", scale: 0.1 }, { to: "voice.note", scale: 5 }]),
    "second opens": opens(2, [{ to: "petals › petal (each).fill.l", scale: 0.16 }, { to: "halo.strength", scale: 0.12 }, { to: "voice.note", scale: 2 }]),
    "third opens": opens(3, [{ to: "petals › petal (each).y", scale: -44 }, { to: "petals (path).angle", scale: 90 }, { to: "petals (path).scale", scale: 0.12 }, { to: "inner.fill.l", scale: 0.12 }, { to: "shine.strength", scale: 0.75 }, { to: "shine.spread", scale: 40 }, { to: "jewel.radius", scale: 12 }, { to: "halo.strength", scale: 0.35 }, { to: "halo.spread", scale: 40 }, { to: "voice.note", scale: 5 }, { to: "voice.bright", scale: 4000 }]),
    refused: { behaviour: "tremble", on: "case", in: { by: "wrong" }, moves: [{ to: "case.x", scale: 12 }, { to: "case.angle", scale: 3 }] },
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
