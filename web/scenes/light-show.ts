// Light show: five coloured lights sweeping across each other on looping
// paths, their light adding up where they cross, round a small mirror ball
// whose glints turn.
//
//   a tap     energy: every light flares, and the colours step on a fifth of the wheel
//   a hold    heat: the lights gather to the centre, and the ball's glints spin up
//   build-up  the sweeps go faster
//
// Relationships tried: additive colour (glows overlap and lighten), paths
// with two rates (x and y turning at different speeds, a Lissajous figure),
// a step at each beat (a hue that moves on and eases there), and one value
// spreading things out or drawing them in.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { around, colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

/** Each light: its hue, how far it sweeps across and down, its rates across and down, and where it starts. */
const LIGHTS = [
  { h: 20, ax: 150, ay: 110, fx: 1, fy: 1.5, at: 0 },
  { h: 140, ax: 120, ay: 150, fx: 1.3, fy: 0.7, at: 0.2 },
  { h: 260, ax: 160, ay: 90, fx: 0.8, fy: 1.1, at: 0.4 },
  { h: 320, ax: 100, ay: 160, fx: 1.7, fy: 1.2, at: 0.6 },
  { h: 80, ax: 140, ay: 130, fx: 0.6, fy: 1.9, at: 0.8 },
] as const;
/** How many glints round the ball. */
const GLINTS = 8;

const lights = LIGHTS.map((light, i) => ({ ...light, id: `light${i + 1}` }));
const glints = Array.from({ length: GLINTS }, (_, i) => `glint${i + 1}`);

export const RIG = {
  components: {
    // The lights: glows with no body, wide and soft; where two cross, their light adds.
    ...Object.fromEntries(lights.map((l) => [l.id, { kind: "glow", properties: { radius: { rest: 0 }, strength: { rest: 0.55, maxRate: 4 }, spread: { rest: 70 }, x: { rest: 0, range: { min: -400, max: 400 } }, y: { rest: 0, range: { min: -400, max: 400 } }, ...colour("fill", 0.72, 0.2, l.h) } }])),
    ball: { kind: "disc", properties: { radius: { rest: 16 }, ...colour("fill", 0.88, 0.02, 250) } },
    ...Object.fromEntries(glints.map((g) => [g, { kind: "disc", parent: "ball", properties: { radius: { rest: 1.8 }, x: { rest: 0, range: { min: -60, max: 60 } }, y: { rest: 0, range: { min: -60, max: 60 } }, ...colour("fill", 0.98, 0, 0) } }])),
    // Faint, wide, so a tap anywhere on the stage is a tap on the rig.
    stage: { kind: "ring", properties: { radius: { rest: 230 }, alpha: { rest: 0.05 }, ...colour("fill", 0.6, 0.03, 280) } },
  },
  properties: {},
  nodes: {
    // The sweeps' clock: 0.1 turns a second, up to 0.35 with build-up.
    hurry: { op: "multiply", a: "build", b: 0.25 },
    pace: { op: "add", a: "hurry", b: 0.1 },
    ...turning("sweep", "pace"),
    // How far out the lights go: all the way, down to a fifth with heat.
    held: { op: "clamp", x: "heat", min: 0, max: 1 },
    pull: { op: "multiply", a: "held", b: -0.8 },
    spreadOut: { op: "add", a: "pull", b: 1 },
    // A colour step at each tap: 72 degrees on.
    tapped: { preset: "gate", input: "energy", threshold: 0.25 },
    stepBy: { op: "multiply", a: "tapped.on", b: 72 },
    shiftWas: { op: "previous", x: "shift" },
    shift: { op: "add", a: "shiftWas", b: "stepBy" },
    // Each light: x from one rate, y from another.
    ...Object.assign({}, ...lights.flatMap((l) => [
      { [`${l.id}.across`]: { op: "multiply", a: "sweep", b: l.fx }, [`${l.id}.down`]: { op: "multiply", a: "sweep", b: l.fy }, [`${l.id}.ax`]: { op: "multiply", a: "spreadOut", b: l.ax }, [`${l.id}.ay`]: { op: "multiply", a: "spreadOut", b: l.ay } },
      around(`${l.id}X`, `${l.id}.across`, l.at, `${l.id}.ax`),
      around(`${l.id}Y`, `${l.id}.down`, l.at, `${l.id}.ay`),
    ])),
    // The glints turn round the ball: slowly, fast with heat.
    spinUp: { op: "multiply", a: "held", b: 1.5 },
    spin: { op: "add", a: "spinUp", b: 0.15 },
    ...turning("ballTurn", "spin"),
    ...Object.assign({}, ...glints.map((g, i) => around(`${g}Path`, "ballTurn", i / GLINTS, 22))),
  },
  links: [
    ...lights.flatMap((l) => [
      { from: `${l.id}X.x`, to: `${l.id}.x`, scale: 1 },
      { from: `${l.id}Y.y`, to: `${l.id}.y`, scale: 1 },
      { from: "energy", to: `${l.id}.strength`, scale: 0.45 },
      { from: "energy", to: `${l.id}.spread`, scale: 40 },
      { from: "shift", to: `${l.id}.fill.h`, scale: 1, transition: { duration: 0.5, curve: "easeOut" as const } },
    ]),
    ...glints.flatMap((g) => [{ from: `${g}Path.x`, to: `${g}.x`, scale: 1 }, { from: `${g}Path.y`, to: `${g}.y`, scale: 1 }, { from: "energy", to: `${g}.radius`, scale: 2 }]),
  ],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

export const LIGHT_SHOW = {
  inputs: DEFAULT_INPUTS,
  entities: { rig: { definition: RIG, racks: [], position: { x: 0, y: 0 }, label: "light rig" } },
} as const satisfies SceneDefinition;
