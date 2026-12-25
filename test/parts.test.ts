// Components of one's own, kept on the device (web/parts.ts, docs/slots-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { slotsOfEntry, type Arrangement, type EntityDefinition } from "../src/scene/index.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});
const { LIBRARY } = await import("../web/library.ts");
const { addPart, brokenBy, deletePart, ownParts, partFrom, partScene, partsFor, partUsers, renamePart, savePart } = await import("../web/parts.ts");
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
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), ["singer"], "the ones built in");
  const outer = addPart("Outer", { count: 1, each: { it: { use: key! } } });
  assert.ok("key" in outer);
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), ["singer"], "nor one that holds it");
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

test("a path is played before it is filled; kept as a template, a use may do otherwise and go back", async () => {
  const { DOES, hasSlots, movesOf, playing, toggled } = await import("../web/ui/reach.ts");
  const { definitionOf, playedIn, withMotion } = await import("../web/parts.ts");
  const { pruned, unmade } = await import("../web/ui/compose.ts");
  const tap = { input: "hit", label: "tap", shape: "moment" } as const;
  const blank = { nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {}, parameters: {} }, components: {} } as unknown as EntityDefinition;
  const empty = expandRepeats({ ...blank, arrangements: { row: emptyPath("row", LIBRARY) } } as EntityDefinition, LIBRARY);
  assert.ok(hasSlots(empty, "row"));
  const on = toggled(empty, [], "row", tap, "swell", LIBRARY);
  const [rack] = on.racks;
  assert.deepEqual((on.definition.racks![rack!] as unknown as { moves: { to: string }[] }).moves.map(({ to }) => to), ["row (held).scale"]);
  assert.equal(pruned(on.definition, on.racks, LIBRARY).racks.length, 1, "an edit after keeps it");
  assert.deepEqual(playing(on.definition, on.racks, "row", "hit", LIBRARY).map(({ does }) => does), ["swell"]);
  // Kept, and used with a star in it.
  const made = partFrom(unmade(on.definition), on.racks, ["row"], LIBRARY);
  assert.deepEqual(made.own, [rack]);
  const added = addPart("Trio plays", made.makes, made.racks);
  assert.ok("key" in added);
  const [slot] = slotsOfEntry(added.key, LIBRARY);
  const use = { use: added.key, fill: { [slot!]: { use: "star" } } };
  // The Graph shows only what is written in the entity itself.
  const { entityGraph } = await import("../web/ui/entity-graph.ts");
  for (const [arrangements, racks] of [[{ g: use }, {}], [{ row: emptyPath("row", LIBRARY) }, unmade(on.definition).racks]] as const) {
    const world = createScene({ entities: { e: { definition: { ...blank, arrangements, racks } as unknown as EntityDefinition, racks: Object.keys(racks!), position: { x: 0, y: 0 } } } } as never, LIBRARY);
    assert.ok(entityGraph(world.entities.e!, LIBRARY).cells.every(({ path }) => path[0] !== "racks"));
  }
  const moved = (it: object) => Object.values(expandRepeats({ ...blank, arrangements: { g: it } } as EntityDefinition, LIBRARY).within ?? {}).flatMap((one) => (one as unknown as { moves: { to: string }[] }).moves.map(({ to }) => to));
  assert.deepEqual(moved(use), [`g › [${slot}] (each).scale`]);
  const plays = playedIn(use, LIBRARY)!;
  assert.deepEqual([plays.group, playing(plays.definition, plays.racks, "row", "hit", LIBRARY).map(({ does }) => does)], ["row", ["swell"]]);
  // Here it jumps instead.
  const off = toggled(plays.definition, plays.racks, "row", tap, "swell", LIBRARY);
  const jumps = withMotion(use, toggled(off.definition, off.racks, "row", tap, "jump", LIBRARY), LIBRARY);
  assert.deepEqual(moved(jumps), [`g › [${slot}] (each).y`]);
  assert.deepEqual(playing(playedIn(jumps, LIBRARY)!.definition, playedIn(jumps, LIBRARY)!.racks, "row", "hit", LIBRARY).map(({ does }) => does), ["jump"]);
  assert.deepEqual(moved(use), [`g › [${slot}] (each).scale`], "the component's own is as it was");
  assert.deepEqual(moved(withMotion(use, off, LIBRARY)), [], "or nothing");
  assert.equal(DOES.every((does) => movesOf(empty, "row", does, LIBRARY).length > 0), true);
  assert.ok(Object.hasOwn(definitionOf(ownParts()[added.key]!, blank).definition.racks!, rack!));
  assert.equal(deletePart(added.key, []), undefined);
});

