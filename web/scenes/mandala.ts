// Mandala: three rings of petals round a glowing centre, each ring turning
// the other way from the one inside it, the whole breathing slowly.
//
//   a tap     energy: it blooms: the rings open out and the petals swell
//   a hold    heat: it closes in on itself and warms; let go and it opens past rest
//   build-up  the rings turn faster
//
// Relationships tried: radial symmetry (n copies a share of a turn apart),
// counter-rotation (rings turning at opposite rates from one clock),
// breathing of the whole (one value scaling every ring's radius), and
// layering (discs, rings and glows on top of each other, inner to outer).

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { around, colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

/** Each ring: how many petals, how far out, its rate (negative turns the other way), its kind, size and hue. */
const RINGS = [
  { id: "inner", n: 8, r: 52, k: 1, kind: "disc", size: 10, h: 300 },
  { id: "middle", n: 12, r: 96, k: -0.6, kind: "ring", size: 13, h: 200 },
  { id: "outer", n: 16, r: 142, k: 0.35, kind: "disc", size: 7, h: 160 },
] as const;

const petals = RINGS.flatMap((ring) => Array.from({ length: ring.n }, (_, i) => ({ ring, id: `${ring.id}${i + 1}`, at: i / ring.n })));

export const MANDALA_ENTITY = {
  components: {
    heart: { kind: "disc", properties: { radius: { rest: 20, range: { min: 4, max: 80 } }, ...colour("fill", 0.92, 0.09, 60) } },
    heartGlow: { kind: "glow", parent: "heart", anchor: "edge", properties: { strength: { rest: 0.5, maxRate: 4 }, spread: { rest: 50 }, ...colour("fill", 0.8, 0.14, 40) } },
    ...Object.fromEntries(petals.map((p) => [p.id, {
      kind: p.ring.kind,
      properties: {
        radius: { rest: p.ring.size },
        x: { rest: 0, range: { min: -400, max: 400 } },
        y: { rest: 0, range: { min: -400, max: 400 } },
        ...(p.ring.kind === "ring" ? { alpha: { rest: 0.8 } } : {}),
        ...colour("fill", 0.75, 0.14, p.ring.h),
      },
    }])),
  },
  properties: {},
  nodes: {
    // A slow breath: 0 to 1 every 6 s.
    breath: { preset: "oscillator", low: 0, high: 1, period: 6 },
    // How open it is: 1, plus a breath of 0.06, plus 0.35 of energy, less 0.45 of heat.
    breathes: { op: "multiply", a: "breath", b: 0.06 },
    blooms: { op: "multiply", a: "energy", b: 0.35 },
    closes: { op: "multiply", a: "heat", b: -0.45 },
    open1: { op: "add", a: "breathes", b: "blooms" },
    open2: { op: "add", a: "open1", b: "closes" },
    open: { op: "add", a: "open2", b: 1 },
    // One clock: 0.04 turns a second, up to 0.2 with build-up.
    hurry: { op: "multiply", a: "build", b: 0.16 },
    pace: { op: "add", a: "hurry", b: 0.04 },
    ...turning("clock", "pace"),
    ...Object.fromEntries(RINGS.flatMap((ring) => [
      [`${ring.id}.phase`, { op: "multiply", a: "clock", b: ring.k }],
      [`${ring.id}.r`, { op: "multiply", a: "open", b: ring.r }],
    ])),
    ...Object.assign({}, ...petals.map((p) => around(`${p.id}Path`, `${p.ring.id}.phase`, p.at, `${p.ring.id}.r`))),
  },
  links: [
    ...petals.flatMap((p) => [
      { from: `${p.id}Path.x`, to: `${p.id}.x`, scale: 1 },
      { from: `${p.id}Path.y`, to: `${p.id}.y`, scale: 1 },
      { from: "energy", to: `${p.id}.radius`, scale: p.ring.size * 0.5 },
      { from: "heat", to: `${p.id}.fill.h`, scale: -70 },
      { from: "breath", to: `${p.id}.fill.l`, scale: 0.08 },
    ]),
    { from: "energy", to: "heart.radius", scale: 10 },
    { from: "energy", to: "heartGlow.strength", scale: 0.4 },
    { from: "heat", to: "heart.fill.h", scale: -40 },
  ],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

export const MANDALA = {
  inputs: DEFAULT_INPUTS,
  entities: { mandala: { definition: MANDALA_ENTITY, racks: [], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
