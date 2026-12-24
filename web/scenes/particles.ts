// Particles: a fountain that throws sparks, and fireworks where it is touched
// (docs/particles-plan.md). The sparks are an emitter of the fountain's own: each
// falls and turns to the way it is falling, thrown as fast, as far and as many as
// the fountain says then. A shell is a template: one instance of two rings of
// sparks that open together. What is seen of how they went is the
// finished picture remembered: trails, then bloom, on the whole scene.
//
//   at rest   a few sparks, up and over
//   a tap     a shell opens where it lands
//   a hold    the fountain pours, faster and warmer the longer; it leans to the
//             finger. Let go, and what has built goes up as a shell of its own,
//             as large as it was held
//   build-up  the sparks fly higher
//
// Relationships tried: emission at a rate that a hold moves, values kept as they
// were (a spark's direction, a shell's place and size), a path worked out from a
// life (speed and gravity, and the turn along it), and one charge that is spent
// at once.

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, played, scatter, TAPPED, turning } from "./build.ts";

/** How far down the spout is, and how far from its middle a touch at the scene's edge is. */
const SPOUT = 128;
const REACH = 190;
/** How long a spark lives, in seconds, and a shell. */
const LIFE = 1.9;
const SHELL_LIFE = 2;

export const FOUNTAIN = {
  components: {
    // A large faint ring, so a tap anywhere is a tap on the fountain.
    reach: { kind: "ring", properties: { radius: { rest: REACH }, alpha: { rest: 0 }, ...colour("fill", 0.6, 0.02, 260) } },
    dusk: { kind: "glow", properties: { spread: { rest: 120 }, stretch: { rest: 2.4 }, strength: { rest: 0.2 }, y: { rest: 175 }, ...colour("fill", 0.5, 0.15, 290) } },
    // It leans from its foot.
    spout: { kind: "pivot", properties: { y: { rest: SPOUT } } },
    light: { kind: "glow", parent: "spout", properties: { strength: { rest: 0.3, maxRate: 5 }, spread: { rest: 30 }, ...colour("fill", 0.82, 0.15, 55) } },
    cup: { kind: "form", parent: "spout", properties: { radius: { rest: 17 }, points: { rest: 3 }, pinch: { rest: 4.5 }, round: { rest: 9 }, y: { rest: 9 }, angle: { rest: 180 }, ...colour("fill", 0.42, 0.09, 285), strokeWidth: { rest: 1.5 }, ...colour("stroke", 0.8, 0.13, 55) } },
    ember: { kind: "disc", parent: "spout", properties: { radius: { rest: 6, range: { min: 2, max: 30 } }, ...colour("fill", 0.95, 0.09, 75) } },
    voice: played(BEHAVIOURS["Wind up"]!, undefined, { level: 0.6, note: 60, wave: 3, bright: 3200 }),
    // Each shell heard as it opens.
    crack: { kind: "voice", strikes: ["shell", "launch"], properties: { level: { rest: 0 }, note: { rest: 76 }, wave: { rest: 0 }, bright: { rest: 6000 }, strike: { rest: 0.5 }, ring: { rest: 1.3 } } },
  },
  order: ["reach", "dusk", "stars", "sparks", "light", "cup", "ember"],
  arrangements: {
    stars: {
      count: 44,
      path: { y: -20 },
      steps: [{ use: "scatter", knobs: { radius: 230, seed: 5 } }, { use: "twinkle", knobs: { amount: 0.3, period: 4 } }],
      each: { star: { kind: "form", properties: { radius: "0.6 + 1.1 * hash", points: 0, "fill.l": 0.8, "fill.c": 0.06, "fill.h": "220 + 80 * hash", alpha: 0.5 } } },
    },
    // Five a second, and up to 40 as it pours.
    sparks: {
      count: 76,
      emits: { life: LIFE, rate: 5 },
      path: { y: SPOUT },
      // In pixels a second, and how many faster down each second.
      steps: [{ use: "flies", knobs: { speed: 400, uneven: 0.42, spread: 54, fall: 330 } }, { set: { left: "1 - t", hue: "thrown(20 + 60 * wave(0.03 * time)) + 35 * hash(throw * 7 + 3)" } }],
      each: {
        // A streak behind it, back along the way it goes, as long as it has left.
        streak: { kind: "line", properties: { angle: 90, length: "17 * left", width: 1.4, alpha: 0.7, "fill.l": 0.8, "fill.c": 0.16, "fill.h": "hue" } },
        spark: { kind: "polygon", properties: { radius: "4.6 * left * (2 - left)", sides: 4, star: 0.45, "fill.l": 0.9, "fill.c": 0.12, "fill.h": "hue" } },
      },
    },
  },
  properties: {},
  nodes: {
    // Scattered by odd rates.
    ...scatter("pick", 3.17),
    ...scatter("tint", 5.03),
    ...turning("hues", 0.03),
    hueWave: { op: "wave", x: "hues", shape: "sine" },
    hueSwing: { op: "multiply", a: "hueWave", b: 60 },
    hueApart: { op: "multiply", a: "tint", b: 35 },
    hueBase: { op: "add", a: "hueSwing", b: "hueApart" },
    hue: { op: "add", a: "hueBase", b: 20 },
    // A tap: a shell where it lands, in a hue of its own each time.
    landed: { preset: "gate", input: "hit" },
    "tap x": { op: "multiply", a: "hitAcross", b: REACH },
    "tap y": { op: "multiply", a: "hitUp", b: -REACH },
    "shell hue": { op: "multiply", a: "pick", b: 360 },
    "tap size": { op: "constant", value: 0.75 },
    // What a hold built, let go: one more, over the fountain.
    "charge was": { op: "previous", x: "pour.charge" },
    "let go": { op: "previous", x: "held" },
    held: { op: "compare", a: "note", test: ">", b: 0.05 },
    lifted: { op: "compare", a: "held", test: "<", b: "let go" },
    enough: { op: "compare", a: "charge was", test: ">", b: 0.35 },
    launched: { op: "multiply", a: "lifted", b: "enough" },
    "launch size": { op: "add", a: "charge was", b: 0.35 },
    "launch x": { op: "multiply", a: "spout.angle", b: 4 },
    "launch y": { op: "constant", value: -55 },
  },
  // Faster with a build-up.
  links: [{ from: "mod", to: "sparks (path).flies.speed", scale: 130 }],
  racks: {
    burst: { ...TAPPED, on: "spout", moves: [{ to: "ember.radius", scale: 5 }, { to: "light.strength", scale: 0.4 }] },
    pour: { behaviour: "charges", on: "spout", in: { hold: "note" }, knobs: { build: 2.4, release: 0.5, fall: 0.7 }, moves: [{ to: "sparks (path).rate", from: "charge", scale: 35 }, { to: "sparks (path).flies.speed", from: "charge", scale: 58 }, { to: "ember.radius", from: "charge", scale: 6 }, { to: "light.strength", from: "charge", scale: 0.45 }, { to: "light.spread", from: "charge", scale: 34 }, { to: "ember.radius", from: "burst", scale: 12 }, { to: "dusk.strength", from: "charge", scale: 0.15 }] },
    leans: { behaviour: "eases", on: "spout", in: { to: "dragAcross" }, knobs: { time: 0.18 }, moves: [{ to: "sparks (path).flies.aim", scale: 30 }, { to: "spout.angle", scale: 30 }] },
  },
  exposes: {
    properties: [],
    events: {
      shell: { when: "landed.on", carry: { x: "tap x", y: "tap y", h: "shell hue", size: "tap size" } },
      launch: { when: "launched", carry: { x: "launch x", y: "launch y", h: "hue", size: "launch size" } },
    },
  },
} as const satisfies EntityDefinition;

