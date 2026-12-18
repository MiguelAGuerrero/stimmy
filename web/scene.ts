// The scene, as plain data: the entities that run together, each with the
// racks it starts with; the templates made many times; and the routes
// that say what events cause. The scene module runs it (src/scene/scene.ts).

import type { SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "./entities/circle.ts";
import { RING } from "./entities/ring.ts";
import { SMALL_CIRCLE } from "./entities/small.ts";

export const SCENE = {
  entities: {
    // At the centre of the scene.
    circle: { definition: CIRCLE, racks: ["breathing", "excitement"], position: { x: 0, y: 0 } },
    // Up and to the right of the circle, and moving with it. It breathes on its
    // own, and knows the circle only through the routes below.
    small: { definition: SMALL_CIRCLE, racks: ["breathing"], position: { x: 110, y: -150 }, parent: "circle", label: "small circle" },
  },
  templates: {
    // Four rings at most at once, each live for a second, centred on the
    // entity that spawned it, and following it.
    ring: { definition: RING, racks: [], position: { x: 0, y: 0 }, size: 4, life: 1 },
  },
  routes: [
    // A tap while excited sends a ring out from the circle's edge. The event
    // carries the circle's radius as "from", the ring's starting radius.
    { from: "circle", on: "excited tap", spawn: "ring" },
    // When the circle becomes excited, the small circle pulses once: a tap,
    // given on the next step.
    { from: "circle", on: "excited", give: { to: "small", input: "tap", value: 1 } },
  ],
} as const satisfies SceneDefinition;
