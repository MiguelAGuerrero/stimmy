// Scenes of one's own, kept on the device (web/scenes/mine.ts, docs/stack-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene } from "../src/scene/index.ts";
import { blankScene, deleteMine, isMine, mineScenes, newMine, renameMine, saveMine } from "../web/scenes/mine.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});

test("a blank scene runs, with nothing to see and what a tap, a hold and a build-up give", () => {
  const scene = createScene(blankScene(), LIBRARY);
  assert.deepEqual(Object.keys(scene.entities), ["canvas"]);
  assert.equal(Object.keys(scene.entities.canvas!.definition.components ?? {}).length, 0);
});

test("new scenes are kept, numbered and labelled in turn; saved, renamed and deleted", () => {
  kept.clear();
  const one = newMine();
  const two = newMine();
  assert.deepEqual([one, two], ["mine-1", "mine-2"]);
  assert.ok(isMine(one) && !isMine("circle") && !isMine("mine-x"));
  assert.deepEqual(Object.values(mineScenes()).map((e) => e.label), ["Scene 1", "Scene 2"]);
  const scene = blankScene();
  const changed = { ...scene, entities: { canvas: { ...scene.entities.canvas!, definition: { ...scene.entities.canvas!.definition, arrangements: { f: { use: "flower" } } } } } };
  assert.equal(saveMine(one, changed), undefined);
  assert.deepEqual(mineScenes()[one]!.scene.entities.canvas!.definition.arrangements, { f: { use: "flower" } });
  renameMine(one, "Petals");
  assert.equal(mineScenes()[one]!.label, "Petals");
  deleteMine(one);
  assert.deepEqual(Object.keys(mineScenes()), [two]);
  assert.equal(newMine(), "mine-1", "a freed number is used again");
  kept.set("stimmy.mine", "not json");
  assert.deepEqual(mineScenes(), {}, "what cannot be read is none");
});
