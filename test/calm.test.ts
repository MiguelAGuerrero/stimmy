// Reduce Motion: what is drawn moves less (web/render/calm.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedValues, stepScene } from "../src/scene/index.ts";
import { calmed, CALM_SHARE, stillsOf } from "../web/render/calm.ts";
import { BUILT_IN } from "../web/scenes/index.ts";

test("a tap on the circle: it grows half as far, and glows as much", () => {
  const world = createScene(BUILT_IN.circle!.scene, LIBRARY);
  for (let k = 0; k < 30; k++) stepScene(world, [{ input: "hit", value: k === 2 ? 1 : 0 }], 1 / 120);
  const live = world.entities.circle!;
  const values = { ...exposedValues(live.entity, live.state) };
  const [radius, glow] = [values["disc.radius"]!, values["glow.strength"]!];
  assert.ok(radius > 85 && glow > 0.1, "it answered the tap");
  calmed(values, stillsOf(live.definition, LIBRARY));
  assert.ok(Math.abs(values["disc.radius"]! - (80 + (radius - 80) * CALM_SHARE)) < 1e-9);
  assert.equal(values["glow.strength"], glow);
});

test("what turns holds still, and nothing at rest is changed", () => {
  for (const [name, { scene }] of Object.entries(BUILT_IN)) {
    for (const [entity, { definition }] of Object.entries(scene.entities)) {
      const made = expandRepeats(definition, LIBRARY);
      const stills = stillsOf(made, LIBRARY);
      // Added to 0, a -0 is 0.
      const rests = Object.fromEntries(stills.map(([property, rest]) => [property, rest + 0]));
      assert.deepEqual(calmed({ ...rests }, stills), rests, `${name} ${entity}`);
      const turned = Object.fromEntries(stills.map(([property, rest]) => [property, rest + 90]));
      const now = calmed(turned, stills);
      for (const [property, rest, share] of stills) assert.ok(Math.abs(now[property]! - (rest + 90 * share)) < 1e-9);
      for (const [property, , share] of stills) if (property.endsWith(".angle")) assert.equal(share, 0);
    }
  }
});
