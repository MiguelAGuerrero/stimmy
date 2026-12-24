// Orbitals: a small solar system seen from above its plane. Each world goes
// round on a layout of one copy: a ring whose start is what turns and whose
// height is how far the whole is tipped over, so one number tips every orbit
// at once and no world is squashed by it. Day and night on each are a dark disc
// clipped to it, on the side away from the sun.
//
//   a tap     the system turns up to four times as fast, and the sun flares
//   a hold    the orbits draw in; and the sun goes red
//   a drag    tips it: up, from above; down, along its edge
//   build-up  the orbits widen by half
//
// Relationships tried: one clock with many rates (each body a multiple of one
// turning phase), one frame for many paths, light that has a side, and a sound
// for a speed (the hum is as high as the system is quick).

import type { ArrangementRoot, BehaviourUse, ComponentUse, EntityDefinition, Made, NodeDefinition, SceneDefinition } from "../../src/scene/index.ts";
import type { Link } from "../../src/core/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, played, TAPPED, turning } from "./build.ts";

interface World {
  readonly out: number;
  readonly size: number;
  /** Times round for one of the clock's. */
  readonly rate: number;
  /** Where it begins, a share of a turn. */
  readonly start: number;
  readonly fill: readonly [number, number, number];
  readonly band?: readonly [number, number, number];
  readonly moon?: true;
  readonly ringed?: true;
}
const WORLDS: Readonly<Record<string, World>> = {
  ember: { out: 58, size: 7, rate: 1.7, start: 0.1, fill: [0.68, 0.14, 40] },
  tide: { out: 87, size: 11, rate: 1, start: 0.62, fill: [0.68, 0.13, 235], band: [0.8, 0.12, 165], moon: true },
  giant: { out: 136, size: 17, rate: 0.52, start: 0.36, fill: [0.78, 0.1, 70], band: [0.62, 0.12, 40], ringed: true },
  far: { out: 170, size: 9, rate: 0.33, start: 0.93, fill: [0.72, 0.13, 305], moon: true },
};
const NAMES = Object.keys(WORLDS);
/** How tipped over it is at rest: 1 from right above. */
const TIPPED = 0.62;

/** A round part of a world. */
const ball = ([l, c, h]: readonly [number, number, number], radius: number, more: object = {}): Made => ({ kind: "disc", properties: { radius, "fill.l": l, "fill.c": c, "fill.h": h }, ...more } as Made);

