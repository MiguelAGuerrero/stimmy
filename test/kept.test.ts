// What the person made outlives a thing that cannot be read, and another tab (web/kept.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const kept = new Map<string, string>();
const heard: Record<string, ((event: object) => void)[]> = {};
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
  window: { addEventListener: (type: string, listener: (event: object) => void) => void (heard[type] ??= []).push(listener) },
});
const { readKept, unreadIn, writeKept } = await import("../web/kept.ts");
const { blankScene, deleteMine, mineScenes, newMine, renameMine, restoreMine, saveMine, unreadScenes } = await import("../web/scenes/mine.ts");
const { keepMachine, keptMachines } = await import("../web/kept-machines.ts");
const { keepFormulas, libraryFormulas } = await import("../web/kept-formulas.ts");

const written = (key: string) => JSON.parse(kept.get(key)!) as Record<string, unknown>;
const scene = (label: string) => ({ label, scene: blankScene(), changed: 1, listed: true });
/** A scene nothing can be made of: reading it throws. */
const BROKEN = { label: "Broken", scene: { entities: { a: null } }, changed: 1, listed: true };

test("a scene that cannot be read hides no other, and is left as it is by all that is done to them", () => {
  kept.clear();
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": scene("Garden"), "mine-2": BROKEN, "mine-3": scene("Choir") }));
  const labels = () => Object.values(mineScenes()).map(({ label }) => label);
  assert.deepEqual(labels(), ["Garden", "Choir"]);
  assert.equal(unreadScenes(), 1);
  assert.equal(renameMine("mine-1", "Meadow"), "Meadow");
  assert.equal(saveMine("mine-3", blankScene()), undefined);
  const was = deleteMine("mine-1")!;
  assert.equal(newMine(), "mine-1", "a freed number, not the unread one's");
  assert.equal(restoreMine("mine-2", was), "mine-4");
  assert.deepEqual(written("stimmy.mine")["mine-2"], BROKEN);
  assert.deepEqual(labels().sort(), ["Choir", "Meadow", "Scene 1"]);
});

test("components that cannot be read cost no scene", () => {
  kept.clear();
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": scene("Garden") }));
  for (const text of ["{not json", "[]", '{"part-1":null}']) {
    kept.set("stimmy.components", text);
    assert.deepEqual(Object.keys(mineScenes()), ["mine-1"], text);
  }
});

test("a record that is none is put aside before another is begun", () => {
  kept.clear();
  kept.set("stimmy.mine", '{"mine-1": {"label": "Gar');
  assert.deepEqual(mineScenes(), {});
  assert.equal(unreadScenes(), 1);
  newMine();
  assert.equal(kept.get("stimmy.mine.unread"), '{"mine-1": {"label": "Gar');
  assert.deepEqual(Object.keys(mineScenes()), ["mine-1"]);
  assert.equal(unreadScenes(), 1, "and it is still said");
});

test("where there is no room to put it aside, nothing is written", () => {
  kept.clear();
  kept.set("k", "{not json");
  const { setItem } = localStorage;
  localStorage.setItem = () => { throw new Error("full"); };
  assert.throws(() => writeKept("k", {}, { a: 1 }), /full/);
  localStorage.setItem = setItem;
  assert.equal(kept.get("k"), "{not json");
});

test("only what changed is written: what another tab kept, changed or deleted stays so", () => {
  kept.clear();
  kept.set("k", JSON.stringify({ a: 1, b: 2, c: 3 }));
  const here = readKept("k", (value) => value as number);
  kept.set("k", JSON.stringify({ a: 10, c: 3, d: 4 }));
  writeKept("k", here, { a: 1, b: 2, e: 5 });
  assert.deepEqual(written("k"), { a: 10, d: 4, e: 5 });
  assert.equal(unreadIn("k", { a: 0, d: 0, e: 0 }), 0);
});

test("two tabs' formulas and state machines are all kept, and each hears of the other's", () => {
  kept.clear();
  const machine = { label: "Wakes", on: "disc", chart: { states: {}, arrows: [] } } as unknown as Parameters<typeof keepMachine>[0];
  keepFormulas({ ...libraryFormulas(), mine: { params: [], body: "1" } });
  kept.set("stimmy.formulas", JSON.stringify({ ...written("stimmy.formulas"), theirs: { params: [], body: "2" } }));
  kept.set("stimmy.machines", JSON.stringify({ m1: machine }));
  // Kept before this tab has heard: beside theirs, under another key.
  assert.equal(keepMachine({ ...machine, label: "Sleeps" }), undefined);
  assert.deepEqual(Object.keys(written("stimmy.machines")), ["m1", "m2"]);
  keepFormulas({ ...libraryFormulas(), more: { params: [], body: "3" } });
  assert.deepEqual(Object.keys(written("stimmy.formulas")), ["mine", "theirs", "more"]);
  for (const key of ["stimmy.machines", "stimmy.formulas"]) heard.storage!.forEach((listener) => listener({ key }));
  assert.deepEqual(Object.keys(keptMachines()), ["m1", "m2"]);
  assert.deepEqual(Object.keys(libraryFormulas()), ["mine", "theirs", "more"]);
});
