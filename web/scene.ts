// The scene, as plain data: the entities that run together, each with the
// behaviours it starts with; the templates made many times; and the routes
// that say what events cause. The scene module runs it (src/scene/scene.ts).

import type { SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "./entities/circle.ts";
import { RING } from "./entities/ring.ts";

export const SCENE = {
  entities: {
    circle: { definition: CIRCLE, behaviours: ["breathing", "excitement"] },
  },
  templates: {
    // Four rings at most at once, each live for a second.
    ring: { definition: RING, behaviours: [], size: 4, life: 1 },
  },
  routes: [
    // A tap while excited sends a ring out from the circle's edge. The event
    // carries the circle's radius as "from", the ring's starting radius.
    { from: "circle", on: "excited tap", spawn: "ring" },
  ],
} as const satisfies SceneDefinition;
