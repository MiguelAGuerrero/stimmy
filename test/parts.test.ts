// Components of one's own, kept on the device (web/parts.ts, docs/slots-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { slotsOfEntry, type Arrangement, type Chart, type EntityDefinition, type RackDefinition } from "../src/scene/index.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});
const { LIBRARY } = await import("../web/library.ts");
const { addPart, brokenBy, deletePart, editedNames, ownParts, fromMains, partFrom, partEntry, partName, partScene, partsFor, partUsers, renamePart, savePart } = await import("../web/parts.ts");
const { SINGER } = await import("../web/scenes/singer.ts");
const { bringMine, deleteMine, mineScenes } = await import("../web/scenes/mine.ts");
const { emptyPath, emptySlots, ruleOf, withRule, wrappedIn } = await import("../web/ui/compose.ts");
const { componentsIn } = await import("../web/voice-touch.ts");
const { playedVoicesOf, withVoice } = await import("../web/ui/voices.ts");
const { duplicated } = await import("../web/ui/duplicate.ts");
const { createScene, detachedAt, isHole, expandRepeats, registryOf, stepScene } = await import("../src/scene/index.ts");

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
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), [], "not itself");
  const outer = addPart("Outer", { count: 1, each: { it: { use: key! } } });
  assert.ok("key" in outer);
  assert.deepEqual(partsFor(key, LIBRARY).map(([name]) => name), [], "nor one that holds it");
  assert.deepEqual(partUsers(key!), ["Outer"]);
  assert.match(deletePart(key!) ?? "", /used in Outer/);
  assert.equal(renamePart(outer.key, "Pair"), undefined);
  assert.equal(ownParts()[outer.key]!.label, "Pair");
  assert.equal(deletePart(outer.key), undefined);
  assert.equal(deletePart(key!), undefined);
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
  assert.equal(deletePart(added.key), undefined);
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
  assert.equal(deletePart(added.key), undefined);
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
  assert.equal(deletePart(added.key), undefined);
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
    assert.equal(deletePart(added.key), undefined);
  }
});

test("a component is not edited into one that stops what uses it from opening", () => {
  const added = addPart("Bud", { count: 1, each: { dot: { use: "star" } } });
  assert.ok("key" in added);
  const { key } = added;
  // Used in a ring inside a ring, six times.
  const nested: Arrangement = { count: 1, each: { g: { count: 3, steps: [{ use: "ring" }], each: { it: { count: 2, steps: [{ use: "ring" }], each: { x: { use: key } } } } } } };
  editedNames({ components: { singer: SINGER } });
  const as = (each: Arrangement["each"]) => ({ ...definition, arrangements: each }) as unknown as EntityDefinition;
  // In a scene, its own copy.
  const { name } = bringMine({ label: "Mine", changed: 1, listed: true, scene: { ...partScene({ label: "", makes: nested, racks: {} }), components: { [key]: partEntry(ownParts()[key]!) } } });
  const local = partName(name, key);
  assert.equal(brokenBy(local, as({ dot: { use: "circle" } }), [], LIBRARY), undefined);
  assert.equal(brokenBy(local, as({}), [], LIBRARY), undefined, "emptied, it opens still");
  const many = as({ s: { count: 400, each: { dot: { use: "circle" } } } });
  assert.equal(brokenBy(local, as({ s: { use: "singer" } }), [], LIBRARY), undefined, "one with states goes there too");
  assert.match(brokenBy(local, many, [], LIBRARY) ?? "", /^Mine uses this and would not open: /);
  assert.equal(brokenBy(key, many, [], LIBRARY), undefined, "the library's is another");
  assert.deepEqual([partUsers(local), partUsers(key)], [["Mine"], []]);
  assert.match(deletePart(local) ?? "", /used in Mine/);
  assert.equal(renamePart(local, "Berry"), undefined);
  assert.deepEqual([mineScenes()[name]!.scene.components![key]!.label, ownParts()[key]!.label], ["Berry", "Bud"]);
  deleteMine(name);
  // Nor one another component holds.
  const outer = addPart("Outer", nested);
  assert.ok("key" in outer);
  assert.match(brokenBy(key, many, [], LIBRARY) ?? "", /^Outer uses this/);
  assert.equal(deletePart(outer.key), undefined);
  // One already broken is not held against an edit.
  assert.equal(savePart(key, partScene({ label: "", makes: { count: 1, each: { s: { use: "singer" } } }, racks: {} }), LIBRARY), undefined);
  assert.equal(brokenBy(key, as({ s: { use: "singer" }, dot: { use: "star" } }), [], LIBRARY), undefined);
  assert.equal(deletePart(key), undefined);
});

