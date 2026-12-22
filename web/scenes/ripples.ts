// Ripples: a dark pond. A tap drops a stone in the middle; a hold brings
// rain, drops scattered over the pond. Each drop is a template instance: two
// rings that spread and fade over three seconds where the drop fell.
//
//   a tap     a ripple from the middle, as strong as the tap
//   a hold    rain, up to eight drops a second, scattered
//   build-up  the ripples spread wider
//
// Relationships tried: spawning at a place (each drop carries where it fell
// and its instance is placed there), overlap of many (rings cross, but do
// not interfere: each is drawn on its own), a trailing echo (a second ring
// behind the first), and scattered places without randomness.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, every, HELD, TAPPED, scatter } from "./build.ts";

export const POND = {
  components: {
    // The water: a faint wide glow, so a tap anywhere on it is a tap on the
    // pond. Not a disc: the renderer draws every disc over every ring,
    // whatever the scene's order, so a disc would hide the ripples.
    water: { kind: "glow", properties: { radius: { rest: 210, range: { min: 50, max: 400 } }, strength: { rest: 0.025, maxRate: 2 }, spread: { rest: 60 }, ...colour("fill", 0.4, 0.1, 240) } },
    shine: { kind: "glow", properties: { radius: { rest: 0 }, strength: { rest: 0.04, maxRate: 2 }, spread: { rest: 120 }, ...colour("fill", 0.5, 0.06, 220) } },
  },
  properties: {},
  nodes: {
    // A stone: each tap.
    stoneGate: { preset: "gate", input: "splash.amount", threshold: 0.2 },
    middle: { op: "constant", value: 0 },
    // How hard it lands, as the event carries it.
    hard: { op: "multiply", a: "splash.amount", b: 1 },
    // Rain: up to eight drops a second while held.
    held: { op: "clamp", x: "rain.amount", min: 0, max: 1 },
    rainRate: { op: "multiply", a: "held", b: 8 },
    ...every("tick", "rainRate"),
    raining: { op: "compare", a: "held", test: ">", b: 0.05 },
    drop: { op: "multiply", a: "tick", b: "raining" },
    // Where a drop falls: two odd rates read as places across the pond.
    ...scatter("across", 5.13),
    ...scatter("down", 3.71),
    acrossC: { op: "add", a: "across", b: -0.5 },
    downC: { op: "add", a: "down", b: -0.5 },
    dropX: { op: "multiply", a: "acrossC", b: 280 },
    dropY: { op: "multiply", a: "downC", b: 280 },
    reachOut: { op: "add", a: "mod", b: 1 },
  },
  links: [
    { from: "held", to: "shine.strength", scale: 0.1 },
  ],
  racks: {
    splash: { ...TAPPED, on: "shine", moves: [{ to: "shine.strength", scale: 0.15 }] },
    rain: { ...HELD, on: "shine", moves: [] },
  },
  exposes: {
    properties: [],
    events: {
      stone: { when: "stoneGate.on", carry: { x: "middle", y: "middle", strength: "hard", reach: "reachOut" } },
      drop: { when: "drop", carry: { x: "dropX", y: "dropY", strength: "held", reach: "reachOut" } },
    },
  },
} as const satisfies EntityDefinition;

/** How long a ripple lasts, in seconds. */
const LIFE = 3;

export const RIPPLE = {
  components: {
    wave: { kind: "ring", properties: { radius: { rest: 0 }, alpha: { rest: 0 }, x: { rest: 0, range: { min: -400, max: 400 } }, y: { rest: 0, range: { min: -400, max: 400 } }, ...colour("fill", 0.85, 0.06, 210) } },
    echo: { kind: "ring", parent: "wave", properties: { radius: { rest: 0 }, alpha: { rest: 0 }, ...colour("fill", 0.75, 0.07, 220) } },
  },
  properties: {},
  nodes: {
    t: { op: "age", reset: "wake" },
    progress: { op: "divide", a: "t", b: LIFE },
    life: { op: "clamp", x: "progress", min: 0, max: 1 },
    spread: { op: "curve", x: "life", curve: "easeOut" },
    // Out to 120 px, times its reach (1 to 2 with build-up), and 0.6 to 1 by its strength.
    strong: { op: "multiply", a: "strength", b: 0.4 },
    weight: { op: "add", a: "strong", b: 0.6 },
    far: { op: "multiply", a: "reach", b: 120 },
    farHere: { op: "multiply", a: "far", b: "weight" },
    size: { op: "multiply", a: "spread", b: "farHere" },
    gone: { op: "multiply", a: "life", b: -1 },
    fade: { op: "add", a: 1, b: "gone" },
    shows: { op: "multiply", a: "fade", b: "weight" },
  },
  links: [
    { from: "x", to: "wave.x", scale: 1 },
    { from: "y", to: "wave.y", scale: 1 },
    { from: "size", to: "wave.radius", scale: 1 },
    { from: "shows", to: "wave.alpha", scale: 0.9 },
    { from: "size", to: "echo.radius", scale: 0.65 },
    { from: "shows", to: "echo.alpha", scale: 0.5 },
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
  inputs: DEFAULT_INPUTS,
  entities: { pond: { definition: POND, racks: ["splash", "rain"], position: { x: 0, y: 0 } } },
  templates: { ripple: { definition: RIPPLE, racks: [], position: { x: 0, y: 0 }, size: 24, life: LIFE } },
  routes: [
    { from: "pond", on: "stone", spawn: "ripple" },
    { from: "pond", on: "drop", spawn: "ripple" },
  ],
} as const satisfies SceneDefinition;
