// Particles: a fountain of sparks. The fountain is one entity; each spark is
// an instance of a template, spawned by a route on the fountain's "spark"
// event, which carries the spark's direction, speed and hue.
//
//   at rest   a trickle: three sparks a second
//   a hold    a pour, up to fifty more a second
//   a tap     a burst, up to eighty more a second while it lasts
//   build-up  the sparks fly faster and higher
//
// Relationships tried: emission at a rate (a stream of moments from a
// turning phase), spawn with carried values (each spark keeps the direction
// it was given), motion over a life (speed × time, and gravity × time²),
// scatter without randomness (a fast phase read at the moment of spawning),
// and a streak (a line turned back along the way it was thrown).

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { around, colour, every, placeLinks, HELD, TAPPED, scatter, turning } from "./build.ts";

export const FOUNTAIN = {
  components: {
    nozzle: { kind: "disc", properties: { radius: { rest: 9, range: { min: 2, max: 60 } }, y: { rest: 60 }, ...colour("fill", 0.92, 0.08, 60) } },
    nozzleGlow: { kind: "glow", parent: "nozzle", anchor: "edge", properties: { strength: { rest: 0.35, maxRate: 4 }, spread: { rest: 30 }, ...colour("fill", 0.85, 0.14, 50) } },
    // A large faint ring so a tap anywhere near counts as a tap on the fountain.
    reach: { kind: "ring", properties: { radius: { rest: 220 }, alpha: { rest: 0.04 }, ...colour("fill", 0.6, 0.02, 260) } },
  },
  order: ["reach", "nozzle"],
  properties: {},
  nodes: {
    // How many sparks a second: 3, plus 50 × the pour (held at 0 or more), plus 80 × the burst.
    held: { op: "clamp", x: "pour.amount", min: 0, max: 1 },
    pouring: { op: "multiply", a: "held", b: 50 },
    bursting: { op: "multiply", a: "burst.amount", b: 80 },
    more: { op: "add", a: "pouring", b: "bursting" },
    rate: { op: "add", a: "more", b: 3 },
    ...every("emit", "rate"),
    // Each spark's share of the spread, its speed and its hue, scattered by odd rates.
    ...scatter("aim", 7.31),
    ...scatter("pick", 3.17),
    ...turning("hues", 0.04),
    hueWave: { op: "wave", x: "hues", shape: "sine" },
    hueSwing: { op: "multiply", a: "hueWave", b: 70 },
    hue: { op: "add", a: "hueSwing", b: 25 },
    lift: { op: "multiply", a: "mod", b: 1 },
  },
  links: [
    { from: "held", to: "nozzleGlow.strength", scale: 0.4 },
  ],
  racks: {
    burst: { ...TAPPED, on: "nozzle", moves: [{ to: "nozzle.radius", scale: 8 }, { to: "nozzleGlow.strength", scale: 0.6 }] },
    pour: { ...HELD, on: "nozzle", moves: [] },
  },
  exposes: {
    properties: [],
    events: { spark: { when: "emit", carry: { aim: "aim", speed: "pick", h: "hue", lift: "lift" } } },
  },
} as const satisfies EntityDefinition;

/** How long a spark lives, in seconds. */
const LIFE = 1.6;

export const SPARK = {
  components: {
    spark: { kind: "disc", properties: { radius: { rest: 0 }, x: { rest: 0, range: { min: -800, max: 800 } }, y: { rest: 60, range: { min: -800, max: 800 } }, ...colour("fill", 0.85, 0.16, 0) } },
    sparkGlow: { kind: "glow", parent: "spark", anchor: "edge", properties: { strength: { rest: 0 }, spread: { rest: 8 }, ...colour("fill", 0.8, 0.18, 0) } },
    // A streak behind it, pointing back the way it was thrown, shortening as it fades.
    streak: { kind: "line", parent: "spark", properties: { length: { rest: 0 }, width: { rest: 1.5 }, alpha: { rest: 0.6 }, ...colour("fill", 0.85, 0.14, 0) } },
  },
  properties: {},
  nodes: {
    // Seconds since it was woken.
    t: { op: "age", reset: "wake" },
    progress: { op: "divide", a: "t", b: LIFE },
    gone: { op: "multiply", a: "progress", b: -1 },
    left: { op: "add", a: 1, b: "gone" },
    remaining: { op: "clamp", x: "left", min: 0, max: 1 },
    // Its direction: straight up (three quarters of a turn) give or take 0.09 of a turn.
    spread: { op: "add", a: "aim", b: -0.5 },
    tilt: { op: "multiply", a: "spread", b: 0.18 },
    // Its speed: 160 to 340 px a second, faster with build-up.
    pace: { op: "multiply", a: "speed", b: 180 },
    boost: { op: "multiply", a: "lift", b: 160 },
    paced: { op: "add", a: "pace", b: "boost" },
    velocity: { op: "add", a: "paced", b: 160 },
    distance: { op: "multiply", a: "velocity", b: "t" },
    ...around("flight", "tilt", 0.75, "distance"),
    // Back the way it was thrown, in degrees: its tilt, plus three quarters of a turn, plus a half.
    headingTurns: { op: "add", a: "tilt", b: 1.25 },
    heading: { op: "multiply", a: "headingTurns", b: 360 },
    // Gravity: 300 px/s², down.
    t2: { op: "multiply", a: "t", b: "t" },
    fall: { op: "multiply", a: "t2", b: 150 },
  },
  links: [
    ...placeLinks("flight", "spark"),
    { from: "fall", to: "spark.y", scale: 1 },
    { from: "remaining", to: "spark.radius", scale: 3.5 },
    { from: "remaining", to: "sparkGlow.strength", scale: 0.8 },
    { from: "h", to: "spark.fill.h", scale: 1 },
    { from: "h", to: "sparkGlow.fill.h", scale: 1 },
    { from: "heading", to: "streak.angle", scale: 1 },
    { from: "remaining", to: "streak.length", scale: 16 },
    { from: "h", to: "streak.fill.h", scale: 1 },
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: {
      aim: { min: 0, max: 1 },
      speed: { min: 0, max: 1 },
      h: { min: 0, max: 360 },
      lift: { min: 0, max: 1 },
      wake: { min: 0, max: 1 },
    },
  },
} as const satisfies EntityDefinition;

export const PARTICLES = {
  inputs: DEFAULT_INPUTS,
  entities: { fountain: { definition: FOUNTAIN, racks: ["burst", "pour"], position: { x: 0, y: 0 } } },
  templates: { spark: { definition: SPARK, racks: [], position: { x: 0, y: 0 }, size: 90, life: LIFE } },
  routes: [{ from: "fountain", on: "spark", spawn: "spark" }],
} as const satisfies SceneDefinition;