/** A star with states of its own, a row whose circles have theirs, states of the whole, and a voice on the row and on all of it. */
function withStatesAndVoices(): { readonly scene: ReturnType<typeof partScene>; readonly key: string } {
  const added = addPart("Bell");
  assert.ok("key" in added);
  const scene = structuredClone(partScene(ownParts()[added.key]!)) as unknown as { entities: { canvas: { definition: EntityDefinition; racks: string[] } } };
  const { canvas } = scene.entities;
  const state = (name: string, more: object = {}) => ({ name, x: 0, y: 0, ...more });
  const comesOn = (read: string): Chart => ({ states: { dim: state("dim"), lit: state("lit") }, arrows: { goes: { from: "dim", to: "lit", over: 0.1, when: [{ read, test: ">", at: 0.05 }] } } });
  const follows = (on: string, value: string, to: string): RackDefinition => ({ behaviour: "follows", on, in: { value }, moves: [{ to, scale: 1 }] });
  let made = withVoice({ ...canvas.definition, arrangements: { dot: { use: "star" } as never, row: { count: 2, steps: [{ use: "row" }], each: { x: { use: "circle" } } } } }, [], "row", undefined, ["hit"], LIBRARY);
  made = withVoice(made.definition, made.racks, undefined, undefined, ["hit"], LIBRARY);
  canvas.definition = {
    ...made.definition,
    charts: {
      "": comesOn("hit"),
      dot: comesOn("level of voice row voice"),
      "row (path)": { states: { all: state("all"), dim: state("dim", { in: "all" }), lit: state("lit", { in: "all" }) }, arrows: { goes: { from: "dim", to: "lit", when: [{ read: "hit", test: ">", at: 0.05 }] } } },
    },
    racks: { ...made.definition.racks, whole: follows("dot", "* states.lit.share", "dot.scale"), own: follows("dot", "dot states.lit.share", "dot.angle"), each: follows("row (path)", "row (path) states.lit.share", "row › x (each).scale") },
  };
  canvas.racks = [...made.racks, "whole", "own", "each"];
  return { scene: scene as never, key: added.key };
}

test("a component keeps its voices and its states, and is edited again as it was", () => {
  const { scene, key } = withStatesAndVoices();
  createScene(structuredClone(scene), LIBRARY);
  assert.equal(savePart(key, scene, LIBRARY), undefined);
  const part = ownParts()[key]!;
  assert.deepEqual(Object.keys(part.charts!), ["@", "@ › dot (each)", "@ › row (path)"]);
  const [was, back] = [scene.entities.canvas!, partScene(part).entities.canvas!];
  for (const held of ["components", "charts", "racks", "arrangements"] as const) assert.deepEqual(back.definition[held], was.definition[held], held);
  assert.deepEqual([...back.racks].sort(), [...was.racks].sort());
  assert.equal(savePart(key, partScene(part), LIBRARY), undefined);
  assert.deepEqual(ownParts()[key], part);
  assert.equal(deletePart(key), undefined);
});

test("each use of a component has its voices and its states for itself", () => {
  const { scene, key } = withStatesAndVoices();
  assert.equal(savePart(key, scene, LIBRARY), undefined);
  const using = (g: object) => createScene(partScene({ label: "", makes: { count: 1, each: { g: g as never } }, racks: {} }), LIBRARY);
  const ring = using({ count: 3, steps: [{ use: "ring" }], each: { it: { use: key } } });
  const { definition } = ring.entities.canvas!;
  // On its own copy, or on its own copy's row.
  assert.deepEqual(playedVoicesOf(definition).map(({ name, play }) => [name, play.on]), [1, 2, 3].flatMap((i) => [[`g ${i} it 1 row voice`, `g ${i} it 1 row`], [`g ${i} it 1 voice`, `g ${i} it 1`]]));
  assert.deepEqual(componentsIn(definition, "g 2 it 1 row", Object.keys(definition.components!)).filter((name) => / x$/.test(name)), ["g 2 it 1 row 1 x", "g 2 it 1 row 2 x"]);
  // Only the second's voice sounds: only its star turns.
  const angles = () => [1, 2, 3].map((i) => ring.entities.canvas!.state.values[`g ${i} it 1 dot.angle`]!);
  stepScene(ring, [], 1 / 60);
  const before = angles();
  for (let k = 0; k < 120; k++) stepScene(ring, [{ input: "level of voice g 2 it 1 row voice", value: 1, to: ["canvas"] }], 1 / 60);
  assert.deepEqual(angles().map((it, i) => Math.round((it - before[i]!) * 100) / 100), [0, 1, 0]);
  // By itself, and two side by side in each copy.
  for (const g of [{ use: key }, { count: 1, each: { it: { use: key } } }, { count: 2, steps: [{ use: "ring" }], each: { a: { use: key }, b: { use: key } } }]) {
    const one = using(g);
    for (let k = 0; k < 10; k++) stepScene(one, [], 1 / 60);
  }
  assert.equal(deletePart(key), undefined);
});

