// Tessellation: one tiling that becomes others. A field of hexagons in a
// honeycomb, a star on each, and all that tells one tiling from another is a
// few numbers they share: how far a star's sides are drawn in, how it is
// turned, how large the hexagon under it is. At rest a slow wave carries those
// out from the middle, so the field is stars here and hexagons there; a hold
// takes all of it to another figure, from where it is held on.
//
//   a tap     a wave goes out from the tile touched, each turning as it passes
//   a hold    the pattern folds: the stars fill out to hexagons, turned a
//             twelfth, and their gaps to triangles; let go, and it opens again
//   a drag    leans it, across and up
//   build-up  the colours go round
//
// Relationships tried: a wave across a field (a phase by place), a wave from a
// place (a delay by distance), and a tiling as a point in between two.

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

/** From one tile's middle to the next. */
const GAP = 46;
/** From a tile's middle to its corner, where it meets its neighbours. */
const CORNER = GAP / Math.sqrt(3);
/** Seconds a touch takes to cross the field. */
const SPREAD = 0.9;
/** How far the field goes; darker toward it, so it has no edge. */
const FAR = 240;

const outward = { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: SPREAD }] } as const;
const out = `sqrt(x * x + y * y) / ${FAR}`;

const field: ArrangementRoot = {
  count: 91,
  steps: [
    { use: "hex", knobs: { gap: GAP } },
    // The hue goes round with the direction and on with the distance: a slow spiral of colour.
    { set: { lit: `max(0, 1 - (${out}) ^ 2)`, h: `200 + 150 * (${out}) + 40 * sin(3 * atan2(y, x))` } },
  ],
  each: {
    tile: { kind: "polygon", properties: { sides: 6, radius: CORNER - 1, "fill.l": "0.1 + 0.34 * lit", "fill.c": "0.13 * lit", "fill.h": "h" } },
    star: { kind: "polygon", properties: { sides: 6, star: 0.42, radius: CORNER - 1, "fill.l": "0.16 + 0.62 * lit", "fill.c": "0.13 * lit", "fill.h": "h + 60" } },
    heart: { kind: "polygon", properties: { sides: 6, radius: CORNER * 0.3, angle: 30, "fill.l": "0.2 + 0.74 * lit", "fill.c": "0.09 * lit", "fill.h": "h + 150" } },
  },
  reach: { hit: { delay: outward }, note: { delay: outward } },
};
const each = (part: "tile" | "star" | "heart", property: string) => `field › ${part} (each).${property}`;

const FIELD = {
  components: {
    glow: { kind: "glow", properties: { spread: { rest: 120 }, strength: { rest: 0.12 }, ...colour("fill", 0.6, 0.15, 230) } },
    voice: played(BEHAVIOURS.Sparkle!, undefined, { level: 0.55, note: 62, wave: 0, bright: 7000 }),
  },
  order: ["field", "glow"],
  arrangements: { field },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    // One slow breath of the whole figure; the wave a tap sends is over it.
    opens: { behaviour: "breathes", on: "field (path)", knobs: { period: 9 }, moves: [{ to: each("star", "star"), scale: 0.26 }, { to: each("heart", "radius"), scale: 6 }] },
    turning: { behaviour: "spins", on: "field (path)", in: { speed: 0.004 }, moves: [{ to: "field (path).angle", scale: 360 }] },
    wave: { ...TAPPED, on: "field (path)", knobs: { rise: 0.12, fall: 0.75 }, moves: [{ to: each("star", "angle"), scale: 60 }, { to: each("star", "fill.l"), scale: 0.18 }, { to: each("heart", "scale"), scale: 1 }, { to: each("tile", "scale"), scale: -0.3 }] },
    folds: { ...HELD, on: "field (path)", knobs: { build: 1.3, release: 1.1 }, moves: [{ to: each("star", "star"), scale: -0.6 }, { to: each("star", "angle"), scale: 30 }, { to: each("star", "scale"), scale: -0.13 }, { to: each("heart", "angle"), scale: 90 }, { to: each("heart", "radius"), scale: 7 }, { to: each("tile", "fill.h"), scale: 110 }, { to: "glow.strength", scale: 0.14 }] },
    across: { behaviour: "eases", on: "field (path)", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: each("star", "angle"), scale: 45 }, { to: "field (path).x", scale: 24 }] },
    up: { behaviour: "eases", on: "field (path)", in: { to: "dragUp" }, knobs: { time: 0.2 }, moves: [{ to: "field (path).tall", scale: 0.15 }, { to: "field (path).y", scale: -24 }] },
    colours: { behaviour: "follows", on: "field (path)", in: { value: "mod" }, moves: [{ to: each("tile", "fill.h"), scale: 200 }, { to: each("star", "fill.h"), scale: 200 }] },
    sings: { behaviour: "follows", on: "glow", in: { value: "level of voice voice" }, moves: [{ to: "glow.strength", scale: 0.2 }, { to: "field (path).scale", scale: 0.03 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const TESSELLATION = {
  inputs: DEFAULT_INPUTS,
  entities: { field: { definition: FIELD, racks: Object.keys(FIELD.racks), position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
