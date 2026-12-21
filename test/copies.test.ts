// Copies as a table (docs/copies-plan.md, step 2): an arrangement's copies
// kept as rows of one table rather than a component each, every value worked
// out once, and held to the components they were made as before (`writtenOut`):
// the same places, the same values, the same rows drawn, to the bit.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { ARRANGEMENT_BUDGET, componentProperties, createScene, expandRepeats, instantiate, layout, rowPlaces, stepScene, tableValue, writtenOut, PATH, PIVOT, type ArrangementRoot, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { ROW } from "../web/render/shapes.ts";
import { madeCount, unmade, rootFor } from "../web/ui/compose.ts";
import { GARDEN_ENTITY } from "../web/scenes/garden.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const entity = (arrangements: Record<string, ArrangementRoot>, extra: Partial<EntityDefinition> = {}): EntityDefinition => ({
  components: {}, arrangements, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...extra,
});

/** `definition` as it was made before tables: every copy a component, nothing to make again. */
function reference(definition: EntityDefinition): EntityDefinition {
  const { arrangements: _arrangements, ...out } = writtenOut(definition, LIBRARY);
  return out;
}

/** What a scene of `definition` alone draws after one step: its packed rows. */
function drawn(definition: EntityDefinition): Float32Array {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks: [], position: { x: 3, y: -2 } } } } as SceneDefinition, LIBRARY);
  stepScene(scene, [], 1 / 120);
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(scene);
  const mesh = stage.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
  const data = (mesh.geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array as Float32Array;
  return data.slice(0, drawing.count * ROW);
}

const same = (a: number, b: number, why: string) => assert.ok(Object.is(a, b), `${why}: ${a} ≠ ${b}`);

/** Every built-in composition, and every place, turn and vary entry as Add makes it, and Garden. */
const CASES: [string, EntityDefinition][] = [
  ...Object.entries(LIBRARY.entries!).filter(([, entry]) => ["composition", "place", "turn", "vary"].includes(entry.group)).map(([name, entry]): [string, EntityDefinition] => [name, entity({ a: rootFor(name, entry) })]),
  ["garden", GARDEN_ENTITY as EntityDefinition],
  ["nested, in a wheel, turned", entity({ a: { use: "mandala", parent: "wheel", path: { x: 12, angle: 33, scale: 1.5, along: 0.25 } } as ArrangementRoot }, { components: { wheel: { kind: "disc", properties: { angle: { rest: 20 }, radius: { rest: 0 } } } } })],
];

test("every composition and layout, as a table: each row placed, and its values, as its component was, to the bit", () => {
  let rows = 0;
  for (const [name, definition] of CASES) {
    const table = expandRepeats(definition, LIBRARY);
    const before = reference(definition);
    assert.ok(Object.keys(table.tables ?? {}).length > 0, `${name} is made as a table`);
    const values = {};
    const placed = rowPlaces(table, layout(table, values, LIBRARY), LIBRARY);
    const places = layout(before, values, LIBRARY);
    // The components made before, in order, but for the paths, which are components still.
    const made = Object.entries(before.components!).filter(([, use]) => use.made !== undefined && use.kind !== PATH && use.kind !== PIVOT);
    assert.equal(placed.length, made.length, `${name}: as many rows as components made`);
    made.forEach(([component, use], k) => {
      const { arrangement, row, place } = placed[k]!;
      const t = table.tables![arrangement]!;
      assert.equal(t.kinds[t.kind[row]!], use.kind, `${name} ${component}: its kind`);
      for (const key of ["x", "y", "angle", "scale", "reach"] as const) same(place[key], places[component]![key], `${name} ${component}: ${key}`);
      for (const [key, property] of Object.entries(componentProperties(use, LIBRARY))) same(tableValue(t, key, row), property.rest, `${name} ${component}: ${key}`);
      rows++;
    });
  }
  assert.ok(rows > 1000, `${rows} rows`);
});

