// Ripples: a pond at night, looked down into. Lilies float on it and rock as
// what passes under them reaches them; a koi swims below, wandering by itself
// and coming to a finger; and what lands on the water spreads as rings, from
// where it lands. The rings are a template, a stone and each drop of rain one
// instance of it; the koi is a string of discs, each doing what the one
// before it did, a little later.
//
//   a tap     a stone: rings from where it lands, and the lilies rock in turn
//   a hold    rain, harder the longer
//   a drag    the koi comes, and the water is stirred behind it
//   build-up  the rings spread wider
//   left alone  a drop now and then, heard as a note and seen as rings
//
// It has a harmony (web/sources/harmony.ts): what it plays goes to the chord
// of the moment, and the water leans bluer and greener with it. Its voices
// sound in the scene's room, and its notes are repeated (web/audio/space.ts).
//
// Relationships tried: spawning at a place, a wave felt by what floats on it (a
// delay by distance), a body made of delays, and depth by what is over what.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { FORMS } from "../../src/library/index.ts";
import { DEFAULT_INPUTS, HARMONY } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, every, FOLLOWS, HELD, MUSES, played, scatter, soundOf, TAPPED } from "./build.ts";

/** How far out a touch at the pond's edge is, and what a tap's place is a share of. */
const EDGE = 190;
const { points, pinch, round } = FORMS.petal!;
const PETAL = { points, pinch, round } as const;
/** Seconds a ring takes to the farthest lily. */
const ACROSS = 1.1;
/** The koi: how many discs, and how many seconds its tail is behind its head, wandering and led. */
const KOI = { discs: 30, wanders: 2.4, led: 0.5 } as const;
const late = { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: KOI.led }] } } as const;
/** Seconds a figure of eight takes it, and what a disc is behind on it, as a share of a period. */
const LOOP = 22;
const behind = (period: number) => `${-KOI.wanders / period} * u`;
/** Where it is red on white: a cap, a saddle and a patch by the tail. */
const RED = "((u > 0.07 and u < 0.16) or (u > 0.32 and u < 0.56) or (u > 0.72 and u < 0.82))";
const outward = { delay: { along: "touch", points: [{ at: 0, value: 0.1 }, { at: 1, value: ACROSS }] } } as const;

