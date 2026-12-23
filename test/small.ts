// A second circle beside the page's own, for the tests of what goes between
// entities: the circle at under half its size, pulsed by a route when the
// circle becomes excited. The Circle scene had it until step 319.

import type { EntityDefinition, SceneDefinition } from "../src/scene/index.ts";
import { SCENE } from "../web/scene.ts";
import { CIRCLE } from "../web/entities/circle.ts";

export const SMALL_CIRCLE = {
  ...CIRCLE,
  arrangements: {},
  components: {
    disc: {
      kind: "disc",
      properties: {
        // CSS pixels: under half the circle's size, 0.45 of it.
        radius: { rest: 36, range: { min: 10, max: 90 } },
      },
    },
    glow: CIRCLE.components.glow,
    halo: {
      kind: "ring",
      parent: "disc",
      anchor: "edge",
      properties: {
        radius: { rest: 16, range: { min: 0, max: 1000 } },
        alpha: CIRCLE.components.halo.properties.alpha,
      },
    },
  },
  // The circle's own, with every move of the radius at 0.45 of the circle's.
  racks: {
    pulse: { ...CIRCLE.racks.pulse, moves: [{ to: "disc.radius", scale: 18 }, { to: "glow.strength", scale: 1 }, { to: "halo.alpha", scale: 0.6 }] },
    squeeze: { ...CIRCLE.racks.squeeze, moves: [{ to: "disc.radius", scale: -18 }, { to: "glow.strength", scale: 0.9 }] },
    breathing: {
      behaviour: "breathes",
      on: "disc",
      knobs: { period: 4.5 },
      moves: [{ to: "disc.radius", scale: 2.9 }, { to: "glow.strength", scale: 0.12 }],
    },
  },
} as const satisfies EntityDefinition;

/** The Circle scene with it. */
export const PAIR = {
  ...SCENE,
  entities: {
    ...SCENE.entities,
    small: { definition: SMALL_CIRCLE, racks: ["pulse", "squeeze", "breathing"], position: { x: 110, y: -150 }, parent: "circle", label: "small circle" },
  },
  routes: [
    ...SCENE.routes,
    // A hit, given on the next step.
    { from: "circle", on: "excited", give: { to: "small", input: "hit", value: 1 } },
  ],
} as const satisfies SceneDefinition;
