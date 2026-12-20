// Orbitals: a sun, three planets on faint orbit lines, and moons round two of
// them. One entity, every body a component: a planet is a disc placed by
// its x and y, a moon a disc nested in its planet, so it rides along.
//
//   a tap     energy: the whole system turns up to four times as fast, and the sun flares
//   a hold    heat: the orbits draw in toward the sun, and it reddens; let go and they spring out
//   build-up  the orbits widen by half
//
// Relationships tried: rotation round a centre (a phase turned into x and y),
// nesting (a moon round a moving planet), one clock with many rates (each
// body a multiple of one turning phase), and size of a whole system by one
// value (every orbit's radius times one factor).

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { around, colour, placeLinks, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

/** Each planet: its orbit's radius, its turns per unit of the system's clock, its size and hue. */
const PLANETS = { p1: { r: 62, k: 1, size: 9, h: 200 }, p2: { r: 108, k: 0.55, size: 15, h: 330 }, p3: { r: 158, k: 0.3, size: 12, h: 280 } } as const;
/** Each moon: its planet, its distance, its rate, its size. */
const MOONS = { m1: { of: "p2", r: 30, k: 3, size: 4 }, m2: { of: "p3", r: 26, k: -2.2, size: 3.5 }, m3: { of: "p3", r: 40, k: 1.4, size: 3 } } as const;

export const SYSTEM = {
  components: {
    // Faint lines where the planets go: rings whose radius the orbit factor sets.
    ...Object.fromEntries(Object.keys(PLANETS).map((p) => [`${p}Orbit`, { kind: "ring", properties: { radius: { rest: 0 }, alpha: { rest: 0.14 }, ...colour("fill", 0.7, 0.04, 260) } }])),
    sun: { kind: "disc", properties: { radius: { rest: 34, range: { min: 10, max: 120 } }, ...colour("fill", 0.9, 0.12, 85) } },
    sunGlow: { kind: "glow", parent: "sun", anchor: "edge", properties: { strength: { rest: 0.3, maxRate: 4 }, spread: { rest: 22 }, ...colour("fill", 0.85, 0.16, 70) } },
    ...Object.fromEntries(Object.entries(PLANETS).flatMap(([p, planet]) => [
      [p, { kind: "disc", properties: { radius: { rest: planet.size }, x: { rest: 0, range: { min: -400, max: 400 } }, y: { rest: 0, range: { min: -400, max: 400 } }, ...colour("fill", 0.78, 0.13, planet.h) } }],
      [`${p}Glow`, { kind: "glow", parent: p, anchor: "edge", properties: { strength: { rest: 0.25 }, spread: { rest: 14 }, ...colour("fill", 0.8, 0.12, planet.h) } }],
    ])),
    ...Object.fromEntries(Object.entries(MOONS).map(([m, moon]) => [m, { kind: "disc", parent: moon.of, properties: { radius: { rest: moon.size }, x: { rest: 0, range: { min: -100, max: 100 } }, y: { rest: 0, range: { min: -100, max: 100 } }, ...colour("fill", 0.85, 0.03, 240) } }])),
  },
  properties: {},
  nodes: {
    // One clock for the system: 0.12 turns a second at rest (a planet with k 1
    // goes round in about 8 s), up to four times that with energy.
    quick: { op: "multiply", a: "energy", b: 0.36 },
    pace: { op: "add", a: "quick", b: 0.12 },
    ...turning("clock", "pace"),
    // How wide the orbits are: 1, plus half the build-up, less 0.45 of the heat.
    wider: { op: "multiply", a: "build", b: 0.5 },
    tighter: { op: "multiply", a: "heat", b: -0.45 },
    opened: { op: "add", a: "wider", b: "tighter" },
    reach: { op: "add", a: "opened", b: 1 },
    // Each planet's phase and place.
    ...Object.fromEntries(Object.entries(PLANETS).flatMap(([p, planet]) => [
      [`${p}.phase`, { op: "multiply", a: "clock", b: planet.k }],
      [`${p}.r`, { op: "multiply", a: "reach", b: planet.r }],
    ])),
    ...Object.assign({}, ...Object.entries(PLANETS).map(([p], i) => around(`${p}Path`, `${p}.phase`, i / 3, `${p}.r`))),
    // Each moon round its planet.
    ...Object.fromEntries(Object.entries(MOONS).map(([m, moon]) => [`${m}.phase`, { op: "multiply", a: "clock", b: moon.k }])),
    ...Object.assign({}, ...Object.entries(MOONS).map(([m, moon]) => around(`${m}Path`, `${m}.phase`, 0, moon.r))),
  },
  links: [
    ...Object.entries(PLANETS).flatMap(([p, planet]) => [...placeLinks(`${p}Path`, p), { from: "reach", to: `${p}Orbit.radius`, scale: planet.r }]),
    ...Object.keys(MOONS).flatMap((m) => placeLinks(`${m}Path`, m)),
    // The sun flares with energy and reddens with heat.
    { from: "energy", to: "sun.radius", scale: 16 },
    { from: "energy", to: "sunGlow.strength", scale: 0.5 },
    { from: "heat", to: "sun.fill.h", scale: -50 },
    { from: "heat", to: "sunGlow.fill.h", scale: -50 },
    { from: "energy", to: "p1Glow.strength", scale: 0.5 },
    { from: "energy", to: "p2Glow.strength", scale: 0.5 },
    { from: "energy", to: "p3Glow.strength", scale: 0.5 },
  ],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

export const ORBITALS = {
  inputs: DEFAULT_INPUTS,
  entities: { system: { definition: SYSTEM, racks: [], position: { x: 0, y: 0 }, label: "solar system" } },
} as const satisfies SceneDefinition;
