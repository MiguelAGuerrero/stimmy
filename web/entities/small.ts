// The small circle: the circle at under half its size. Plain data, like the
// circle: the circle's nodes, with its own radius, and its own links and
// breathing scaled to that radius (finding 32.6). A tap swells it by about
// the same share of its size as it swells the circle, and a pulse with a
// breath fits in its range. It offers breathing only: the circle's mood is
// the circle's.

import type { EntityDefinition } from "../../src/scene/index.ts";
import { CIRCLE } from "./circle.ts";

export const SMALL_CIRCLE = {
  ...CIRCLE,
  properties: {
    ...CIRCLE.properties,
    // CSS pixels: under half the circle's size, 0.45 of it.
    radius: { rest: 36, range: { min: 10, max: 90 } },
  },
  // The circle's links, with every move of the radius at 0.45 of the circle's.
  links: [
    { from: "energy", to: "radius", scale: 18 },
    { from: "energy", to: "glow", scale: 1 },
    { from: "heat", to: "radius", scale: -18 },
    { from: "heat", to: "glow", scale: 0.9 },
    { from: "shake", to: "radius", scale: 1.8 },
    { from: "size", to: "radius", scale: 9 },
    { from: "redness", to: "fill.l", scale: -0.18404463938544846 },
    { from: "redness", to: "fill.c", scale: 0.17168330773615673 },
    { from: "redness", to: "fill.h", scale: 131.0338851923426 },
  ],
  racks: {
    breathing: { rack: "breathing", about: "swells and glows every 4.5 s", id: "breath", period: 4.5, drives: { radius: 2.9, glow: 0.12 } },
  },
} as const satisfies EntityDefinition;
