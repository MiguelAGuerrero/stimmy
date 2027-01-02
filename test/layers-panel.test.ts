// The Layers panel's edits (web/ui/layer-edits.ts, docs/layers-plan.md), and
// what clipping, masks, hidden layers and filters are drawn as. What the
// shaders make of them is checked in a browser, by hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, layerLook, slotCalled, withLayerLook, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene, isFiltered, isLaid, type Op } from "../web/render/draw.ts";
import { beforeGone, clippable, componentOf, groupable, grouped, groupedAll, hasSlots, maskable, maskedBy, maskOf, movedAll, movedLayer, outermost, plainGroup, putBeside, putInSlot, voicedLayer, withClip, withEntityOpacity, withMask, withoutMask } from "../web/ui/layer-edits.ts";
import { dropAt, landing, type LayerRow } from "../web/ui/layers-panel.ts";
import { nestedIn } from "../web/ui/focus-places.ts";
import { restacked, stacked } from "../web/ui/stacking.ts";
import { BEHAVIOURS, FIRST_BEHAVIOUR } from "../web/sources/voice.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const entity = (rest: Partial<EntityDefinition>): EntityDefinition => expandRepeats({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...rest }, LIBRARY);
const again = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);
const names = (definition: EntityDefinition) => stacked(again(definition), LIBRARY).map((it) => (it.mask === undefined ? it.name : `${it.name}+${it.mask}`));
const circle = (x: number, more: object = {}) => ({ use: "circle", path: { x, ...more } });
const THREE_ = entity({ arrangements: { a: circle(0), b: circle(10), c: circle(20) } });

function ops(definition: EntityDefinition): unknown {
  const drawing = drawScene(new THREE.Scene());
  const scene: SceneDefinition = { inputs: DEFAULT_INPUTS, entities: { a: { definition: again(definition), racks: [], position: { x: 0, y: 0 } } } };
  drawing.sync(createScene(scene, LIBRARY));
  const shape = (all: readonly Op[] | undefined): unknown => all?.map((op) => (isFiltered(op) ? [op.filter, op.opacity, ...(op.mask === undefined ? [] : [op.mask.outside ? "out" : "in"])]
    : isLaid(op) ? [op.blend, op.opacity, shape(op.ops), ...(op.inside === true ? ["inside"] : []), ...(op.mask === undefined ? [] : [op.mask.outside ? "out" : "in"])] : "mesh"));
  return shape(drawing.ops);
}

test("a shape by itself in a scene keeps its own blend and opacity", () => {
  assert.deepEqual(ops(entity({ arrangements: { a: circle(0), b: circle(10, { blend: "multiply", opacity: 0.5 }) } })), ["mesh", ["multiply", 1, ["mesh"]]]);
  const b = entity({ arrangements: { b: circle(10, { blend: "multiply", opacity: 0.5 }) } }).components!.b!;
  assert.equal(b.blend, "multiply");
  assert.deepEqual(b.properties!.opacity, { rest: 0.5 });
});

test("a layer clipped to the one beneath is laid inside its picture; hidden, neither it nor what is clipped to it is drawn", () => {
  const clipped = withClip(THREE_, { key: "b" }, "inside", LIBRARY);
  assert.deepEqual(ops(clipped), [["normal", 1, ["mesh", ["normal", 1, ["mesh"], "inside"]]], "mesh"]);
  assert.deepEqual(ops(withClip(THREE_, { key: "b" }, "outside", LIBRARY)), ["mesh", ["normal", 1, ["mesh"], "out"], "mesh"]);
  assert.deepEqual(ops(withLayerLook(clipped, "a", "hidden", true, LIBRARY)), undefined, "only c is left, one plain mesh");
  assert.equal(clippable(THREE_, { key: "a" }, LIBRARY), false, "nothing is beneath the first");
});

test("a filter changes what is beneath it; clipped, only that; masked, only within the mask", () => {
  const { definition, at } = putBeside(THREE_, { key: "b" }, { use: "contrast" }, "contrast", LIBRARY);
  assert.deepEqual(names(definition), ["c", "contrast", "b", "a"]);
  assert.deepEqual(ops(definition), ["mesh", ["adjust", 1], "mesh"]);
  assert.deepEqual(ops(withClip(definition, at, "inside", LIBRARY)), ["mesh", ["normal", 1, ["mesh", ["adjust", 1]]], "mesh"]);
  assert.deepEqual(ops(withMask(definition, at, LIBRARY).definition), ["mesh", ["adjust", 1, "in"], "mesh"]);
  assert.equal(clippable(definition, { key: "c" }, LIBRARY), false, "nor is anything clipped to a filter");
});