test("two singers in each copy of a group sing for themselves", () => {
  const scene = createScene(partScene({ label: "", makes: { count: 1, each: { g: { count: 2, steps: [{ use: "row" }], each: { a: { use: "singer", knobs: { part: 0 } }, b: { use: "singer", knobs: { part: 0 } } } } } }, racks: {} }), LIBRARY);
  for (let k = 0; k < 60; k++) stepScene(scene, [{ input: "level of voice g 1 b 1 body 1 led", value: 1, to: ["canvas"] }], 1 / 30);
  const level = (who: string) => scene.entities.canvas!.state.values[`${who} 1 body 1 joined.level`]!;
  assert.ok(level("g 1 b") > 0.3 && level("g 1 a") < 0.1, `${level("g 1 b")} ${level("g 1 a")}`);
});

// ---------------------------------------------------------------- a main and its instances

const lampOf = (radius: number, x = 0): EntityDefinition => ({ nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} }, components: {},
  arrangements: { lamp: { count: 2, main: "part-9", path: { x }, steps: [{ use: "row" }], each: { disc: { kind: "disc", properties: { radius } }, petal: { use: "petal" } } } },
  racks: { m: { behaviour: "pulse", on: "lamp (path)", in: { beat: "hit" }, moves: [{ to: "lamp › disc (each).radius", scale: 4 }] } } }) as unknown as EntityDefinition;
const usedAs = (use: object) => ({ inputs: {}, entities: { it: { racks: [], position: { x: 0, y: 0 }, definition: { nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} }, components: {}, arrangements: { b: { path: { x: 9 }, ...use } } } } } }) as never;
const sizes = (definition: EntityDefinition) => Object.entries(definition.components ?? {}).filter(([name]) => / disc$/.test(name)).map(([, use]) => use.properties!.radius!.rest);

test("a group is the main of a component: what is done to it is done to the component, but for where it is", () => {
  const empty = { group: "component", label: "Lamp", about: "", makes: { count: 1, each: {} }, racks: {} } as never;
  const one = fromMains(lampOf(5), ["m"], { "part-9": empty }, LIBRARY)!;
  assert.equal(one["part-9"]!.label, "Lamp");
  assert.equal(fromMains(lampOf(5, 40), ["m"], one, LIBRARY), undefined, "moved, it is the same");
  assert.equal(fromMains(lampOf(5), ["m"], {}, LIBRARY), undefined);
  const two = fromMains(lampOf(8), ["m"], one, LIBRARY)!;
  assert.deepEqual(sizes(createScene(usedAs({ use: "part-9" }), registryOf({ components: two }, LIBRARY)).entities.it!.definition), [8, 8]);
  // Made again, it is an instance.
  const again = duplicated(lampOf(5), ["m"], { key: "lamp" }, registryOf({ components: two }, LIBRARY))!;
  assert.deepEqual(again.definition.arrangements![again.at.key], { use: "part-9", path: { x: 24, y: 24 } });
});

test("an instance has values of its own over its main's, and is detached as it looks and moves", () => {
  const components = fromMains(lampOf(5), ["m"], { "part-9": { group: "component", label: "Lamp", about: "", makes: { count: 1, each: {} }, racks: {} } as never }, LIBRARY)!;
  const registry = registryOf({ components }, LIBRARY);
  const use = { use: "part-9", sets: { "lamp › disc": { radius: 12 }, "lamp › petal": { "fill.h": 200, gone: 9 }, "lamp › gone": { radius: 1 } } };
  const run = (scene: never) => {
    const world = createScene(scene, registry);
    const { definition } = world.entities.it!;
    const values: Record<string, number>[] = [];
    for (let k = 0; k < 20; k++) {
      stepScene(world, [{ input: "hit", at: 0, event: k === 2, value: 1 }] as never, 1 / 60);
      values.push({ ...world.entities.it!.state.values });
    }
    return { definition, values };
  };
  const was = run(usedAs(use));
  assert.deepEqual(sizes(was.definition), [12, 12]);
  assert.equal(Object.entries(was.definition.components!).find(([name]) => / petal$/.test(name))![1].properties!["fill.h"]!.rest, 200);
  const placed = detachedAt("b", { path: { x: 9 }, ...use } as never, [], registry);
  assert.ok(typeof placed !== "string");
  assert.ok(!JSON.stringify(placed.root).includes("part-9"));
  const { entities: { it } } = usedAs(use) as { entities: { it: { definition: EntityDefinition } } };
  const now = run({ inputs: {}, entities: { it: { racks: Object.keys(placed.racks), position: { x: 0, y: 0 }, definition: { ...it.definition, arrangements: { b: placed.root }, racks: placed.racks } } } } as never);
  // What is drawn: its controls are the group's now, not a component's.
  const drawn = (values: readonly Record<string, number>[]) => values.map((all) => Object.fromEntries(Object.entries(all).filter(([name]) => /^b \d/.test(name))));
  assert.ok(Object.keys(drawn(was.values)[0]!).length > 20);
  assert.deepEqual(drawn(now.values), drawn(was.values));
});