test("a component with a motion, the only thing there, is removed whole", async () => {
  const { withArrangement, withoutComponent } = await import("../web/ui/compose.ts");
  const blank = { nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {}, parameters: {} }, components: {} } as unknown as EntityDefinition;
  const ring = { count: 4, steps: [{ use: "ring" }], each: { star: { use: "star" } } };
  const breathes = { behaviour: "breathes", on: "ring (path)", moves: [{ to: "ring (path).scale", scale: 0.2 }] };
  const wrapped = wrappedIn({ ...blank, arrangements: { ring }, racks: { breathes } } as unknown as EntityDefinition, "ring", [], "row", LIBRARY);
  const made = partFrom(wrapped.definition, ["breathes"], ["row"], LIBRARY);
  const added = addPart("Rings", made.makes, made.racks);
  assert.ok("key" in added);
  const used = expandRepeats({ ...blank, arrangements: { row: { use: added.key } } } as unknown as EntityDefinition, LIBRARY);
  assert.deepEqual(Object.keys(used.within ?? {}), ["row › breathes"]);
  const gone = withoutComponent(used, [], "row", LIBRARY);
  assert.doesNotThrow(() => createScene({ entities: { e: { definition: gone.definition, racks: [...gone.racks], position: { x: 0, y: 0 } } } } as never, LIBRARY));
  assert.equal(withArrangement(used, "row", undefined).within, undefined);
  assert.equal(deletePart(added.key, []), undefined);
});

test("a component with a state on something nested in it is added and runs", () => {
  const blank = { nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {}, parameters: {} }, components: {} } as unknown as EntityDefinition;
  const column = { count: 2, steps: [{ use: "column" }], each: { constellation: { use: "constellation", fit: "fit" } } };
  for (const excited of [
    { behaviour: "state", on: "column › constellation (path)", in: { tap: "hit" }, moves: [] },
    { behaviour: "pulse", on: "column › constellation (path)", in: { beat: "hit" }, moves: [] },
  ]) {
    const made = partFrom({ ...blank, arrangements: { column }, racks: { excited } } as unknown as EntityDefinition, ["excited"], ["column"], LIBRARY);
    assert.deepEqual(Object.keys(made.racks), ["excited"]);
    const added = addPart("Column", made.makes, made.racks);
    assert.ok("key" in added);
    const scene = createScene({ entities: { e: { definition: { ...blank, arrangements: { Column: { use: added.key } } } as unknown as EntityDefinition, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
    assert.equal((scene.entities.e!.definition.within!["Column › excited"] as unknown as { on: string }).on, "Column (path)");
    assert.equal(deletePart(added.key, []), undefined);
  }
});

test("a component is not edited into one that stops what uses it from opening", () => {
  const added = addPart("Bud", { count: 1, each: { dot: { use: "star" } } });
  assert.ok("key" in added);
  const { key } = added;
  // Used in a ring inside a ring, where nothing with states goes.
  const nested: Arrangement = { count: 1, each: { g: { count: 3, steps: [{ use: "ring" }], each: { it: { count: 2, steps: [{ use: "ring" }], each: { x: { use: key } } } } } } };
  const scene = partScene({ label: "Mine", makes: nested, racks: {} });
  const mine = () => [{ label: "Mine", scene }];
  const as = (each: Arrangement["each"]) => ({ ...definition, arrangements: each }) as unknown as EntityDefinition;
  assert.equal(brokenBy(key, as({ dot: { use: "circle" } }), [], mine, LIBRARY), undefined);
  assert.equal(brokenBy(key, as({}), [], mine, LIBRARY), undefined, "emptied, it opens still");
  assert.match(brokenBy(key, as({ s: { use: "singer" } }), [], mine, LIBRARY) ?? "", /^Mine uses this and would not open: /);
  assert.equal(brokenBy(key, as({ s: { use: "singer" } }), [], () => [], LIBRARY), undefined, "used nowhere, it may");
  // Nor one another component holds.
  const outer = addPart("Outer", nested);
  assert.ok("key" in outer);
  assert.match(brokenBy(key, as({ s: { use: "singer" } }), [], () => [], LIBRARY) ?? "", /^Outer uses this/);
  assert.equal(deletePart(outer.key, []), undefined);
  // One already broken is not held against an edit.
  assert.equal(savePart(key, partScene({ label: "", makes: { count: 1, each: { s: { use: "singer" } } }, racks: {} }), LIBRARY), undefined);
  assert.equal(brokenBy(key, as({ s: { use: "singer" }, dot: { use: "star" } }), [], mine, LIBRARY), undefined);
  assert.equal(deletePart(key, []), undefined);
});
