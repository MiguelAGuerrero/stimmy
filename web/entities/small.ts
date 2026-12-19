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
  components: {
    disc: {
      kind: "disc",
      properties: {
        // CSS pixels: under half the circle's size, 0.45 of it.
        radius: { rest: 36, range: { min: 10, max: 90 } },
        glow: CIRCLE.components.disc.properties.glow,
      },
    },
    halo: {
      kind: "ring",
      properties: {
        radius: { rest: 52, range: { min: 0, max: 1000 } },
        alpha: CIRCLE.components.halo.properties.alpha,
      },
    },
  },
  nodes: { ...CIRCLE.nodes, "halo.follow": { op: "add", a: "disc.radius", b: -36 } },
  // The circle's links, with every move of the radius at 0.45 of the circle's.
  links: [
    { from: "energy", to: "disc.radius", scale: 18 },
    { from: "energy", to: "disc.glow", scale: 1 },
    { from: "heat", to: "disc.radius", scale: -18 },
    { from: "heat", to: "disc.glow", scale: 0.9 },
    { from: "shake", to: "disc.radius", scale: 1.8 },
    { from: "size", to: "disc.radius", scale: 9 },
    { from: "redness", to: "disc.fill.l", scale: 1, blend: "mix", toward: 0.6279553606145516 },
    { from: "redness", to: "disc.fill.c", scale: 1, blend: "mix", toward: 0.2576833077361567 },
    { from: "redness", to: "disc.fill.h", scale: 1, blend: "mix", toward: 389.2338851923426 },
    { from: "halo.follow", to: "halo.radius", scale: 1 },
    { from: "energy", to: "halo.alpha", scale: 0.6 },
    { from: "redness", to: "halo.fill.l", scale: 1, blend: "mix", toward: 0.6279553606145516 },
    { from: "redness", to: "halo.fill.c", scale: 1, blend: "mix", toward: 0.2576833077361567 },
    { from: "redness", to: "halo.fill.h", scale: 1, blend: "mix", toward: 389.2338851923426 },
  ],
  racks: {
    breathing: { rack: "breathing", about: "swells and glows every 4.5 s", id: "breath", period: 4.5, drives: { "disc.radius": 2.9, "disc.glow": 0.12 } },
  },
} as const satisfies EntityDefinition;