export const POND = {
  components: {
    // Faint, wide: a touch anywhere on it is on the pond.
    edge: { kind: "ring", properties: { radius: { rest: EDGE }, alpha: { rest: 0 } } },
    water: { kind: "glow", properties: { spread: { rest: 210 }, strength: { rest: 0.4 }, ...colour("fill", 0.4, 0.1, 225) } },
    deep: { kind: "glow", properties: { spread: { rest: 100 }, strength: { rest: 0.12 }, x: { rest: 70 }, y: { rest: 90 }, ...colour("fill", 0.45, 0.12, 175) } },
    // The moon on it, broken by whatever moves the water.
    moon: { kind: "disc", properties: { radius: { rest: 25 }, x: { rest: 92 }, y: { rest: -104 }, opacity: { rest: 0.55 }, ...colour("fill", 0.93, 0.05, 100) } },
    "moon light": { kind: "glow", properties: { spread: { rest: 40 }, strength: { rest: 0.22 }, x: { rest: 92 }, y: { rest: -104 }, ...colour("fill", 0.8, 0.07, 110) } },
    voice: played({ slots: { rest: MUSES, touch: { how: "Echo", spot: "hit" }, hold: { how: "Sparkle", spot: "release" } }, bends: BEHAVIOURS.Echo!.bends }, undefined, { level: 0.5, note: 67, wave: 0, bright: 5200, space: 0.8, echo: 0.5 }),
    // The night round it: low and soft, coming and going.
    night: { kind: "voice", properties: { level: { rest: 0.12 }, note: { rest: 45 }, wave: { rest: 1 }, bright: { rest: 480 }, wobble: { rest: 0.05 }, rate: { rest: 0.25 }, space: { rest: 0.8 } } },
  },
  order: ["water", "deep", "moon light", "moon", "koi", "lilies", "edge"],
  arrangements: {
    // Each disc goes round the same figure of eight, a little later than the one before: a body.
    koi: {
      count: KOI.discs,
      steps: [
        { set: { x: 0, y: 0 } },
        { move: { x: { amount: 105, period: LOOP, phase: behind(LOOP) }, y: { amount: 62, period: LOOP / 2, phase: behind(LOOP / 2) } } },
      ],
      each: {
        fin: { kind: "disc", where: "i == 8 or i == 18 or i > 27", properties: { radius: "16 - 4 * (i == 18) - 5 * (i > 27)", "fill.l": 0.8, "fill.c": 0.07, "fill.h": 45, opacity: 0.28 } },
        body: { kind: "disc", properties: { radius: "2 + 9 * sin(pi * (0.24 + 0.74 * u) ^ 0.8)", "fill.l": `0.94 - 0.27 * ${RED}`, "fill.c": `0.02 + 0.19 * ${RED}`, "fill.h": 38 } },
      },
      reach: { finger: late, fingerAcross: late, fingerUp: late },
    },
    // Pads round the edge, a flower on some of them.
    lilies: {
      count: 7,
      steps: [
        { use: "ring", knobs: { radius: 1, start: 0.06 } },
        { set: { x: "x * (146 + 16 * sin(i * 2.4))", y: "y * (138 + 14 * cos(i * 3.1))", size: "19 + 13 * hash", a: "360 * hash(i + 7)", lit: "0.36 + 0.1 * hash(i + 3)" } },
      ],
      each: {
        pad: { kind: "disc", properties: { radius: "size", "fill.l": "lit", "fill.c": 0.09, "fill.h": "150 + 20 * hash", strokeWidth: 1.5, "stroke.l": "lit + 0.16", "stroke.c": 0.1, "stroke.h": 150 } },
        // The notch a pad has, the water showing in it.
        notch: { kind: "polygon", properties: { sides: 3, radius: "size * 0.42", stretch: 0.5, x: "size * 0.72 * sin(a / 57.296)", y: "0 - size * 0.72 * cos(a / 57.296)", angle: "a + 180", "fill.l": 0.13, "fill.c": 0.04, "fill.h": 225 } },
        flower: {
          count: 9,
          where: "i % 3 == 1",
          steps: [{ use: "ring", knobs: { radius: 6 } }, { use: "face out" }],
          each: {
            petal: { kind: "form", properties: { radius: 8, ...PETAL, stretch: 0.8, "fill.l": 0.88, "fill.c": 0.09, "fill.h": 350, alpha: 0.9 } },
            heart: { kind: "disc", where: "i == 8", properties: { radius: 3.5, y: 6, "fill.l": 0.86, "fill.c": 0.15, "fill.h": 85 } },
          },
        },
      },
      reach: { hit: outward },
    },
  },
  properties: {},
  nodes: {
    // A stone: each tap, where it lands.
    landed: { preset: "gate", input: "hit" },
    stoneX: { op: "multiply", a: "hitAcross", b: EDGE },
    stoneY: { op: "multiply", a: "hitUp", b: -EDGE },
    hard: { op: "constant", value: 1 },
    // Rain: up to seven drops a second while held.
    held: { op: "clamp", x: "rain.amount", min: 0, max: 1 },
    rainRate: { op: "multiply", a: "held", b: 7 },
    ...every("tick", "rainRate"),
    raining: { op: "compare", a: "held", test: ">", b: 0.05 },
    drop: { op: "multiply", a: "tick", b: "raining" },
    soft: { op: "constant", value: 0.15 },
    dropReach: { op: "multiply", a: "reachOut", b: 0.7 },
    // Where a drop falls: two odd rates read as places across the pond.
    ...scatter("across", 5.13),
    ...scatter("down", 3.71),
    acrossC: { op: "add", a: "across", b: -0.5 },
    downC: { op: "add", a: "down", b: -0.5 },
    dropX: { op: "multiply", a: "acrossC", b: 370 },
    dropY: { op: "multiply", a: "downC", b: 340 },
    reachOut: { op: "add", a: "mod", b: 1 },
    // A finger stirs it: small rings where it goes, as often as it is quick.
    stirRate: { op: "multiply", a: "dragSpeed", b: 9 },
    ...every("stir", "stirRate"),
    stirring: { op: "compare", a: "dragSpeed", test: ">", b: 0.04 },
    stirs: { op: "multiply", a: "stir", b: "stirring" },
    wakeX: { op: "multiply", a: "dragAcross", b: EDGE },
    wakeY: { op: "multiply", a: "dragUp", b: -EDGE },
    // Left alone, each note it plays is a drop: not while it is touched, nor for a few seconds after.
    sung: { preset: "gate", input: soundOf("voice"), threshold: 0.04 },
    hands: { op: "add", a: "note", b: "drag" },
    touched: { op: "add", a: "hands", b: "hit" },
    since: { op: "age", reset: "touched", limit: 10 },
    alone: { op: "compare", a: "since", test: ">", b: 3 },
    plinks: { op: "multiply", a: "sung.on", b: "alone" },
    plink: { op: "constant", value: 0.5 },
  },
  links: [],
  racks: {
    splash: { ...TAPPED, on: "moon", knobs: { rise: 0.15, fall: 1.2 }, moves: [{ to: "moon.stretch", scale: 0.35 }, { to: "moon.tall", scale: -0.2 }, { to: "moon light.strength", scale: 0.12 }] },
    rain: { ...HELD, on: "water", knobs: { build: 3, release: 1.4 }, moves: [{ to: "water.strength", scale: 0.12 }, { to: "moon.opacity", scale: -0.35 }, { to: "moon light.strength", scale: -0.1 }] },
    breathing: { behaviour: "breathes", on: "moon", knobs: { period: 5 }, moves: [{ to: "moon.stretch", scale: 0.12 }, { to: "moon.y", scale: 4 }] },
    // The rings pass under the lilies, the nearest first, and each rocks.
    rocks: { ...TAPPED, on: "lilies (path)", knobs: { rise: 0.18, fall: 1.1 }, moves: [{ to: "lilies › pad (each).scale", scale: 0.16 }, { to: "lilies › pad (each).fill.l", scale: 0.14 }, { to: "lilies › flower (path).scale", scale: 0.45 }] },
    hushes: { behaviour: "breathes", on: "water", knobs: { period: 16 }, moves: [{ to: "night.level", scale: 0.12 }, { to: "night.bright", scale: 220 }] },
    tints: { behaviour: "follows", on: "water", in: { value: "harmony" }, moves: [{ to: "water.fill.h", scale: 24 }, { to: "deep.fill.h", scale: 30 }] },
    floats: { behaviour: "breathes", on: "lilies (path)", knobs: { period: 14 }, moves: [{ to: "lilies (path).angle", scale: 4 }] },
    comes: { ...FOLLOWS, on: "koi (path)", knobs: { quick: 5, bounce: 0 }, moves: ["fin", "body"].flatMap((part) => [{ to: `koi › ${part} (each).x`, from: "across", scale: 400 }, { to: `koi › ${part} (each).y`, from: "up", scale: -400 }]) },
    // Coming to it, it leaves its loop.
    leaves: { behaviour: "eases", on: "koi (path)", in: { to: "finger" }, knobs: { time: 0.5 }, moves: [{ to: "koi (path).wide", scale: -0.85 }, { to: "koi (path).tall", scale: -0.8 }] },
  },
  exposes: {
    properties: [],
    events: {
      stone: { when: "landed.on", carry: { x: "stoneX", y: "stoneY", strength: "hard", reach: "reachOut" } },
      drop: { when: "drop", carry: { x: "dropX", y: "dropY", strength: "soft", reach: "dropReach" } },
      wake: { when: "stirs", carry: { x: "wakeX", y: "wakeY", strength: "soft", reach: "soft" } },
      plink: { when: "plinks", carry: { x: "dropX", y: "dropY", strength: "plink", reach: "dropReach" } },
    },
  },
} as const satisfies EntityDefinition;

