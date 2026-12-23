// Components of one's own, kept on the device (web/parts.ts, docs/slots-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { slotsOfEntry, type Arrangement, type EntityDefinition } from "../src/scene/index.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});
const { LIBRARY } = await import("../web/library.ts");
const { addPart, deletePart, ownParts, partFrom, partScene, partsFor, partUsers, renamePart, savePart } = await import("../web/parts.ts");
const { emptyPath, emptySlots, ruleOf, withRule } = await import("../web/ui/compose.ts");
const { createScene, isHole } = await import("../src/scene/index.ts");

const row: Arrangement = { count: 3, steps: [{ use: "row" }], each: { petal: { use: "petal", where: "i == 0", fit: "fit" }, "slot 2": { slot: "slot 2", where: "i == 1", fit: "fit" }, gap: { count: 2, steps: [{ use: "ring" }], each: {}, where: "i == 2", fit: "fit" } } };
const definition: EntityDefinition = { nodes: {}, exposes: {}, components: {}, arrangements: { row } } as unknown as EntityDefinition;

test("a group saved is a component: its empty paths and slots are the component's slots", () => {
  const made = partFrom(definition, [], ["row"], LIBRARY);
  const added = addPart("Trio", made.makes, made.racks);
  assert.ok("key" in added);
  assert.equal(ownParts()[added.key]!.label, "Trio");
  assert.deepEqual(slotsOfEntry(added.key, LIBRARY).length, 2);
  // Used, with one slot filled.
  const scene = createScene(partScene({ label: "Used", makes: { count: 1, each: { g: { use: added.key, fill: { "slot 2": { use: "circle" } } } } }, racks: {} }), LIBRARY);
  const names = Object.keys(scene.entities.canvas!.definition.components ?? {});
  assert.ok(names.some((name) => name.includes("petal")) && names.some((name) => name.includes("slot 2")), names.join());
});

test("a component is edited as a scene; it cannot hold itself, and one in use is not deleted", () => {
  const [key] = Object.keys(ownParts());
  const scene = partScene(ownParts()[key!]!);
  assert.equal(savePart(key!, scene, LIBRARY), undefined);
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), []);
  const outer = addPart("Outer", { count: 1, each: { it: { use: key! } } });
  assert.ok("key" in outer);
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), [], "nor one that holds it");
  assert.deepEqual(partUsers(key!, []), ["Outer"]);
  assert.match(deletePart(key!, []) ?? "", /used in Outer/);
  assert.equal(renamePart(outer.key, "Pair"), undefined);
  assert.equal(ownParts()[outer.key]!.label, "Pair");
  assert.equal(deletePart(outer.key, []), undefined);
  assert.equal(deletePart(key!, []), undefined);
  assert.deepEqual(Object.keys(ownParts()), []);
});

test("a row comes with a slot each, in order; a rule shares its copies out, and what it held stays", () => {
  const made = emptyPath("row", LIBRARY);
  assert.equal(ruleOf(made), "one each");
  assert.deepEqual(emptySlots(made, [], LIBRARY), ["slot 1", "slot 2", "slot 3"]);
  const filled: Arrangement = { ...made, each: { ...made.each, "slot 1": { use: "star", where: "i == 0", fit: "fit" } } };
  const every = withRule(filled, "every other");
  assert.equal(ruleOf(every), "every other");
  assert.deepEqual(Object.values(every.each).filter(isHole).length, 1);
  const all = withRule(every, "all");
  assert.equal(ruleOf(all), "all");
  assert.equal(Object.keys(all.each).length, 1);
});