test("a mask is one with what it cuts: not listed, moved with it, and gone when taken off", () => {
  const masked = withMask(THREE_, { key: "b" }, LIBRARY);
  assert.deepEqual(names(masked.definition), ["c", "b+mask", "a"]);
  assert.deepEqual(maskOf(masked.definition, { key: "b" }, LIBRARY)?.key, "mask");
  assert.deepEqual(maskedBy(masked.definition, { key: "mask" }, LIBRARY)?.key, "b");
  assert.equal(masked.definition.arrangements!.mask!.path!.x, 10, "where it is");
  assert.deepEqual(ops(masked.definition), ["mesh", ["normal", 1, ["mesh"], "in"], "mesh"]);
  assert.equal(maskable(masked.definition, { key: "b" }, LIBRARY), false);
  assert.equal(clippable(masked.definition, { key: "c" }, LIBRARY), false, "it would be cut by the mask, not the shape");
  assert.deepEqual(names(restacked(again(masked.definition), "b", 0, LIBRARY)), ["b+mask", "c", "a"]);
  assert.deepEqual(names(movedLayer(masked.definition, { key: "a" }, undefined, 0, LIBRARY).definition), ["a", "c", "b+mask"]);
  const off = withoutMask(masked.definition, { key: "b" }, LIBRARY);
  assert.deepEqual(names(off), ["c", "b", "a"]);
  assert.equal(layerLook(again(off), "b", "clip", LIBRARY), undefined);
});

test("a layer moved away from what it was clipped to is whole", () => {
  const clipped = withClip(THREE_, { key: "b" }, "inside", LIBRARY);
  const { definition } = movedLayer(clipped, { key: "b" }, undefined, 2, LIBRARY);
  assert.deepEqual(names(definition), ["c", "a", "b"]);
  assert.equal(layerLook(again(definition), "b", "clip", LIBRARY), undefined);
  const base = movedLayer(clipped, { key: "a" }, undefined, 0, LIBRARY).definition;
  assert.equal(layerLook(again(base), "b", "clip", LIBRARY), undefined, "or the other from under it");
});

test("a layer grouped, others put in with it and taken out, in their order, each where it was seen", () => {
  const { definition, at } = grouped(THREE_, { key: "b" }, LIBRARY);
  assert.deepEqual(names(definition), ["c", "group", "a"]);
  const group = { group: at.key, inner: [] };
  assert.equal(componentOf(again(definition), { in: group, key: "b" }, LIBRARY), "group › b (each)");
  // The group is moved: what goes in goes on being where it was.
  const away = again({ ...definition, arrangements: { ...definition.arrangements, group: { ...definition.arrangements!.group!, path: { x: 100, scale: 2 } } } });
  const both = movedLayer(away, { key: "c" }, group, 0, LIBRARY);
  assert.deepEqual(names(both.definition), ["group", "a"]);
  const { each } = both.definition.arrangements!.group as { each: Record<string, { path?: { x?: number; scale?: number } }> };
  assert.deepEqual(Object.keys(each), ["b", "c"], "in front");
  assert.deepEqual([each.c!.path!.x, each.c!.path!.scale], [-40, 0.5]);
  const out = movedLayer(again(both.definition), both.at, undefined, 2, LIBRARY).definition;
  assert.deepEqual(names(out), ["group", "a", "c"]);
  assert.deepEqual(out.arrangements!.c!.path, { x: 20 });
  const within = movedLayer(again(both.definition), both.at, group, 1, LIBRARY).definition;
  assert.deepEqual(Object.keys((within.arrangements!.group as { each: object }).each), ["c", "b"]);
});

test("a group is told from a layout, which can still be put in one", () => {
  const { definition, at } = grouped(THREE_, { key: "b" }, LIBRARY);
  assert.equal(plainGroup(definition, { group: at.key, inner: [] }), true);
  const ring = { ...definition, arrangements: { ring: { count: 3, steps: [{ use: "ring" }], each: { a: { kind: "disc" } } } } } as unknown as EntityDefinition;
  assert.equal(plainGroup(ring, { group: "ring", inner: [] }), false);
  const inside = grouped(ring, { key: "ring" }, LIBRARY);
  assert.equal(plainGroup(inside.definition, { group: inside.at.key, inner: [] }), true);
  assert.equal(plainGroup(inside.definition, { group: inside.at.key, inner: ["ring"] }), false);
});