const burst = (count: number, size: number, l: number, start: number): ArrangementRoot => ({
  parent: "from",
  count,
  steps: [{ use: "ring", knobs: { radius: 0, start } }, { use: "face out" }],
  each: { spark: { kind: "form", properties: { radius: size, points: 2, pinch: 0.7, round: 0.7, stretch: 0.6, "fill.l": l, "fill.c": 0.15 } } },
});

/** A shell: two rings of sparks and a flash, opening fast, then slower, sinking as they go out. */
export const SHELL = {
  components: {
    from: { kind: "pivot" },
    flash: { kind: "glow", parent: "from", properties: { spread: { rest: 40 }, strength: { rest: 0 }, ...colour("fill", 0.9, 0.12, 0) } },
  },
  order: ["flash", "outer", "inner"],
  arrangements: { outer: burst(26, 9, 0.78, 0), inner: burst(14, 7, 0.93, 0.02) },
  properties: {},
  nodes: {
    t: { op: "age", reset: "wake" },
    progress: { op: "divide", a: "t", b: SHELL_LIFE },
    life: { op: "clamp", x: "progress", min: 0, max: 1 },
    gone: { op: "multiply", a: "life", b: -1 },
    left: { op: "add", a: 1, b: "gone" },
    // Most of the way at once: what is left to go, cubed.
    "left 2": { op: "multiply", a: "left", b: "left" },
    "left 4": { op: "multiply", a: "left 2", b: "left 2" },
    "to go": { op: "multiply", a: "left 4", b: -1 },
    open: { op: "add", a: 1, b: "to go" },
    wide: { op: "multiply", a: "size", b: 150 },
    out: { op: "multiply", a: "open", b: "wide" },
    in: { op: "multiply", a: "out", b: 0.55 },
    "sinks by": { op: "multiply", a: "life", b: "life" },
    sinks: { op: "multiply", a: "sinks by", b: 46 },
    y2: { op: "add", a: "y", b: "sinks" },
    scale: { op: "curve", x: "left", curve: "easeOut" },
    flashes: { op: "multiply", a: "left 4", b: "left 4" },
    turn: { op: "multiply", a: "open", b: 24 },
  },
  links: [
    { from: "x", to: "from.x", scale: 1 },
    { from: "y2", to: "from.y", scale: 1 },
    { from: "turn", to: "from.angle", scale: 1 },
    { from: "out", to: "outer (path).ring.radius", scale: 1 },
    { from: "in", to: "inner (path).ring.radius", scale: 1 },
    ...["outer", "inner"].flatMap((ring) => [{ from: "scale", to: `${ring} › spark (each).scale`, scale: 1 }, { from: "h", to: `${ring} › spark (each).fill.h`, scale: 1 }]),
    { from: "flashes", to: "flash.strength", scale: 0.9 },
    { from: "h", to: "flash.fill.h", scale: 1 },
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: { x: { min: -400, max: 400 }, y: { min: -400, max: 400 }, h: { min: 0, max: 720 }, size: { min: 0, max: 2 }, wake: { min: 0, max: 1 } },
  },
} as const satisfies EntityDefinition;

const WHOLE = {
  effects: {
    trails: { kind: "trails", properties: { length: { rest: 0.13 }, mix: { rest: 0.75 } } },
    bloom: { kind: "bloom", properties: { amount: { rest: 0.4 }, spread: { rest: 0.4 } } },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    flares: { ...TAPPED, on: "bloom", moves: [{ to: "bloom.amount", scale: 0.35 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const PARTICLES = {
  inputs: DEFAULT_INPUTS,
  root: "scene",
  entities: {
    fountain: { definition: FOUNTAIN, racks: ["burst", "pour", "leans"], position: { x: 0, y: 0 } },
    scene: { definition: WHOLE, racks: ["flares"], position: { x: 0, y: 0 }, label: "whole scene" },
  },
  templates: {
    shell: { definition: SHELL, racks: [], position: { x: 0, y: 0 }, size: 8, life: SHELL_LIFE },
  },
  routes: [
    { from: "fountain", on: "shell", spawn: "shell" },
    { from: "fountain", on: "launch", spawn: "shell" },
  ],
} as const satisfies SceneDefinition;
