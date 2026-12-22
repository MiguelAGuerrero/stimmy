// Scenes of one's own, kept on the device (web/scenes/mine.ts, docs/stack-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIBRARY } from "../src/library/index.ts";
import { createScene } from "../src/scene/index.ts";
import { blankScene, CANVAS, broughtForward, deleteMine, isMine, mineScenes, newMine, renameMine, restoreMine, saveMine } from "../web/scenes/mine.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});

test("a blank scene runs, with nothing to see and what a tap, a hold and a build-up give", () => {
  const scene = createScene(blankScene(), LIBRARY);
  assert.deepEqual(Object.keys(scene.entities), ["canvas", "scene"]);
  assert.equal(scene.root, "scene", "and the scene as a whole, for effects");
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
  const was = deleteMine(one)!;
  assert.equal(restoreMine(one, was), one, "put back under its own name");
  assert.deepEqual(mineScenes()[one], was);
  assert.equal(restoreMine(one, was), "mine-3", "or the next free one, if that has been taken");
  deleteMine("mine-3");
  deleteMine(one);
  assert.deepEqual(Object.keys(mineScenes()), [two]);
  assert.equal(newMine(), "mine-1", "a freed number is used again");
  kept.set("stimmy.mine", "not json");
  assert.deepEqual(mineScenes(), {}, "what cannot be read is none");
});

test("a scene kept with a spiral's old angle opens still, as the seeds it was; a spiral of today's is left as it is", () => {
  const scene = blankScene();
  const withSteps = (steps: readonly object[]) => ({ ...scene, entities: { ...scene.entities, canvas: { ...scene.entities.canvas!, definition: { ...scene.entities.canvas!.definition, arrangements: { s: { count: 12, steps, each: { dot: { use: "circle" } } } } } } } }) as typeof scene;
  const old = withSteps([{ use: "spiral", knobs: { spread: 10, angle: 140 } }]);
  assert.throws(() => createScene(old, LIBRARY), /no knob "angle"/);
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "Old", scene: old, changed: 1 } }));
  const read = mineScenes()["mine-1"]!.scene;
  assert.deepEqual(read, withSteps([{ use: "seeds", knobs: { spread: 10, angle: 140 } }]));
  createScene(read, LIBRARY);
  const now = withSteps([{ use: "spiral", knobs: { turn: 30 } }]);
  assert.deepEqual(broughtForward(now), now);
});

// Every version: the names a kept scene may use, as of step 172. Adding to the library needs no change here.
// If this fails, a name was taken out: bring kept scenes forward (`broughtForward`), then take it off the list.
test("no entry, knob or property a kept scene may use has gone from the library", () => {
  const names = (): string[] => [
    ...Object.entries(LIBRARY.entries!).flatMap(([name, entry]) => [`entry ${name}`, ...Object.keys(entry.knobs ?? {}).map((knob) => `entry ${name}.${knob}`)]),
    ...Object.entries(LIBRARY.expressions!).flatMap(([name, use]) => [`expression ${name}`, ...Object.keys(use.knobs ?? {}).map((knob) => `expression ${name}.${knob}`)]),
    ...Object.entries(LIBRARY.effects!).flatMap(([name, kind]) => [`effect ${name}`, ...Object.keys(kind.properties).map((property) => `effect ${name}.${property}`)]),
    ...Object.entries(LIBRARY.components!).flatMap(([name, kind]) => [`kind ${name}`, ...Object.keys(kind.properties).map((property) => `kind ${name}.${property}`)]),
  ];
  const listed = JSON.parse(readFileSync(new URL("./kept-names.json", import.meta.url), "utf8")) as string[];
  const now = new Set(names());
  assert.deepEqual(listed.filter((name) => !now.has(name)), []);
});

test("a scene kept before there were roots is given one as it is read, and keeps its own once it has effects", () => {
  kept.clear();
  const at = { x: 0, y: 0 };
  const old = { entities: { canvas: { definition: CANVAS, racks: [], position: at }, scene: { definition: CANVAS, racks: [], position: at } } };
  assert.equal(saveMine("mine-1", old), undefined);
  const read = mineScenes()["mine-1"]!.scene;
  assert.equal(read.root, "scene~", "a name nothing has");
  assert.deepEqual(read.entities.canvas, old.entities.canvas);
  createScene(read, LIBRARY);
  saveMine("mine-1", read);
  assert.deepEqual(mineScenes()["mine-1"]!.scene, read, "once");
});