test("a plain group has no slots, unless it was given something by them", () => {
  const { definition, at } = grouped(THREE_, { key: "b" }, LIBRARY);
  const place = { group: at.key, inner: [] };
  const given = (more: object) => ({ ...definition, arrangements: { ...definition.arrangements, [at.key]: { ...definition.arrangements![at.key]!, ...more } } }) as unknown as EntityDefinition;
  assert.equal(hasSlots(definition, place), false);
  assert.equal(hasSlots(given({ gives: {} }), place), false);
  assert.equal(hasSlots(given({ gives: { turn: 30 } }), place), true);
  assert.equal(hasSlots(given({ reach: { tap: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.5 }] } } } }), place), false);
  assert.equal(hasSlots(given({ reach: { tap: { delay: 0.5 } } }), place), true);
  assert.equal(hasSlots(given({ count: 3, steps: [{ use: "ring" }] }), place), true);
});

test("a mask goes into a group with what it cuts, and motions follow", () => {
  const moving = again({ ...THREE_, racks: { beat: { behaviour: "pulse", on: "b", moves: [{ to: "b.radius", from: "value", scale: 1 }] } } } as unknown as EntityDefinition);
  const { definition } = grouped(withMask(moving, { key: "b" }, LIBRARY).definition, { key: "b" }, LIBRARY);
  assert.deepEqual(Object.keys((definition.arrangements!.group as { each: object }).each), ["mask", "b"]);
  assert.deepEqual((definition.racks!.beat as unknown as { on: string; moves: { to: string }[] }), { ...(moving.racks!.beat as object), on: "group › b (each)", moves: [{ to: "group › b (each).radius", from: "value", scale: 1 }] });
  assert.equal(maskOf(again(definition), { in: { group: "group", inner: [] }, key: "b" }, LIBRARY)?.key, "mask");
});

test("a whole entity is one picture once it is faint or blended", () => {
  const faint = entity({ properties: { opacity: { rest: 0.5 } }, exposes: { properties: ["opacity"], events: {} }, components: THREE_.components! });
  assert.deepEqual(ops(faint), [["normal", 0.5, ["mesh"]]]);
  assert.deepEqual(ops({ ...THREE_, blend: "difference" }), [["difference", 1, ["mesh"]]]);
});

test("an edit to a scene whose repeat links from a copy's number goes through", async () => {
  const { pruned } = await import("../web/ui/compose.ts");
  const { KALEIDOSCOPE } = await import("../web/scenes/kaleidoscope.ts");
  const definition = expandRepeats(KALEIDOSCOPE.entities.petals.definition, LIBRARY);
  assert.equal(pruned(definition, [], LIBRARY).definition, definition);
});

test("a layer taken away takes its mask, and lets go what was clipped to it", () => {
  const three = entity({ arrangements: { under: { use: "square" }, over: { use: "circle" } } });
  const clipped = withClip(three, { key: "over" }, "inside", LIBRARY);
  const gone = beforeGone(clipped, { key: "under" }, LIBRARY);
  assert.equal((gone.arrangements!.over as { path?: { clip?: string } }).path?.clip, undefined);
  const masked = withMask(three, { key: "under" }, LIBRARY).definition;
  assert.equal(maskOf(beforeGone(masked, { key: "under" }, LIBRARY), { key: "under" }, LIBRARY), undefined);
});

test("a whole entity faint has an opacity of its own, on its surface once", () => {
  const faint = withEntityOpacity(withEntityOpacity(THREE_, 0.5), 0.3);
  assert.equal(faint.properties.opacity!.rest, 0.3);
  assert.deepEqual(faint.exposes.properties.filter((name) => name === "opacity"), ["opacity"]);
});

test("hidden with nothing blended, a layer is left out; one only tried on is drawn at rest", () => {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition: THREE_, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  const drawn = (definition: EntityDefinition) => {
    const drawing = drawScene(new THREE.Scene());
    drawing.sync({ ...scene, entities: { a: { ...scene.entities.a!, definition: again(definition) } } });
    return drawing;
  };
  assert.equal(drawn(THREE_).count, 3);
  assert.equal(drawn(withLayerLook(THREE_, "b", "hidden", true, LIBRARY)).count, 2);
  const tried = drawn(putBeside(THREE_, { key: "c" }, { use: "vivid" }, "vivid", LIBRARY).definition).ops!.find(isFiltered)!;
  assert.ok(Object.values(tried.values).every(Number.isFinite));
  assert.equal(tried.opacity, 1);
});

