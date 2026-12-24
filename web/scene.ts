// The scene, as plain data: the entities that run together, each with the
// racks it starts with; the templates made many times; and the routes
// that say what events cause. The scene module runs it (src/scene/scene.ts).

import type { SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "./entities/circle.ts";
import { RING } from "./entities/ring.ts";
import { DEFAULT_INPUTS } from "./vocabulary.ts";

export const SCENE = {
  // The inputs it defines: the six defaults, as data (docs/signals-plan.md).
  inputs: DEFAULT_INPUTS,
  entities: {
    // At the centre of the scene.
    circle: { definition: CIRCLE, racks: ["pulse", "squeeze", "rise", "breathing", "redness", "shake", "count", "hug", "wreath", "crossing", "glint", "petals", "lead", "opens", "excitement"], position: { x: 0, y: 0 } },
  },
  templates: {
    // Four rings at most at once, each live for a second, centred on the
    // entity that spawned it, and following it.
    ring: { definition: RING, racks: [], position: { x: 0, y: 0 }, size: 4, life: 1 },
  },
  routes: [
    // A hit while excited sends a ring out from the circle's edge. The event
    // carries the circle's radius as "from", the ring's starting radius.
    { from: "circle", on: "excited hit", spawn: "ring" },
  ],
} as const satisfies SceneDefinition;
