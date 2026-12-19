// The Hierarchy's meter: how far an entity is from rest, from its surface.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, stepScene, replaceEntity, aimed } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENE } from "../web/scene.ts";
import { activity } from "../web/ui/hierarchy.ts";

test("an entity at rest shows no activity, and a hit shows some, never more than 1", () => {
  const world = createScene(SCENE, LIBRARY);
  replaceEntity(world, "circle", { racks: [] });
  stepScene(world, aimed({}), 0.01);
  assert.equal(activity(world.entities.circle!), 0);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.05);
  stepScene(world, aimed({ circle: { hit: 0 } }), 0.05);
  const level = activity(world.entities.circle!);
  assert.ok(level > 0 && level <= 1, `activity ${level}`);
});