test("a row dragged goes among those beside it, into a group, or after what goes with the row above", () => {
  const top = { list: "", place: undefined };
  const inside = { list: '["g"]', place: { group: "g", inner: [] } };
  const row = (id: string, index: number, more: Partial<LayerRow> = {}): LayerRow => ({ id, label: id, detail: "", depth: 0, face: null as unknown as Node, hidden: false, go: () => {}, spot: { ...top, index, free: true }, ...more });
  const { spot: _none, ...plain } = row("mask", 0, { depth: 1, tie: "mask" });
  const rows: LayerRow[] = [row("a", 0), plain, row("g", 1, { within: inside }), row("c", 2)];
  assert.deepEqual(dropAt(rows, 3, 0), { to: rows[0]!.spot, above: 0 });
  // Between a and its mask, or under the mask: behind a.
  assert.equal(dropAt(rows, 3, 1)!.above, 1);
  assert.equal(dropAt(rows, 3, 2)!.above, 1);
  assert.deepEqual(dropAt(rows, 3, 3, 2), { to: inside, above: 0 });
  // a goes with its mask: of the others, g and c, behind both.
  assert.equal(dropAt(rows, 0, 2)!.above, 2);
  const stuck = rows.map((it) => (it.id === "c" ? { ...it, spot: { ...top, index: 2, free: false } } : it));
  assert.equal(dropAt(stuck, 3, 3, 2), undefined);
});

test("a shape or a group nested in a shape of the entity's own is a level down, in what holds it; a copy's group is not", () => {
  const definition = {
    components: { arm: { kind: "free" }, planet: { kind: "disc", parent: "arm" }, sun: { kind: "disc" } },
    arrangements: { moons: { kind: "disc", count: 2, parent: "planet" }, sky: { kind: "disc", count: 2 } },
  } as unknown as EntityDefinition;
  assert.deepEqual(["arm", "planet", "sun", "moons", "sky"].map((name) => nestedIn(definition, name)), [undefined, "arm", undefined, "planet", undefined]);
  const made = { components: { "sky 1": { kind: "disc", made: "sky" }, dot: { kind: "disc", parent: "sky 1" } } } as unknown as EntityDefinition;
  assert.equal(nestedIn(made, "dot"), undefined);
});

test("several layers are put in one group, in their order, each where it was seen, with one undo's worth of change", () => {
  const { definition, at } = groupedAll(THREE_, [{ key: "c" }, { key: "a" }], LIBRARY);
  assert.deepEqual(names(definition), ["group", "b"], "where the front one was");
  assert.deepEqual(Object.keys((definition.arrangements![at.key] as { each: object }).each), ["a", "c"]);
  // One in another group comes out of it, where it was seen.
  const moved = again({ ...definition, arrangements: { ...definition.arrangements, group: { ...definition.arrangements!.group!, path: { x: 100 } } } });
  const two = groupedAll(moved, [{ key: "b" }, { in: { group: "group", inner: [] }, key: "a" }], LIBRARY);
  const { each } = two.definition.arrangements![two.at.key] as { each: Record<string, { path?: { x?: number } }> };
  assert.deepEqual(Object.keys(each), ["a", "b"]);
  assert.equal(each.a!.path!.x, 100);
  assert.deepEqual(Object.keys((two.definition.arrangements!.group as { each: object }).each), ["c"]);
});

test("a layer in another of those chosen goes with it, and one clipped goes only with what it is clipped to", () => {
  const { definition, at } = grouped(THREE_, { key: "b" }, LIBRARY);
  const inside = { in: { group: at.key, inner: [] }, key: "b" };
  assert.deepEqual(outermost([{ key: "group" }, inside, { key: "a" }]), [{ key: "group" }, { key: "a" }]);
  const whole = groupedAll(again(definition), [{ key: "group" }, inside, { key: "a" }], LIBRARY);
  assert.deepEqual(Object.keys((whole.definition.arrangements![whole.at.key] as { each: object }).each), ["a", "group"]);
  const clipped = again(withClip(THREE_, { key: "b" }, "inside", LIBRARY));
  assert.equal(groupable(clipped, [{ key: "c" }, { key: "b" }], LIBRARY), false);
  assert.equal(groupable(clipped, [{ key: "b" }, { key: "a" }], LIBRARY), true);
  const both = groupedAll(clipped, [{ key: "b" }, { key: "a" }], LIBRARY);
  const now = again(both.definition);
  assert.equal(layerLook(now, componentOf(now, { in: { group: both.at.key, inner: [] }, key: "b" }, LIBRARY), "clip", LIBRARY), "inside");
});

