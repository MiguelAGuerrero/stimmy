// Light show: five coloured lights sweeping across each other on looping
// paths, their light adding up where they cross, and a mirror ball throwing
// eight turning beams. Both are repeats: each light's rates and hue come
// from its share, each beam's direction from its share plus the ball's turn.
//
//   a tap     every light flares and the beams brighten; the colours step on a fifth of the wheel
//   a hold    the lights gather to the centre, and the beams spin up
//   build-up  the sweeps go faster
//
// Relationships tried: additive colour (glows and lines overlap and
// lighten), paths with two rates (x and y turning at different speeds, a
// Lissajous figure), a step at each beat (a hue that moves on and eases
// there), and beams turning together as their parent turns.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, TAPPED, turning } from "./build.ts";

export const RIG = {
  // The beams come from behind the ball, and the lights are over it.
  order: ["stage", ...Array.from({ length: 8 }, (_, i) => `beam ${i + 1}`), "ball"],
  components: {
    ball: { kind: "disc", properties: { radius: { rest: 16 }, ...colour("fill", 0.88, 0.02, 250) } },
    // Faint, wide, so a tap anywhere on the stage is a tap on the rig.
    stage: { kind: "ring", properties: { radius: { rest: 230 }, alpha: { rest: 0.05 }, ...colour("fill", 0.6, 0.03, 280) } },
  },
  repeats: {
    // The lights: glows with no body, wide and soft.
    light: {
      count: 5,
      components: { light: { kind: "glow", properties: { radius: { rest: 0 }, strength: { rest: 0.55, maxRate: 4 }, spread: { rest: 70 }, x: { rest: 0, range: { min: -400, max: 400 } }, y: { rest: 0, range: { min: -400, max: 400 } }, ...colour("fill", 0.72, 0.2, 20) } } },
      nodes: {
        // Rates across 0.6 to 1.48, down 1.9 to 1.0: no two lights alike.
        fxBy: { op: "multiply", a: "@share", b: 1.1 },
        fx: { op: "add", a: "fxBy", b: 0.6 },
        fyBy: { op: "multiply", a: "@share", b: -1.1 },
        fy: { op: "add", a: "fyBy", b: 1.9 },
        acrossTurn: { op: "multiply", a: "sweep", b: "fx" },
        downTurn: { op: "multiply", a: "sweep", b: "fy" },
        acrossAt: { op: "add", a: "acrossTurn", b: "@share" },
        downAt: { op: "add", a: "downTurn", b: "@share" },
        acrossWave: { op: "wave", x: "acrossAt", shape: "sine" },
        downWave: { op: "wave", x: "downAt", shape: "sine" },
        acrossC: { op: "add", a: "acrossWave", b: -0.5 },
        downC: { op: "add", a: "downWave", b: -0.5 },
        // ±150 across and ±140 down at full spread.
        x: { op: "multiply", a: "acrossC", b: "spanX" },
        y: { op: "multiply", a: "downC", b: "spanY" },
        hue: { op: "multiply", a: "@share", b: 360 },
      },
      links: [
        { from: "x", to: "light.x", scale: 1 },
        { from: "y", to: "light.y", scale: 1 },
        { from: "hue", to: "light.fill.h", scale: 1 },
        { from: "shift", to: "light.fill.h", scale: 1, transition: { duration: 0.5, curve: "easeOut" as const } },
        { from: "flare.amount", to: "light.strength", scale: 0.45 },
        { from: "flare.amount", to: "light.spread", scale: 40 },
      ],
    },
    // The beams: lines from the ball's edge, turning with it.
    beam: {
      count: 8,
      components: { beam: { kind: "line", parent: "ball", properties: { length: { rest: 170 }, width: { rest: 3 }, alpha: { rest: 0.35 }, ...colour("fill", 0.75, 0.16, 20) } } },
      nodes: {
        at: { op: "multiply", a: "@share", b: 360 },
        hue: { op: "multiply", a: "@share", b: 720 },
      },
      links: [
        { from: "at", to: "beam.angle", scale: 1 },
        { from: "hue", to: "beam.fill.h", scale: 1 },
        { from: "shift", to: "beam.fill.h", scale: 1, transition: { duration: 0.5, curve: "easeOut" as const } },
        { from: "flare.amount", to: "beam.alpha", scale: 0.5 },
        { from: "flare.amount", to: "beam.length", scale: 60 },
      ],
    },
  },
  properties: {},
  nodes: {
    // The sweeps' clock: 0.1 turns a second, up to 0.35 with build-up.
    hurry: { op: "multiply", a: "mod", b: 0.25 },
    pace: { op: "add", a: "hurry", b: 0.1 },
    ...turning("sweep", "pace"),
    // How far out the lights go: all the way, down to a fifth gathered.
    held: { op: "clamp", x: "gather.amount", min: 0, max: 1 },
    pull: { op: "multiply", a: "held", b: -0.8 },
    spreadOut: { op: "add", a: "pull", b: 1 },
    spanX: { op: "multiply", a: "spreadOut", b: 300 },
    spanY: { op: "multiply", a: "spreadOut", b: 280 },
    // A colour step at each tap: 72 degrees on.
    tapped: { preset: "gate", input: "flare.amount", threshold: 0.25 },
    stepBy: { op: "multiply", a: "tapped.on", b: 72 },
    shiftWas: { op: "previous", x: "shift" },
    shift: { op: "add", a: "shiftWas", b: "stepBy" },
    // The ball turns its beams: slowly, fast while gathered.
    spinUp: { op: "multiply", a: "held", b: 0.6 },
    spin: { op: "add", a: "spinUp", b: 0.05 },
    ...turning("ballTurn", "spin"),
    ballAngle: { op: "multiply", a: "ballTurn", b: 360 },
  },
  links: [{ from: "ballAngle", to: "ball.angle", scale: 1 }],
  racks: {
    flare: { ...TAPPED, on: "ball", moves: [] },
    gather: { ...HELD, on: "ball", moves: [] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const LIGHT_SHOW = {
  inputs: DEFAULT_INPUTS,
  entities: { rig: { definition: RIG, racks: ["flare", "gather"], position: { x: 0, y: 0 }, label: "light rig" } },
} as const satisfies SceneDefinition;
