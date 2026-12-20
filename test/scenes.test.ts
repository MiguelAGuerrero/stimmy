// The page's scenes (web/scenes/, docs/visuals-gaps.md): each builds, runs
// through a tap and a hold, and its properties stay numbers.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, stepScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENES } from "../web/scenes/index.ts";

for (const [name, entry] of Object.entries(SCENES)) {
  test(`the ${name} scene builds and runs through a tap and a hold`, () => {
    const world = createScene(entry.scene, LIBRARY);
    let events = 0;
    for (let i = 0; i < 120 * 4; i++) {
      const t = i / 120;
      const step = stepScene(world, [{ input: "hit", value: t > 0.5 && t < 0.55 ? 1 : 0 }, { input: "note", value: t > 1 && t < 3 ? 1 : 0 }], 1 / 120);
      events += step.events.length;
    }
    for (const [entity, live] of Object.entries(world.entities)) {
      for (const property of live.entity.exposes.properties) {
        const value = live.state.nodes[property]?.output;
        assert.ok(value === undefined || Number.isFinite(value), `${entity}.${property} is ${value}`);
      }
    }
    if (entry.scene.templates !== undefined) assert.ok(events > 0, "it spawned nothing");
  });
}