const components: Record<string, ComponentUse> = {
  space: { kind: "glow", properties: { spread: { rest: 190 }, strength: { rest: 0.14 }, ...colour("fill", 0.42, 0.14, 285) } },
  corona: { kind: "glow", properties: { spread: { rest: 58 }, strength: { rest: 0.32, maxRate: 4 }, ...colour("fill", 0.75, 0.17, 55) } },
  sun: { kind: "disc", properties: { radius: { rest: 29, range: { min: 10, max: 120 } }, ...colour("fill", 0.9, 0.14, 85) } },
  // Its spots and swirls: a flower turning under its skin.
  swirl: { kind: "form", parent: "sun", clip: "inside", properties: { radius: { rest: 27 }, points: { rest: 7 }, pinch: { rest: 1 }, round: { rest: 2.4 }, opacity: { rest: 0.55 }, ...colour("fill", 0.97, 0.1, 100) } },
  hum: played({ slots: { rest: { how: "Freeze", spot: "release" }, hold: { how: "Freeze", spot: "release" }, touch: { how: "Once", spot: "attack" } }, bends: { up: [{ to: "brightness", amount: 0.4 }] } }, undefined, { level: 0.22, note: 45, wave: 1, bright: 1400 }),
};
const arrangements: Record<string, ArrangementRoot> = {
  stars: {
    count: 90,
    steps: [{ use: "scatter", knobs: { radius: 250, seed: 11 } }, { use: "twinkle", knobs: { amount: 0.3, period: 4 } }],
    each: { star: { kind: "form", properties: { radius: "0.6 + 1.2 * hash", points: 0, "fill.l": 0.88, "fill.c": 0.06, "fill.h": "50 + 240 * hash", alpha: 0.6 } } },
  },
  flames: {
    count: 32,
    steps: [{ use: "ring", knobs: { radius: 32 } }, { use: "face out" }, { use: "pulse", knobs: { amount: 0.25, period: 3.1, ripple: 5 } }],
    each: { flame: { kind: "form", properties: { radius: "8 + 5 * hash", stretch: 0.55, points: 2, pinch: 0.7, round: 0.7, "fill.l": 0.78, "fill.c": 0.17, "fill.h": 60, alpha: 0.6 } } },
    reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.4 }] } } },
  },
  // Rock, between the near worlds and the far.
  belt: {
    count: 70,
    path: { tall: TIPPED },
    steps: [{ use: "ring", knobs: { radius: 110 } }, { use: "jitter", knobs: { amount: 13, seed: 2 } }],
    each: { rock: { kind: "form", properties: { radius: "0.7 + 1.5 * hash", points: 3, pinch: 4, round: 6, "fill.l": "0.5 + 0.25 * hash", "fill.c": 0.04, "fill.h": 60 } } },
  },
};
const nodes: Record<string, NodeDefinition> = {
  // One clock: 0.09 turns a second at rest, up to four times that as it flares.
  quick: { op: "multiply", a: "flare.amount", b: 0.3 },
  pace: { op: "add", a: "quick", b: 0.09 },
  ...turning("clock", "pace"),
  // How wide the orbits are: 1, plus half the build-up, less 0.42 of the gather.
  wider: { op: "multiply", a: "mod", b: 0.5 },
  tighter: { op: "multiply", a: "gather.amount", b: -0.42 },
  opened: { op: "add", a: "wider", b: "tighter" },
  reach: { op: "add", a: "opened", b: 1 },
};
const links: Link[] = [];

for (const [name, { out, size, rate, start, fill, band, moon, ringed }] of Object.entries(WORLDS)) {
  // Its line, drawn as dots: a ring of its own, tipped as it is.
  arrangements[`${name} line`] = { count: Math.round(out * 0.62), path: { tall: TIPPED }, steps: [{ use: "ring", knobs: { radius: 1 } }], each: { dot: { kind: "disc", properties: { radius: 0.8, "fill.l": 0.62, "fill.c": 0.06, "fill.h": 265 } } } };
  // The world on its one copy. Its night is a disc clipped to it, set off from its middle on the side away from the sun.
  arrangements[name] = {
    count: 1,
    path: { tall: TIPPED },
    // Both are the links' to say.
    steps: [{ use: "ring", knobs: { radius: 1, start: 0 } }],
    each: {
      ...(ringed ? { hoop: { kind: "disc", properties: { radius: size * 1.95, tall: 0.34, angle: -18, "fill.l": 0.72, "fill.c": 0.07, "fill.h": 80 } } as Made } : {}),
      ball: ball(fill, size),
      ...(band === undefined ? {} : { band: ball(band, size * 0.98, { clip: "inside", properties: { radius: size, tall: 0.28, y: size * 0.18, angle: -18, "fill.l": band[0], "fill.c": band[1], "fill.h": band[2] } }) }),
      night: ball([0.12, 0.05, 285], size * 1.1, { clip: "inside" }),
      ...(moon ? { moon: ball([0.9, 0.03, 250], size * 0.26) } : {}),
    },
  };
  Object.assign(nodes, {
    [`${name} laps`]: { op: "multiply", a: "clock", b: rate },
    [`${name} at`]: { op: "add", a: `${name} laps`, b: start },
    [`${name} far`]: { op: "multiply", a: "reach", b: out },
    // Which way is out from the sun, as it is drawn.
    [`${name} turn`]: { op: "multiply", a: `${name} at`, b: 2 * Math.PI },
    [`${name} cos`]: { op: "math", fn: "cos", a: `${name} turn` },
    [`${name} sin`]: { op: "math", fn: "sin", a: `${name} turn` },
    [`${name} moon turn`]: { op: "multiply", a: "clock", b: -2 * Math.PI * 3.1 },
    [`${name} moon cos`]: { op: "math", fn: "cos", a: `${name} moon turn` },
    [`${name} moon sin`]: { op: "math", fn: "sin", a: `${name} moon turn` },
  });
  links.push(
    { from: `${name} at`, to: `${name} (path).ring.start`, scale: 1 },
    { from: `${name} far`, to: `${name} (path).ring.radius`, scale: 1 },
    { from: `${name} far`, to: `${name} line (path).ring.radius`, scale: 1 },
    { from: `${name} cos`, to: `${name} › night (each).x`, scale: size },
    { from: `${name} sin`, to: `${name} › night (each).y`, scale: size },
    ...(moon ? [{ from: `${name} moon cos`, to: `${name} › moon (each).x`, scale: size * 1.9 }, { from: `${name} moon sin`, to: `${name} › moon (each).y`, scale: size * 1.2 }] : []),
  );
}
/** Every orbit, tipped alike. */
const tips = (by: number): BehaviourUse["moves"] => ["belt", ...NAMES.flatMap((name) => [name, `${name} line`])].map((name) => ({ to: `${name} (path).tall`, scale: by }));

