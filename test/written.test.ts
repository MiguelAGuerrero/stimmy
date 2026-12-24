// A built-in scene edited is kept as one's own (web/scenes/written.ts, mine.ts `copyBuiltIn`).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandScene, moveEntity, replaceEntity, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { TESSELLATION } from "./field.ts";
import { BUILT_IN, rooted } from "../web/scenes/index.ts";
import { copyBuiltIn, mineScenes } from "../web/scenes/mine.ts";
import { placedAt, sceneWritten, standsFor } from "../web/scenes/written.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});

const open = (scene: SceneDefinition) => ({ scene, placed: expandScene(scene, LIBRARY).entities, world: createScene(scene, LIBRARY) });
/** Everything it shows after a second of a tap and a hold. */
const played = (scene: SceneDefinition) => {
  const world = createScene(scene, LIBRARY);
  for (let k = 0; k < 120; k++) stepScene(world, [{ input: "hit", value: k === 10 ? 1 : 0 }, { input: "note", value: k > 30 ? 1 : 0 }], 1 / 120);
  return Object.fromEntries(Object.entries(world.entities).map(([name, live]) => [name, [live.position, live.entity.exposes.properties.map((p) => live.state.nodes[p]?.output)]]));
};

for (const [name, { label, scene }] of Object.entries(BUILT_IN)) {
  test(`${name}, kept as one's own and opened again, is the scene it was`, () => {
    kept.clear();
    const { scene: written, placed, world } = open(rooted(scene));
    const now = sceneWritten(written, placed, world);
    assert.deepEqual(Object.keys(now.entities), Object.keys(written.entities), "every placement is there, repeated ones too");
    const copy = copyBuiltIn(name, label, now);
    assert.equal(copy.entry.label, `${label} 2`);
    const read = mineScenes()[copy.name]!;
    assert.equal(read.of, name);
    assert.deepEqual(played(read.scene), played(written));
  });
}

test("a repeated placement keeps an edit made to its copies, and goes back", () => {
  const { scene, placed, world } = open(rooted(TESSELLATION));
  const [name] = Object.entries(scene.entities).find(([, placement]) => placement.repeat !== undefined)!;
  const at = standsFor(world, scene, name)!;
  assert.equal(at, `${name} 1`);
  const before = sceneWritten(scene, placed, world);
  const [first] = Object.keys(world.entities[at]!.definition.properties);
  const { definition, position } = world.entities[at]!;
  replaceEntity(world, at, { definition: { ...definition, properties: { ...definition.properties, [first!]: { ...definition.properties[first!]!, rest: 0.5 } } } });
  moveEntity(world, at, { x: position.x + 12, y: position.y - 5 });
  const now = sceneWritten(scene, placed, world).entities[name]!;
  assert.deepEqual(now.repeat, scene.entities[name]!.repeat);
  assert.equal(now.definition.properties[first!]!.rest, 0.5);
  assert.deepEqual(now.position, { x: scene.entities[name]!.position.x + 12, y: scene.entities[name]!.position.y - 5 });
  const back = before.entities[name]!;
  moveEntity(world, at, placedAt(scene, placed, name, at, back.position));
  assert.deepEqual(world.entities[at]!.position, position);
});

test("copies of one scene are numbered in turn, with its own sounds and tempo", () => {
  kept.clear();
  const scene = rooted(BUILT_IN.circle!.scene);
  copyBuiltIn("circle", "Circle", scene);
  const two = copyBuiltIn("circle", "Circle", scene, { sounds: [], tempo: 90 });
  assert.deepEqual(Object.values(mineScenes()).map((entry) => entry.label), ["Circle 2", "Circle 3"]);
  assert.deepEqual(mineScenes()[two.name]!.sounds, []);
  assert.equal(mineScenes()[two.name]!.tempo, 90);
});