test("every composition and layout, as a table, draws the same rows as its components did, to the bit", () => {
  for (const [name, definition] of CASES) {
    const now = drawn(definition);
    const before = drawn(reference(definition));
    assert.equal(now.length, before.length, `${name}: as many rows drawn`);
    assert.ok(now.length > ROW, `${name}: draws its copies`);
    for (let k = 0; k < now.length; k++) same(now[k]!, before[k]!, `${name}: float ${k} (row ${Math.floor(k / ROW)})`);
  }
});

test("a table exposes nothing of its copies: Garden's properties go from a copy's each to its few own", () => {
  const table = instantiate(GARDEN_ENTITY as EntityDefinition, [], LIBRARY);
  const before = instantiate(reference(GARDEN_ENTITY as EntityDefinition), [], LIBRARY);
  assert.ok(before.exposes.properties.length > 1500, `${before.exposes.properties.length} before`);
  assert.ok(table.exposes.properties.length < 60, `${table.exposes.properties.length} now`);
});

test("a value every row shares is one number, a value that differs a column", () => {
  const t = expandRepeats(entity({ a: { count: 6, steps: [{ use: "ring", knobs: { radius: 40 } }], each: { d: { kind: "disc", properties: { radius: 5 } } } } as ArrangementRoot }), LIBRARY).tables!.a!;
  assert.equal(t.rows, 6);
  assert.equal(t.values.radius, 5);
  assert.ok(t.values.x instanceof Float64Array);
  assert.equal(t.kinds.length, 1);
});

test("copies stay components where they must: moved, heard, or named by a link", () => {
  const moved = expandRepeats(entity({ a: { count: 4, steps: [{ use: "ring" }, { use: "sway" }], each: { d: { kind: "disc" } } } as ArrangementRoot }), LIBRARY);
  assert.equal(moved.tables, undefined, "a move: components, until motion runs in the table");
  assert.equal(madeCount(moved, "a"), 4);
  const linked = expandRepeats(entity({ a: { count: 3, steps: [{ use: "ring" }], each: { d: { kind: "disc" } } } as ArrangementRoot }, { nodes: { k: { op: "constant", value: 1 } }, links: [{ from: "k", to: "a 2 d.radius", scale: 1 }] }), LIBRARY);
  assert.equal(linked.tables, undefined, "a link names a copy: kept a component, so it still has what is linked");
  assert.ok(Object.hasOwn(linked.components!, "a 2 d"));
  const heard = expandRepeats(entity({ a: { count: 2, steps: [{ use: "ring" }], each: { v: { kind: "voice" } } } as ArrangementRoot }), LIBRARY);
  assert.equal(heard.tables, undefined, "a voice is played as a component");
  // Others in the same entity are tables still.
  const mixed = expandRepeats(entity({ a: { count: 4, steps: [{ use: "ring" }, { use: "sway" }], each: { d: { kind: "disc" } } }, b: { count: 5, steps: [{ use: "ring" }], each: { d: { kind: "disc" } } } } as Record<string, ArrangementRoot>), LIBRARY);
  assert.deepEqual(Object.keys(mixed.tables!), ["b"]);
});

test("a table counts toward the budget, is counted as its shapes, and is left out of what is kept", () => {
  assert.throws(() => expandRepeats(entity({ a: { count: ARRANGEMENT_BUDGET + 1, each: { d: { kind: "disc" } } } as ArrangementRoot }), LIBRARY), /more than/);
  const made = expandRepeats(entity({ a: { use: "sunflower", knobs: { seeds: 30 } } as ArrangementRoot }), LIBRARY);
  assert.equal(madeCount(made, "a"), 30);
  const kept = unmade(made);
  assert.equal(kept.tables, undefined);
  assert.deepEqual(Object.keys(kept.components ?? {}), []);
  assert.equal(expandRepeats({ ...kept }, LIBRARY).tables!.a!.rows, 30, "made again from what is kept");
});