export const SYSTEM: EntityDefinition = {
  components,
  order: ["space", "stars", ...NAMES.map((name) => `${name} line`), "belt", "corona", "flames", "sun", "swirl", ...NAMES],
  arrangements,
  properties: {},
  nodes,
  links,
  racks: {
    flare: { ...TAPPED, on: "sun", knobs: { rise: 0.08, fall: 1.1 }, moves: [{ to: "sun.radius", scale: 7 }, { to: "corona.strength", scale: 0.35 }, { to: "corona.spread", scale: 26 }, { to: "hum.note", scale: 7 }, { to: "hum.bright", scale: 1800 }] },
    licks: { ...TAPPED, on: "flames (path)", knobs: { rise: 0.1, fall: 0.8 }, moves: [{ to: "flames › flame (each).radius", scale: 13 }] },
    gather: { ...HELD, on: "sun", knobs: { build: 2.4, release: 1 }, moves: [{ to: "sun.fill.h", scale: -45 }, { to: "sun.fill.l", scale: -0.16 }, { to: "sun.fill.c", scale: 0.05 }, { to: "swirl.fill.h", scale: -45 }, { to: "swirl.fill.l", scale: -0.14 }, { to: "corona.fill.h", scale: -35 }, { to: "corona.spread", scale: 40 }, { to: "sun.radius", scale: 7 }, { to: "flames › flame (each).fill.h", scale: -30 }, { to: "flames (path).scale", scale: 0.22 }, { to: "belt (path).scale", scale: -0.42 }, { to: "hum.note", scale: -7 }, { to: "hum.level", scale: 0.2 }] },
    tips: { behaviour: "eases", on: "sun", in: { to: "dragUp" }, knobs: { time: 0.3 }, moves: tips(0.5) },
    churns: { behaviour: "spins", on: "sun", in: { speed: 0.03 }, moves: [{ to: "swirl.angle", scale: 360 }, { to: "flames (path).angle", scale: -360 }, { to: "belt (path).along", scale: 0.6 }] },
    breathing: { behaviour: "breathes", on: "sun", knobs: { period: 6 }, moves: [{ to: "corona.strength", scale: 0.1 }, { to: "sun.radius", scale: 1.5 }] },
  },
  exposes: { properties: [], events: {} },
};

export const ORBITALS: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: { system: { definition: SYSTEM, racks: Object.keys(SYSTEM.racks!), position: { x: 0, y: 0 }, label: "solar system" } },
};
