// Tessellation: a field of 61 hexagons, a wave spiralling out from the
// middle across it in colour, size and twist. One placement, repeated as a
// hexagonal field four rings deep: each copy an entity of its own, told how
// far out it is (`out`) and in which direction (`around`).
//
//   a tap     on one tile: it alone swells, brightens and turns
//   a hold    on one tile: it shrinks and warms
//   a sound   heard by every tile at once: a sound's beats pulse the field
//   build-up  the wave rolls faster and the colours spread wider
//
// Relationships tried: one definition placed many times, a phase offset by
// place (a wave across space), a spiral (offset by direction as well), and
// the local against the global (a tap reaches one tile; a sound, all).

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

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
    hurry: { op: "multiply", a: "build", b: 0.6 },
    pace: { op: "add", a: "hurry", b: 0.3 },
    ...turning("clock", "pace"),
    behind: { op: "multiply", a: "out", b: -1.4 },
    twist: { op: "multiply", a: "around", b: -1 },
    lag: { op: "add", a: "behind", b: "twist" },
    at: { op: "add", a: "clock", b: "lag" },
    wave: { op: "wave", x: "at", shape: "sine" },
    // Hue: by distance, spread wider with build-up, swung by the wave.
    spreadBy: { op: "multiply", a: "build", b: 120 },
    hueSpan: { op: "add", a: "spreadBy", b: 90 },
    byPlace: { op: "multiply", a: "out", b: "hueSpan" },
  },
  links: [
    { from: "wave", to: "tile.radius", scale: 4 },
    { from: "wave", to: "tile.fill.l", scale: 0.25 },
    { from: "wave", to: "tile.fill.h", scale: 40 },
    { from: "wave", to: "tile.angle", scale: 30 },
    { from: "byPlace", to: "tile.fill.h", scale: 1 },
    { from: "energy", to: "tile.radius", scale: 6 },
    { from: "energy", to: "tile.fill.l", scale: 0.2 },
    { from: "energy", to: "tile.angle", scale: 60 },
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
      around: { min: 0, max: 1, about: "its direction from the middle, as a share of a turn" },
    },
  },
} as const satisfies EntityDefinition;

export const TESSELLATION = {
  inputs: DEFAULT_INPUTS,
  entities: { tile: { definition: TILE, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "hex", rings: 4, gap: GAP } } },
} as const satisfies SceneDefinition;
