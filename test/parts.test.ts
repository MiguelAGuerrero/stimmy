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
const { emptyPath, emptySlots, ruleOf, withRule, wrappedIn } = await import("../web/ui/compose.ts");
const { createScene, isHole, expandRepeats } = await import("../src/scene/index.ts");

const row: Arrangement = { count: 3, steps: [{ use: "row" }], each: { petal: { use: "petal", where: "i == 0", fit: "fit" }, "slot 2": { slot: "slot 2", where: "i == 1", fit: "fit" }, gap: { count: 2, steps: [{ use: "ring" }], each: {}, where: "i == 2", fit: "fit" } } };
const definition: EntityDefinition = { nodes: {}, links: [], exposes: {}, components: {}, arrangements: { row } } as unknown as EntityDefinition;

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

test("a finished design goes into a layout, a component or a path where it is, and what moves it still does", () => {
  const swell = { behaviour: "swell", on: "flower › petal (each)", in: { hold: "note" }, moves: [{ to: "flower › petal (each).scale", scale: 0.5 }] };
  const flower = { ...definition, arrangements: { flower: { count: 6, steps: [{ use: "ring" }], each: { petal: { use: "petal" } }, path: { x: 40, along: 0.1 }, reach: { note: { order: { use: "in turn" } } } } }, racks: { swell } } as unknown as EntityDefinition;
  const { definition: made, group, at, next } = wrappedIn(flower, "flower", [], "row", LIBRARY);
  const row = made.arrangements!.row as Arrangement;
  assert.deepEqual([group, at, next, row.count, row.path], ["row", [], "slot 2", 3, { x: 40 }]);
  assert.deepEqual(Object.keys(made.arrangements!), ["row"]);
  const held = row.each.flower as Arrangement;
  assert.deepEqual([held.where, held.fit, held.path], ["i == 0", "fit", { along: 0.1 }]);
  assert.equal((made.racks!.swell as unknown as typeof swell).moves[0]!.to, "row › flower › petal (each).scale");
  assert.ok(held.reach !== undefined, "who answers, and when, goes with it");
  // Again, one level down: what it was in holds what it is now in.
  const deeper = wrappedIn(made, "row", ["flower"], "column", LIBRARY);
  assert.deepEqual([deeper.group, deeper.at, deeper.next], ["row", ["column"], "slot 2"]);
  const column = (deeper.definition.arrangements!.row as Arrangement).each.column as Arrangement;
  assert.deepEqual([column.where, column.fit, (column.each.flower as Arrangement).fit], ["i == 0", "fit", "fit"]);
  assert.equal((deeper.definition.racks!.swell as unknown as typeof swell).on, "row › column › flower › petal (each)");
  // Round a ring, all of it on every copy.
  const ring = wrappedIn(flower, "flower", [], "ring", LIBRARY).definition;
  assert.equal(Object.keys(expandRepeats(ring, LIBRARY).components!).filter((name) => / petal$/.test(name)).length, 36);
  // In a component's slot.
  const added = addPart("Pair", { count: 1, each: { row: { count: 2, steps: [{ use: "row" }], each: { a: { slot: "left", where: "i == 0" }, b: { slot: "right", where: "i == 1" } } } } });
  assert.ok("key" in added);
  const pair = wrappedIn(flower, "flower", [], added.key, LIBRARY);
  assert.deepEqual([pair.group, pair.next], ["pair", "[right]"]);
  assert.equal((pair.definition.racks!.swell as unknown as typeof swell).on, "pair › [left] › petal (each)");
  assert.ok(Object.keys(expandRepeats(pair.definition, LIBRARY).components!).filter((name) => / petal$/.test(name)).length === 6);
  assert.equal(deletePart(added.key, []), undefined);
});

test("a colour set on a shape stays, whatever a layout spreads across its copies", () => {
  const row: Arrangement = { count: 3, steps: [{ use: "row" }, { use: "hues" }], each: { stem: { kind: "form", properties: { "fill.h": 140 }, where: "i == 1" }, other: { use: "petal", where: "i != 1" } } };
  const parted = addPart("Stem", { count: 1, each: { stem: { kind: "form", properties: { "fill.h": 140 } } } });
  assert.ok("key" in parted);
  const hues = (made: Arrangement) => Object.entries(expandRepeats({ ...definition, arrangements: { row: made } }, LIBRARY).components!).filter(([, use]) => use.kind === "form").map(([, use]) => (use.properties!["fill.h"] as { rest: number }).rest);
  assert.deepEqual(hues(row), [200, 140, 320]);
  assert.deepEqual(hues({ ...row, each: { all: { use: parted.key } } }), [140, 140, 140]);
});
