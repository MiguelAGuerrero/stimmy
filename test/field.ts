// A field of tiles, one placement repeated: what tests and the bench measure
// copies by, as Tessellation was until step 347. Its own scene has moved on.

import type { EntityDefinition, SceneDefinition } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { colour, HELD, TAPPED, turning } from "../web/scenes/build.ts";

/** From one tile's centre to the next, in CSS pixels. */
const GAP = 36;

export const TILE = {
  components: {
    // A hexagon with a corner up, just short of touching its neighbours (GAP / √3 would touch).
    tile: { kind: "polygon", properties: { radius: { rest: 17, range: { min: 2, max: 40 } }, sides: { rest: 6 }, ...colour("fill", 0.6, 0.12, 220) } },
  },
  properties: {},
  nodes: {
    // The field's wave: 0.3 turns a second, up to 0.9 with build-up, behind by
    // how far out the tile is and a little by its direction, so it spirals out.
    hurry: { op: "multiply", a: "mod", b: 0.6 },
    pace: { op: "add", a: "hurry", b: 0.3 },
    ...turning("clock", "pace"),
    behind: { op: "multiply", a: "out", b: -1.4 },
    twist: { op: "multiply", a: "around", b: -1 },
    lag: { op: "add", a: "behind", b: "twist" },
    at: { op: "add", a: "clock", b: "lag" },
    wave: { op: "wave", x: "at", shape: "sine" },
    // Hue: by distance, spread wider with build-up, swung by the wave.
    spreadBy: { op: "multiply", a: "mod", b: 120 },
    hueSpan: { op: "add", a: "spreadBy", b: 90 },
    byPlace: { op: "multiply", a: "out", b: "hueSpan" },
  },
  links: [
    { from: "wave", to: "tile.radius", scale: 4 },
    { from: "wave", to: "tile.fill.l", scale: 0.25 },
    { from: "wave", to: "tile.fill.h", scale: 40 },
    { from: "wave", to: "tile.angle", scale: 30 },
    { from: "byPlace", to: "tile.fill.h", scale: 1 },
  ],
  racks: {
    pop: { ...TAPPED, on: "tile", moves: [{ to: "tile.radius", scale: 6 }, { to: "tile.fill.l", scale: 0.2 }, { to: "tile.angle", scale: 60 }] },
    sink: { ...HELD, on: "tile", moves: [{ to: "tile.radius", scale: -6 }, { to: "tile.fill.h", scale: -60 }] },
  },
  exposes: {
    properties: [],
    events: {},
    parameters: {
      out: { min: 0, max: 1, about: "how far out from the middle it is" },
      around: { min: 0, max: 1, about: "its direction from the middle, as a share of a turn" },
    },
  },
} as const satisfies EntityDefinition;

export const TESSELLATION = {
  inputs: DEFAULT_INPUTS,
  entities: { tile: { definition: TILE, racks: ["pop", "sink"], position: { x: 0, y: 0 }, repeat: { layout: "hex", rings: 4, gap: GAP } } },
} as const satisfies SceneDefinition;

/** Seconds a spark lives, how far down it starts, and how hard it falls. */
const LIFE = 1.9;
const SPOUT = 128;
const GRAVITY = 330;
/** A spark as a template, written node by node: Particles' until its fountain became an emitter; the bench's pool. */
export const SPARK = {
  components: {
    spark: { kind: "polygon", properties: { radius: { rest: 0 }, sides: { rest: 4 }, star: { rest: 0.45 }, x: { rest: 0, range: { min: -800, max: 800 } }, y: { rest: SPOUT, range: { min: -800, max: 800 } }, ...colour("fill", 0.9, 0.12, 0) } },
    // A streak behind it, along the way it goes, as long as it is fast.
    streak: { kind: "line", parent: "spark", properties: { length: { rest: 0 }, width: { rest: 1.4 }, alpha: { rest: 0.7 }, ...colour("fill", 0.8, 0.16, 0) } },
  },
  properties: {},
  nodes: {
    // Seconds since it was woken.
    t: { op: "age", reset: "wake" },
    progress: { op: "divide", a: "t", b: LIFE },
    gone: { op: "multiply", a: "progress", b: -1 },
    left: { op: "add", a: 1, b: "gone" },
    remaining: { op: "clamp", x: "left", min: 0, max: 1 },
    shown: { op: "curve", x: "remaining", curve: "easeOut" },
    // Which way, in radians from straight up: as the spout leans, give or take 0.075 of a turn.
    aside: { op: "add", a: "aim", b: -0.5 },
    tilt: { op: "multiply", a: "aside", b: 0.15 },
    way: { op: "add", a: "tilt", b: "lean" },
    turned: { op: "multiply", a: "way", b: Math.PI * 2 },
    across: { op: "math", fn: "sin", a: "turned" },
    up: { op: "math", fn: "cos", a: "turned" },
    // Its speed: 230 to 400 px a second, faster with build-up and as it pours.
    pace: { op: "multiply", a: "speed", b: 170 },
    boost: { op: "multiply", a: "lift", b: 130 },
    paced: { op: "add", a: "pace", b: "boost" },
    velocity: { op: "add", a: "paced", b: 230 },
    // Across it goes on as it went; up it slows, and falls.
    vx: { op: "multiply", a: "velocity", b: "across" },
    vup: { op: "multiply", a: "velocity", b: "up" },
    rising: { op: "multiply", a: "vup", b: -1 },
    fallen: { op: "multiply", a: "t", b: GRAVITY },
    vy: { op: "add", a: "rising", b: "fallen" },
    x: { op: "multiply", a: "vx", b: "t" },
    risen: { op: "multiply", a: "rising", b: "t" },
    fell: { op: "multiply", a: "fallen", b: "t" },
    dropped: { op: "multiply", a: "fell", b: 0.5 },
    y: { op: "add", a: "risen", b: "dropped" },
    // Back along the way it goes, in degrees.
    heading: { op: "math", fn: "atan2", a: "vy", b: "vx" },
    headed: { op: "multiply", a: "heading", b: 180 / Math.PI },
    behind: { op: "add", a: "headed", b: 180 },
  },
  links: [
    { from: "x", to: "spark.x", scale: 1 },
    { from: "y", to: "spark.y", scale: 1 },
    { from: "shown", to: "spark.radius", scale: 4.6 },
    { from: "h", to: "spark.fill.h", scale: 1 },
    { from: "behind", to: "streak.angle", scale: 1 },
    { from: "remaining", to: "streak.length", scale: 17 },
    { from: "h", to: "streak.fill.h", scale: 1 },
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: {
      aim: { min: 0, max: 1 },
      speed: { min: 0, max: 1 },
      h: { min: 0, max: 720 },
      lift: { min: 0, max: 2 },
      lean: { min: -1, max: 1 },
      wake: { min: 0, max: 1 },
    },
  },
} as const satisfies EntityDefinition;
