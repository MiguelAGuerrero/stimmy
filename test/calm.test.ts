// Reduce Motion: what is drawn moves less (web/render/calm.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedValues, layout, registryOf, stepScene } from "../src/scene/index.ts";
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
      const made = expandRepeats(definition, registryOf(scene, LIBRARY));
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

test("a group that flows along its path as it is turned moves no more than it does in full", () => {
  for (const name of ["shell", "sunburst"]) {
    const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
    const live = world.entities[name]!;
    const stills = stillsOf(live.definition, LIBRARY);
    const moved = { full: 0, calm: 0 };
    let was: { full: ReturnType<typeof layout>; calm: ReturnType<typeof layout> } | undefined;
    for (let k = 0; k < 240; k++) {
      stepScene(world, [], 1 / 120);
      const values = { ...exposedValues(live.entity, live.state) };
      const now = { full: layout(live.definition, values, LIBRARY), calm: layout(live.definition, calmed({ ...values }, stills), LIBRARY) };
      for (const which of ["full", "calm"] as const) for (const part in now[which]) if (was !== undefined) moved[which] += Math.hypot(now[which][part]!.x - was[which][part]!.x, now[which][part]!.y - was[which][part]!.y);
      was = now;
    }
    assert.ok(moved.full > 0 && moved.calm <= moved.full * 1.01, `${name}: ${moved.calm} for ${moved.full}`);
  }
});