test("a voice is listed under what it is on, wherever that goes; the entity's own, and one on a mask, are not", () => {
  const voice = (on?: string) => ({ kind: "voice", plays: { ...(on === undefined ? {} : { on }), ...BEHAVIOURS[FIRST_BEHAVIOUR]! } });
  const definition = again({ ...THREE_, components: { "b voice": voice("b"), hum: voice(), lost: voice("gone") } } as unknown as EntityDefinition);
  assert.deepEqual(["b voice", "hum", "lost", "a"].map((name) => voicedLayer(definition, name, LIBRARY)), [{ key: "b" }, undefined, undefined, undefined]);
  const held = again(grouped(definition, { key: "b" }, LIBRARY).definition);
  assert.deepEqual(voicedLayer(held, "b voice", LIBRARY), { in: { group: "group", inner: [] }, key: "b" });
  const masked = withMask(definition, { key: "a" }, LIBRARY).definition;
  const onMask = again({ ...masked, components: { ...masked.components, unseen: voice("mask") } } as unknown as EntityDefinition);
  assert.equal(voicedLayer(onMask, "unseen", LIBRARY), undefined);
});

const FIVE = entity({ arrangements: { a: circle(0), b: circle(10), c: circle(20), d: circle(30), e: circle(40) } });

test("several dragged together land together, in their order, among those that stay", () => {
  // Front first: e d c b a.
  const to = (keys: readonly string[], above: number) => names(movedAll(FIVE, keys.map((key) => ({ key })), undefined, above, LIBRARY).definition);
  assert.deepEqual(to(["e", "c"], 1), ["d", "e", "c", "b", "a"]);
  assert.deepEqual(to(["e", "c"], 3), ["d", "b", "a", "e", "c"]);
  assert.deepEqual(to(["d", "a"], 0), ["d", "a", "e", "c", "b"]);
  assert.deepEqual(to(["d", "b"], 1), ["e", "d", "b", "c", "a"]);
  assert.deepEqual(to(["e", "a"], 2), ["d", "c", "e", "a", "b"]);
});

test("dragged into a group and out again each is where it was seen, and a group left empty goes", () => {
  const { definition, at } = groupedAll(FIVE, [{ key: "d" }, { key: "c" }], LIBRARY);
  const group = { group: at.key, inner: [] };
  const into = movedAll(again(definition), [{ key: "e" }, { key: "a" }], group, 1, LIBRARY);
  assert.deepEqual(names(into.definition), ["group", "b"]);
  assert.deepEqual(Object.keys((into.definition.arrangements!.group as { each: object }).each).reverse(), ["d", "e", "a", "c"]);
  const out = movedAll(again(into.definition), ["d", "e", "a", "c"].map((key) => ({ in: group, key })), undefined, 0, LIBRARY).definition;
  assert.deepEqual(names(out), ["d", "e", "a", "c", "b"]);
  assert.equal(out.arrangements!.group, undefined);
  assert.deepEqual(out.arrangements!.d!.path, { x: 30 });
});

test("in a tree, what is dropped by an open group goes in it or beside it, by how far aside it is", () => {
  const top = { list: "", place: undefined };
  const inside = { list: "g", place: { group: "g", inner: [] } };
  const row = (id: string, spot: LayerRow["spot"], more: Partial<LayerRow> = {}): LayerRow => ({ id, label: id, detail: "", depth: 0, face: undefined as unknown as Node, hidden: false, go: () => {}, spot, ...more });
  const rows = [row("a", { ...top, index: 0, free: true }), row("g", { ...top, index: 1, free: true }, { open: true, within: inside }), row("h", { ...inside, index: 0, free: true }, { depth: 1 }), row("b", { ...top, index: 2, free: true })];
  const moved = [rows[0]!];
  const others = rows.slice(1);
  assert.deepEqual(landing(others, moved, 1), { to: inside, above: 0, depth: 1 }, "under its name: in it, in front");
  assert.deepEqual(landing(others, moved, 2, undefined, 1), { to: { ...inside, index: 0, free: true }, above: 1, depth: 1 });
  assert.equal(landing(others, moved, 2, undefined, 0)!.to.list, "", "less far in: beneath the group, beside it");
  assert.equal(landing(others, moved, 2, undefined, 0)!.above, 1);
  assert.equal(landing(others, moved, 3, undefined, 1)!.to.list, "", "nothing there is in a group");
});

