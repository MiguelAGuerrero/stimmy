// Light show: a mirror ball over a floor, and what it throws. The beams are
// long triangles of light from behind it (Screen, so where two cross they are
// brighter than either), the spots are what they land on, sweeping over a floor
// drawn wide and low, and the ball is a grid of mirrors clipped to a disc, each
// catching the light in its own time.
//
//   a tap     a step: the colours go on a fifth of the wheel, and all of it flashes
//   a hold    the beams close to one, and the ball spins up; let go, they open
//   a drag    aims the beams
//   build-up  it throbs, and the sweeps go faster
//   in time   four even taps, and the beams swing to the beat
//
// Relationships tried: light that adds, one turn at many rates, a step at each
// beat that eases to where it goes, and a rhythm taken up by what is drawn.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED, turning } from "./build.ts";

const BEAMS = 9;
const BALL = { y: -92, radius: 40 } as const;
const MIRROR = "mirrors › mirror (each)";

export const RIG = {
  components: {
    haze: { kind: "glow", properties: { spread: { rest: 170 }, strength: { rest: 0.16 }, y: { rest: -40 }, ...colour("fill", 0.45, 0.17, 290) } },
    floor: { kind: "disc", properties: { radius: { rest: 235 }, tall: { rest: 0.3 }, y: { rest: 150 }, ...colour("fill", 0.17, 0.05, 285) } },
    // Where all the beams come from: aimed as one.
    head: { kind: "pivot", properties: { y: { rest: BALL.y } } },
    cord: { kind: "line", properties: { length: { rest: 120 }, width: { rest: 1.5 }, angle: { rest: -90 }, y: { rest: BALL.y - 30 }, alpha: { rest: 0.5 }, ...colour("fill", 0.6, 0.03, 280) } },
    ball: { kind: "disc", properties: { radius: { rest: BALL.radius }, y: { rest: BALL.y }, ...colour("fill", 0.3, 0.05, 285) } },
    halo: { kind: "glow", properties: { y: { rest: BALL.y }, spread: { rest: 44 }, strength: { rest: 0.22, maxRate: 5 }, ...colour("fill", 0.8, 0.1, 290) } },
    voice: played(BEHAVIOURS.Skip!, undefined, { level: 0.6, note: 50, wave: 2, bright: 2200 }),
    kick: { kind: "voice", strikes: ["step"], properties: { level: { rest: 0 }, note: { rest: 38 }, wave: { rest: 0 }, bright: { rest: 1800 }, strike: { rest: 0.9 }, ring: { rest: 0.45 } } },
  },
  order: ["haze", "floor", ...Array.from({ length: 7 }, (_, i) => `spot ${i + 1}`), ...Array.from({ length: BEAMS }, (_, i) => `beam ${i + 1}`), "cord", "halo", "ball", "mirrors"],
  arrangements: {
    // The ball's own: rows of small squares, clipped to it. Going along, they pass across it.
    mirrors: {
      count: 81,
      path: { clip: "inside", y: BALL.y },
      steps: [{ use: "grid", knobs: { columns: 9, gap: 9.6 } }, { use: "twinkle", knobs: { amount: 0.55, period: 1.3 } }],
      each: { mirror: { kind: "form", properties: { radius: 5.6, points: 4, pinch: 14, round: 14, "fill.l": "0.55 + 0.4 * hash", "fill.c": 0.09, "fill.h": 285, alpha: 0.6 } } },
      reach: { hit: { delay: { along: "chance", points: [{ at: 0, value: 0 }, { at: 1, value: 0.25 }] } } },
    },
  },
  repeats: {
    // A beam: a triangle, its point at the ball. Fanned over the lower half, each swaying at a rate of its own.
    beam: {
      count: BEAMS,
      components: {
        arm: { kind: "pivot", parent: "head" },
        beam: { kind: "polygon", parent: "arm", blend: "screen", properties: { sides: { rest: 3 }, radius: { rest: 200 }, stretch: { rest: 0.1 }, y: { rest: 200 }, alpha: { rest: 0.4 }, ...colour("fill", 0.55, 0.2, 0) } },
      },
      nodes: {
        fanAt: { op: "add", a: "@share", b: -0.5 + 0.5 / BEAMS },
        fanned: { op: "multiply", a: "fanAt", b: "fan" },
        rateBy: { op: "multiply", a: "@share", b: 0.9 },
        rate: { op: "add", a: "rateBy", b: 0.6 },
        swayAt: { op: "multiply", a: "sweep", b: "rate" },
        swayFrom: { op: "add", a: "swayAt", b: "@share" },
        swayWave: { op: "wave", x: "swayFrom", shape: "sine" },
        sway: { op: "add", a: "swayWave", b: -0.5 },
        swayed: { op: "multiply", a: "sway", b: "loose" },
        aim: { op: "add", a: "fanned", b: "swayed" },
        hue: { op: "multiply", a: "@share", b: 300 },
      },
      links: [
        { from: "aim", to: "arm.angle", scale: 1 },
        { from: "hue", to: "beam.fill.h", scale: 1 },
        { from: "shift", to: "beam.fill.h", scale: 1, transition: { duration: 0.4, curve: "easeOut" as const } },
        { from: "flare.amount", to: "beam.alpha", scale: 0.45 },
        { from: "flare.amount", to: "beam.stretch", scale: 0.05 },
        { from: "throb", to: "beam.alpha", scale: -0.4 },
      ],
    },
    // What lands on the floor: wide and low, on paths of two rates.
    spot: {
      count: 7,
      components: { spot: { kind: "glow", clip: "inside" as const, properties: { spread: { rest: 30 }, tall: { rest: 0.34 }, strength: { rest: 0.6, maxRate: 5 }, y: { rest: 144 }, ...colour("fill", 0.65, 0.21, 0) } } },
      nodes: {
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
        x: { op: "multiply", a: "acrossC", b: "spanX" },
        y: { op: "multiply", a: "downC", b: 70 },
        hue: { op: "multiply", a: "@share", b: 360 },
      },
      links: [
        { from: "x", to: "spot.x", scale: 1 },
        { from: "y", to: "spot.y", scale: 1 },
        { from: "hue", to: "spot.fill.h", scale: 1 },
        { from: "shift", to: "spot.fill.h", scale: 1, transition: { duration: 0.4, curve: "easeOut" as const } },
        { from: "flare.amount", to: "spot.strength", scale: 0.35 },
        { from: "flare.amount", to: "spot.spread", scale: 18 },
      ],
    },
  },
  properties: {},
  nodes: {
    // The sweeps' clock: 0.1 turns a second, up to 0.35 with build-up.
    hurry: { op: "multiply", a: "mod", b: 0.25 },
    pace: { op: "add", a: "hurry", b: 0.1 },
    ...turning("sweep", "pace"),
    // How far the beams fan, in degrees, and how loosely each sways: held, they close to one.
    held: { op: "clamp", x: "gather.amount", min: 0, max: 1 },
    fan: { op: "mix", a: 150, b: 7, t: "held" },
    loose: { op: "mix", a: 34, b: 3, t: "held" },
    spanX: { op: "mix", a: 340, b: 40, t: "held" },
    // A build-up makes it throb, as deep as it is up: twice a second, kept under the three flashes a second that can harm.
    ...turning("flicker", 2),
    flick: { op: "wave", x: "flicker", shape: "sine" },
    throb: { op: "multiply", a: "flick", b: "mod" },
    // A colour step at each tap: 72 degrees on.
    landed: { preset: "gate", input: "hit" },
    stepBy: { op: "multiply", a: "landed.on", b: 72 },
    shiftWas: { op: "previous", x: "shift" },
    shift: { op: "add", a: "shiftWas", b: "stepBy" },
  },
  links: [{ from: "shift", to: "haze.fill.h", scale: 1, transition: { duration: 0.8, curve: "easeOut" as const } }],
  racks: {
    flare: { ...TAPPED, on: "ball", moves: [{ to: "halo.strength", scale: 0.4 }, { to: "haze.strength", scale: 0.12 }, { to: "ball.radius", scale: 3 }] },
    glints: { ...TAPPED, on: "mirrors (path)", knobs: { rise: 0.05, fall: 0.6 }, moves: [{ to: `${MIRROR}.fill.l`, scale: 0.3 }, { to: `${MIRROR}.alpha`, scale: 0.4 }] },
    gather: { ...HELD, on: "ball", knobs: { build: 1.8, release: 1 }, moves: [{ to: "halo.spread", scale: 20 }, { to: "halo.strength", scale: 0.1 }] },
    aims: { behaviour: "eases", on: "head", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: "head.angle", scale: -55 }] },
    turns: { behaviour: "spins", on: "mirrors (path)", in: { speed: 0.06 }, adds: { speed: [{ from: "gather.amount", amount: 0.5 }] }, moves: [{ to: "mirrors (path).along", scale: 1 }] },
    dances: { behaviour: "swing", on: "ball", in: { beat: "hit" }, knobs: { depth: 1, lapse: 2.5, settle: 0.5 }, moves: [{ to: "head.angle", scale: 26 }, { to: "ball.x", scale: 9 }, { to: "mirrors (path).x", scale: 9 }, { to: "halo.x", scale: 9 }] },
  },
  exposes: { properties: [], events: { step: { when: "landed.on" } } },
} as const satisfies EntityDefinition;

export const LIGHT_SHOW = {
  inputs: DEFAULT_INPUTS,
  entities: { rig: { definition: RIG, racks: ["flare", "glints", "gather", "aims", "turns", "dances"], position: { x: 0, y: 0 }, label: "light rig" } },
} as const satisfies SceneDefinition;
