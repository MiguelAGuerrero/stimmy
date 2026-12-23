// A scene's own sounds (web/scenes/sounds.ts): the library's, by id, kept with the scene.

import { test } from "node:test";
import assert from "node:assert/strict";
import { movedAmong } from "../web/sources/folders.ts";
import { blankScene, deleteMine, mineScenes, newMine, restoreMine, saveMine } from "../web/scenes/mine.ts";
import { forgetScene, saveSceneSounds, saveSceneTempo, sceneSounds, sceneTempo, scenesWith } from "../web/scenes/sounds.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});

test("a built-in scene has no sounds until it is given some; each scene's are its own", () => {
  kept.clear();
  assert.equal(sceneSounds("circle"), undefined);
  assert.equal(saveSceneSounds("circle", [{ sound: "a" }, { sound: "b" }]), undefined);
  saveSceneSounds("ripples", [{ sound: "b" }]);
  assert.deepEqual(sceneSounds("circle"), [{ sound: "a" }, { sound: "b" }]);
  assert.deepEqual(sceneSounds("ripples"), [{ sound: "b" }]);
  assert.equal(sceneSounds("toString"), undefined);
  assert.deepEqual(scenesWith("b"), ["circle", "ripples"]);
  saveSceneSounds("circle", []);
  assert.deepEqual(sceneSounds("circle"), [], "emptied is not the same as never given any");
});

test("a new scene starts with none of its own; they survive an edit, a delete and its Undo, and are not left to the next scene of its number", () => {
  kept.clear();
  const name = newMine();
  assert.deepEqual(sceneSounds(name), []);
  saveSceneSounds(name, [{ sound: "a" }]);
  saveMine(name, blankScene());
  assert.deepEqual(sceneSounds(name), [{ sound: "a" }]);
  assert.deepEqual(scenesWith("a"), [name]);
  const was = deleteMine(name)!;
  assert.equal(newMine(), name);
  assert.deepEqual(sceneSounds(name), []);
  assert.deepEqual(sceneSounds(restoreMine(name, was)), [{ sound: "a" }]);
});

test("a scene kept before scenes had sounds has none, and what cannot be read is none", () => {
  kept.clear();
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "Old", scene: blankScene(), changed: 0 } }));
  assert.equal(sceneSounds("mine-1"), undefined);
  assert.equal(mineScenes()["mine-1"]!.label, "Old");
  kept.set("stimmy.sceneSounds", JSON.stringify({ circle: "x", ripples: [{ sound: "a" }, { sound: "a" }, 3] }));
  assert.equal(sceneSounds("circle"), undefined);
  assert.deepEqual(sceneSounds("ripples"), [{ sound: "a" }]);
  kept.set("stimmy.sceneSounds", "not json");
  assert.equal(sceneSounds("ripples"), undefined);
});

test("a sound moves past those on this device; a deleted one keeps its place in the scene, last", () => {
  const pad = [{ sound: "a" }, { sound: "gone" }, { sound: "b" }];
  const here = new Set(["a", "b"]);
  assert.deepEqual(movedAmong(pad, here, "b", -1).map((entry) => entry.sound), ["b", "a", "gone"]);
  assert.deepEqual(movedAmong(pad, here, "a", -1).map((entry) => entry.sound), ["a", "b", "gone"]);
  assert.deepEqual(movedAmong(pad, here, "gone", 1), pad);
});

test("a scene keeps its tempo, its own or by name; a deleted component's is not left to the next", () => {
  kept.clear();
  const name = newMine();
  assert.equal(sceneTempo(name), undefined);
  saveSceneTempo(name, 100.2);
  saveSceneTempo("circle", 999);
  saveSceneTempo("part-1", 80);
  saveSceneSounds("part-1", [{ sound: "a" }]);
  assert.deepEqual([name, "circle", "part-1"].map(sceneTempo), [100, 200, 80]);
  forgetScene("part-1");
  assert.deepEqual([sceneTempo("part-1"), sceneSounds("part-1"), sceneTempo("circle")], [undefined, undefined, 200]);
});