/** One set of rings: from where it lands, three of them one behind another, gone in LIFE seconds. */
export const LIFE = 3.4;
const RINGS = 3;
export const RIPPLE = {
  components: {
    at: { kind: "pivot", properties: { x: { rest: 0, range: { min: -400, max: 400 } }, y: { rest: 0, range: { min: -400, max: 400 } } } },
    // Where it struck, for a moment.
    flash: { kind: "glow", parent: "at", properties: { spread: { rest: 26 }, strength: { rest: 0 }, ...colour("fill", 0.9, 0.06, 200) } },
  },
  repeats: {
    ring: {
      count: RINGS,
      components: { "ring @index": { kind: "ring", parent: "at", properties: { radius: { rest: 0 }, alpha: { rest: 0 }, ...colour("fill", 0.86, 0.07, 205) } } },
      nodes: {
        // Each leaves a little after the one before, and dies on the way.
        "after @index": { op: "multiply", a: "@index", b: -0.32 },
        "age @index": { op: "add", a: "t", b: "after @index" },
        "part @index": { op: "divide", a: "age @index", b: LIFE - 0.32 * (RINGS - 1) },
        "life @index": { op: "clamp", x: "part @index", min: 0, max: 1 },
        "out @index": { op: "curve", x: "life @index", curve: "easeOut" },
        "size @index": { op: "multiply", a: "out @index", b: "far" },
        "gone @index": { op: "multiply", a: "life @index", b: -1 },
        "left @index": { op: "add", a: "gone @index", b: 1 },
        "begun @index": { op: "compare", a: "part @index", test: ">", b: 0 },
        "fades @index": { op: "multiply", a: "left @index", b: "left @index" },
        "seen @index": { op: "multiply", a: "fades @index", b: "begun @index" },
        "shows @index": { op: "multiply", a: "seen @index", b: "weight" },
      },
      links: [
        { from: "size @index", to: "ring @index.radius", scale: 1 },
        { from: "shows @index", to: "ring @index.alpha", scale: 0.85 },
      ],
    },
  },
  properties: {},
  nodes: {
    t: { op: "age", reset: "wake" },
    // Out to 160 px, times its reach (1 to 2 with build-up), and a third of it to all by its strength.
    strong: { op: "multiply", a: "strength", b: 0.65 },
    weight: { op: "add", a: "strong", b: 0.35 },
    wide: { op: "multiply", a: "reach", b: 160 },
    far: { op: "multiply", a: "wide", b: "weight" },
    struck: { op: "divide", a: "t", b: -0.35 },
    still: { op: "add", a: "struck", b: 1 },
    flashes: { op: "clamp", x: "still", min: 0, max: 1 },
    bright: { op: "multiply", a: "flashes", b: "weight" },
  },
  links: [
    { from: "x", to: "at.x", scale: 1 },
    { from: "y", to: "at.y", scale: 1 },
    { from: "bright", to: "flash.strength", scale: 0.6 },
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: {
      x: { min: -400, max: 400 },
      y: { min: -400, max: 400 },
      strength: { min: 0, max: 1 },
      reach: { min: 0, max: 3 },
      wake: { min: 0, max: 1 },
    },
  },
} as const satisfies EntityDefinition;

export const RIPPLES = {
  inputs: { ...DEFAULT_INPUTS, ...HARMONY },
  entities: { pond: { definition: POND, racks: Object.keys(POND.racks), position: { x: 0, y: 0 } } },
  templates: { ripple: { definition: RIPPLE, racks: [], position: { x: 0, y: 0 }, size: 28, life: LIFE } },
  routes: (["stone", "drop", "wake", "plink"] as const).map((on) => ({ from: "pond", on, spawn: "ripple" })),
} as const satisfies SceneDefinition;