test("a group left empty stays while something moves it", () => {
  const { definition, at } = grouped(FIVE, { key: "b" }, LIBRARY);
  const moving = again({ ...definition, racks: { beat: { behaviour: "pulse", on: "group (path)", moves: [{ to: "group (path).scale", from: "value", scale: 1 }] } } } as unknown as EntityDefinition);
  const out = movedAll(moving, [{ in: { group: at.key, inner: [] }, key: "b" }], undefined, 0, LIBRARY).definition;
  assert.notEqual(out.arrangements!.group, undefined);
});

test("a layer clipped to another dragged with it still is", () => {
  const clipped = withClip(FIVE, { key: "c" }, "inside", LIBRARY);
  const both = movedAll(clipped, [{ key: "c" }, { key: "b" }], undefined, 0, LIBRARY).definition;
  assert.deepEqual(names(both), ["c", "b", "e", "d", "a"]);
  assert.equal(layerLook(again(both), "c", "clip", LIBRARY), "inside");
});

test("a layer put in a template's slot fills it, in the middle of its room, and what moved it still does", () => {
  const fit = (made: object) => ({ ...made, fit: "fit" }) as never;
  const definition = entity({
    arrangements: { star: { use: "star", knobs: { size: 60 }, path: { x: 80, angle: 20, scale: 2 } }, droste: { use: "droste" } },
    racks: { pulse: { behaviour: "pulse", on: "star (each)", in: {}, moves: [{ to: "star.scale", from: "amount", amount: 0.2 }] } as never },
  });
  const { definition: next, at } = putInSlot(definition, { key: "star" }, { group: "droste", inner: [] }, "[it]", fit, LIBRARY);
  assert.deepEqual(at, { in: { group: "droste", inner: [] }, key: "[it]" });
  assert.deepEqual(next.arrangements, { droste: { use: "droste", fill: { it: { use: "star", path: { angle: 20 }, fit: "fit" } } } });
  assert.match(JSON.stringify(next.racks), /droste › \[it\]/);
  again(next);
});

test("a layer put in an empty slot of a layout takes its place there; a main stays, and an instance of it goes in", () => {
  const row = { count: 2, steps: [{ use: "row" }], each: { "slot 1": { slot: "slot 1", where: "i == 0" }, "slot 2": { slot: "slot 2", where: "i == 1" } } };
  const its = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
  const definition = { ...its, arrangements: { star: { use: "star" }, row } } as unknown as EntityDefinition;
  const put = putInSlot(definition, { key: "star" }, { group: "row", inner: [] }, "slot 1", (made) => made, LIBRARY);
  assert.equal(put.at.key, "star");
  assert.deepEqual((put.definition.arrangements!.row as { each: object }).each, { star: { where: "i == 0", use: "star" }, "slot 2": { slot: "slot 2", where: "i == 1" } });
  const main = { ...its, arrangements: { bud: { use: "star", main: "bud" }, droste: { use: "droste" } } } as unknown as EntityDefinition;
  const { definition: next } = putInSlot(main, { key: "bud" }, { group: "droste", inner: [] }, "[it]", (made) => made, LIBRARY);
  assert.deepEqual(next.arrangements, { bud: { use: "star", main: "bud" }, droste: { use: "droste", fill: { it: { use: "bud" } } } });
});

test("in the list a slot takes one thing let go of on it, never beside it", () => {
  const top = { list: "", place: undefined };
  const one = (id: string, more: object): LayerRow => ({ id, label: id, detail: "", depth: 0, face: undefined as never, hidden: false, go: () => undefined, ...more });
  const star = one("star", { spot: { ...top, index: 0, free: true } });
  const nested = one("nested", { within: { list: "slot:droste", place: { group: "droste", inner: [] }, slot: { key: "[it]" } } });
  assert.equal(landing([nested], [star], 1, 0)?.to.slot?.key, "[it]");
  assert.equal(landing([nested], [star], 1), undefined);
  assert.equal(landing([nested], [star, star], 1, 0), undefined, "one at a time");
});

test("the slots of the layouts that move are called by what they do, their fills kept under the name they had", () => {
  assert.deepEqual(["orbits", "droste", "scroll", "cascade", "mirror", "strips"].map((name) => slotCalled(name, "it", LIBRARY)), ["orbiting", "nested", "passing", "cell", "mirrored", "sliced"]);
  assert.equal(slotCalled("mandala", "star", LIBRARY), "star");
});
