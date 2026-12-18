// The small circle: the circle at a smaller size. Plain data, like the circle:
// it is the circle's definition with a smaller radius, and nothing else. It
// never grows past 115 px, so it never turns red.

import type { EntityDefinition } from "../../src/scene/index.ts";
import { CIRCLE } from "./circle.ts";

export const SMALL_CIRCLE = {
  ...CIRCLE,
  properties: {
    ...CIRCLE.properties,
    // CSS pixels: under half the circle's size.
    radius: { rest: 36, range: { min: 10, max: 80 } },
  },
} as const satisfies EntityDefinition;
