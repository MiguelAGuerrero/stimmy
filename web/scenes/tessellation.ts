// Tessellation: a hexagonal field of 61 tiles, a wave rolling out from the
// middle across it in colour and size. Every tile is its own entity, placed
// on the grid, and told how far from the middle it is and at what angle by
// its placement's feeds: the only way a placement can make one copy differ.
//
//   a tap     on one tile: it alone swells and brightens
//   a hold    on one tile: it shrinks and warms
//   a sound   heard by every tile at once: a sound's beats pulse the field
//   build-up  the wave rolls faster and the colours spread wider
//
// Relationships tried: one definition placed many times, a phase offset by
// place (a wave across space), a spiral (offset by angle as well), and the
// local against the global (a tap reaches one tile; a sound, all).

import type { EntityDefinition, Placement, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

/** From one tile's centre to the next, in CSS pixels. */
const GAP = 36;
/** Rings of tiles round the middle one: 3 × RINGS × (RINGS + 1) + 1 tiles. */
const RINGS = 4;

export const TILE = {
  components: {
    tile: { kind: "disc", properties: { radius: { rest: 13, range: { min: 2, max: 40 } }, ...colour("fill", 0.6, 0.12, 220) } },
    edge: { kind: "ring", properties: { radius: { rest: 17 }, alpha: { rest: 0.18 }, ...colour("fill", 0.75, 0.08, 220) } },
  },
  properties: {},
  nodes: {
    // The field's wave: 0.3 turns a second, up to 0.9 with build-up, behind by
    // how far out the tile is and a little by its angle, so it spirals out.
    hurry: { op: "multiply", a: "build", b: 0.6 },
    pace: { op: "add", a: "hurry", b: 0.3 },
    ...turning("clock", "pace"),
    behind: { op: "multiply", a: "out", b: -1.4 },
    twist: { op: "multiply", a: "angle", b: -1 },
    lag: { op: "add", a: "behind", b: "twist" },
    at: { op: "add", a: "clock", b: "lag" },
    wave: { op: "wave", x: "at", shape: "sine" },
    // Hue: by distance, spread wider with build-up, swung by the wave.
    spreadBy: { op: "multiply", a: "build", b: 120 },
    hueSpan: { op: "add", a: "spreadBy", b: 90 },
    byPlace: { op: "multiply", a: "out", b: "hueSpan" },
  },
  links: [
    { from: "wave", to: "tile.radius", scale: 6 },
    { from: "wave", to: "tile.fill.l", scale: 0.25 },
    { from: "wave", to: "tile.fill.h", scale: 40 },
    { from: "byPlace", to: "tile.fill.h", scale: 1 },
    { from: "wave", to: "edge.alpha", scale: 0.25 },
    { from: "energy", to: "tile.radius", scale: 8 },
    { from: "energy", to: "tile.fill.l", scale: 0.2 },
    { from: "heat", to: "tile.radius", scale: -6 },
    { from: "heat", to: "tile.fill.h", scale: -60 },
  ],
  feeds: PLAYED,
  exposes: {
    properties: [],
    events: {},
    parameters: {
      ...PLAYED_PARAMETERS,
      out: { min: 0, max: 1, about: "how far out from the middle it is" },
      angle: { min: 0, max: 1, about: "its angle round the middle, as a share of a turn" },
    },
  },
} as const satisfies EntityDefinition;

/** Every tile of a hex grid RINGS deep, in axial coordinates (q, r). */
const cells: { q: number; r: number }[] = [];
for (let q = -RINGS; q <= RINGS; q++) {
  for (let r = Math.max(-RINGS, -q - RINGS); r <= Math.min(RINGS, -q + RINGS); r++) cells.push({ q, r });
}

/** A tile placed at (q, r), told its distance and angle by its feeds. */
function placed({ q, r }: { q: number; r: number }): Placement {
  const x = GAP * (q + r / 2);
  const y = GAP * (Math.sqrt(3) / 2) * r;
  const out = Math.round((Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) / RINGS) * 1000) / 1000;
  const angle = Math.round(((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * 1000) / 1000;
  return {
    definition: TILE,
    racks: [],
    position: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 },
    feeds: {
      ...PLAYED,
      nodes: { ...PLAYED.nodes, outHere: { op: "constant", value: out }, angleHere: { op: "constant", value: angle } },
      gives: { ...PLAYED.gives, out: "outHere", angle: "angleHere" },
    },
  };
}

export const TESSELLATION = {
  inputs: DEFAULT_INPUTS,
  entities: Object.fromEntries(cells.map((cell) => [`tile ${cell.q},${cell.r}`, placed(cell)])),
} satisfies SceneDefinition;
