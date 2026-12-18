// The scene, as plain data: the entities that run together, each with the
// behaviours it starts with. The scene module runs it (src/scene/scene.ts).
// The circle is its one entity for now.

import type { SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "./entities/circle.ts";

export const SCENE = {
  entities: {
    circle: { definition: CIRCLE, behaviours: ["breathing", "excitement"] },
  },
} as const satisfies SceneDefinition;
