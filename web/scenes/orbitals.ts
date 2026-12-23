// Orbitals: a sun, and three planets on faint orbit lines, each with a moon.
// One entity. The planets are one repeat: each copy an arm turned round the
// sun at its own rate, a planet out along it, a moon on an arm of its own
// nested in the planet, and its orbit line. Each copy's distance, rate, size
// and hue come from its index.
//
//   a tap     the whole system turns up to four times as fast, and the sun flares
//   a hold    the orbits draw in toward the sun, and it reddens; let go and they spring out
//   build-up  the orbits widen by half
//
// Relationships tried: rotation round a centre (an arm turned, the body out
// along it), nesting (a moon's arm turning inside a planet's frame, so it
// rides along), one clock with many rates (each body a multiple of one
// turning phase), and size of a whole system by one value.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, TAPPED, turning } from "./build.ts";

export const SYSTEM = {
  // The orbits' lines behind the sun and every planet.
  order: ["planet 1 orbit", "planet 2 orbit", "planet 3 orbit", "sun"],
  components: {
    sun: { kind: "disc", properties: { radius: { rest: 34, range: { min: 10, max: 120 } }, ...colour("fill", 0.9, 0.12, 85) } },
    sunGlow: { kind: "glow", parent: "sun", anchor: "edge", properties: { strength: { rest: 0.3, maxRate: 4 }, spread: { rest: 22 }, ...colour("fill", 0.85, 0.16, 70) } },
  },
  repeats: {
    planet: {
      count: 3,
      components: {
        // A faint line where it goes.
        orbit: { kind: "ring", properties: { radius: { rest: 0 }, alpha: { rest: 0.14 }, ...colour("fill", 0.7, 0.04, 260) } },
        arm: { kind: "disc", properties: { radius: { rest: 0 } } },
        planet: { kind: "disc", parent: "arm", properties: { radius: { rest: 9 }, x: { rest: 0, range: { min: -400, max: 400 } }, ...colour("fill", 0.78, 0.13, 200) } },
        planetGlow: { kind: "glow", parent: "planet", anchor: "edge", properties: { strength: { rest: 0.25 }, spread: { rest: 14 }, ...colour("fill", 0.8, 0.12, 200) } },
        moonArm: { kind: "disc", parent: "planet", properties: { radius: { rest: 0 } } },
        moon: { kind: "disc", parent: "moonArm", properties: { radius: { rest: 3.5 }, x: { rest: 24 }, ...colour("fill", 0.85, 0.03, 240) } },
      },
      nodes: {
        // Out 62, 110, 158 px; round once in 8, 14.8 and 21.6 units of the clock; 9, 12, 15 px; hues a third of the wheel apart from teal.
        spaced: { op: "multiply", a: "@index", b: 48 },
        out: { op: "add", a: "spaced", b: 62 },
        far: { op: "multiply", a: "reach", b: "out" },
        slower: { op: "multiply", a: "@index", b: 0.85 },
        lap: { op: "add", a: "slower", b: 1 },
        phase: { op: "divide", a: "clock", b: "lap" },
        turn: { op: "multiply", a: "phase", b: 360 },
        start: { op: "multiply", a: "@share", b: 360 },
        heading: { op: "add", a: "turn", b: "start" },
        sized: { op: "multiply", a: "@index", b: 3 },
        hued: { op: "multiply", a: "@index", b: 65 },
        // Its moon goes round the other way: 1100° a turn of the clock, about a third of a turn a second at rest.
        moonTurn: { op: "multiply", a: "clock", b: -1100 },
      },
      links: [
        { from: "far", to: "orbit.radius", scale: 1 },
        { from: "heading", to: "arm.angle", scale: 1 },
        { from: "far", to: "planet.x", scale: 1 },
        { from: "sized", to: "planet.radius", scale: 1 },
        { from: "hued", to: "planet.fill.h", scale: 1 },
        { from: "hued", to: "planetGlow.fill.h", scale: 1 },
        { from: "flare.amount", to: "planetGlow.strength", scale: 0.5 },
        { from: "moonTurn", to: "moonArm.angle", scale: 1 },
      ],
    },
  },
  properties: {},
  nodes: {
    // One clock for the system: 0.12 turns a second at rest (the first planet
    // goes round in about 8 s), up to four times that as it flares.
    quick: { op: "multiply", a: "flare.amount", b: 0.36 },
    pace: { op: "add", a: "quick", b: 0.12 },
    ...turning("clock", "pace"),
    // How wide the orbits are: 1, plus half the build-up, less 0.45 of the gather.
    wider: { op: "multiply", a: "mod", b: 0.5 },
    tighter: { op: "multiply", a: "gather.amount", b: -0.45 },
    opened: { op: "add", a: "wider", b: "tighter" },
    reach: { op: "add", a: "opened", b: 1 },
  },
  links: [
  ],
  racks: {
    flare: { ...TAPPED, on: "sun", moves: [{ to: "sun.radius", scale: 16 }, { to: "sunGlow.strength", scale: 0.5 }] },
    gather: { ...HELD, on: "sun", moves: [{ to: "sun.fill.h", scale: -50 }, { to: "sunGlow.fill.h", scale: -50 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const ORBITALS = {
  inputs: DEFAULT_INPUTS,
  entities: { system: { definition: SYSTEM, racks: ["flare", "gather"], position: { x: 0, y: 0 }, label: "solar system" } },
} as const satisfies SceneDefinition;
