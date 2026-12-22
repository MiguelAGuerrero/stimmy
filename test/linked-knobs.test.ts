// Linked knobs (docs/copies-plan.md, step 3): an arrangement's knobs are
// properties of its path; a linked one is worked out again by the table's
// program, and gives what the table made with that knob set would, to the bit.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { arrangementKnobs, createScene, expandRepeats, exposedInto, instantiate, layout, pathName, placeRow, rowPlaces, stepScene, tableState, tableValue, updateTable, withProperty, type ArrangementKnob, type ArrangementRoot, type CopyTable, type EntityDefinition, type Registry, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { ROW } from "../web/render/shapes.ts";
import { rootFor, unmade } from "../web/ui/compose.ts";
import { GARDEN_ENTITY } from "../web/scenes/garden.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const entity = (arrangements: Record<string, ArrangementRoot>, extra: Partial<EntityDefinition> = {}): EntityDefinition => ({
  components: {}, arrangements, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...extra,
});

/** `definition` with a link to `property` (from a constant: the value comes from the state given to `updateTable`). */
const linked = (definition: EntityDefinition, ...properties: string[]): EntityDefinition => ({
  ...definition,
  nodes: { ...definition.nodes, held: { op: "constant", value: 0 } },
  links: [...definition.links, ...properties.map((to) => ({ from: "held", to, scale: 1 }))],
});

/** `root` with its knob `knob` given `value`, as written. */
function withKnobValue(root: ArrangementRoot, knob: ArrangementKnob, value: number): ArrangementRoot {
  if (knob.step === undefined) return { ...root, knobs: { ...(root as { knobs?: object }).knobs, [knob.knob]: value } } as ArrangementRoot;
  const steps = [...(root as unknown as { steps: object[] }).steps];
  const step = steps[knob.step] as { knobs?: object };
  steps[knob.step] = { ...step, knobs: { ...step.knobs, [knob.knob]: value } };
  return { ...root, steps } as ArrangementRoot;
}

const same = (a: number, b: number, why: string) => assert.ok(Object.is(a, b), `${why}: ${a} ≠ ${b}`);

/** Every row's value of every key, and its place in its anchor (as `layout` places the anchor at rest), as numbers to compare. */
function read(definition: EntityDefinition, name: string, table: CopyTable, state?: ReturnType<typeof tableState>): number[] {
  const places = layout(definition, {}, LIBRARY);
  const out: number[] = [];
  for (let row = 0; row < table.rows; row++) {
    for (const key of Object.keys(table.values).sort()) out.push(tableValue(table, key, row, state));
    const place = placeRow(table, row, places[table.anchor]!, LIBRARY, undefined, state);
    out.push(place.x, place.y, place.angle, place.scale, place.reach);
  }
  assert.ok(name);
  return out;
}

const CASES: [string, EntityDefinition][] = [
  ...Object.entries(LIBRARY.entries!).filter(([, entry]) => ["composition", "place", "turn", "vary"].includes(entry.group)).map(([name, entry]): [string, EntityDefinition] => [name, entity({ a: rootFor(name, entry) })]),
  ["garden", GARDEN_ENTITY as EntityDefinition],
  ["a chain of two steps", entity({ a: { count: 30, steps: [{ use: "spiral" }, { use: "ring", knobs: { radius: 40 } }, { set: { scale: "0.5 + u" } }], each: { d: { kind: "disc" } } } as ArrangementRoot })],
];

test("every knob of every composition and layout, linked, gives what the table made with it set gives, to the bit", () => {
  let checked = 0;
  const refused: string[] = [];
  for (const [caseName, definition] of CASES) {
    for (const [name, root] of Object.entries(definition.arrangements!)) {
      for (const knob of arrangementKnobs(root, LIBRARY)) {
        const property = `${pathName(name)}.${knob.key}`;
        let made: EntityDefinition;
        try {
          made = expandRepeats(linked(definition, property), LIBRARY);
        } catch (error) {
          assert.match((error as Error).message, /cannot be linked/, `${caseName} ${property}`);
          refused.push(`${caseName} ${knob.key}`);
          continue;
        }
        const table = made.tables![name]!;
        assert.ok(table.program !== undefined, `${caseName} ${property} has a program`);
        const state = tableState(table)!;
        const { min, max } = knob.spec;
        for (const value of [knob.value, min, max, min + (max - min) * 0.37, max + 5, min - 5]) {
          updateTable(table, state, { [property]: value });
          const held = expandRepeats({ ...definition, arrangements: { ...definition.arrangements, [name]: withKnobValue(root, knob, value) } }, LIBRARY);
          const want = read(held, name, held.tables![name]!);
          const got = read(made, name, table, state);
          assert.equal(got.length, want.length);
          for (let k = 0; k < got.length; k++) same(got[k]!, want[k]!, `${caseName} ${knob.key} = ${value}, value ${k}`);
          checked++;
        }
        // The table itself is never written: it is shared by every entity of its definition.
        assert.deepEqual(read(made, name, table), read(made, name, table, tableState(table)));
      }
    }
  }
  assert.ok(checked > 100, `${checked} checked`);
  assert.ok(refused.length < 5, `refused: ${refused.join(", ")}`);
});

test("along, linked, gives what the path set along gives, to the bit", () => {
  const root = { use: "sunflower", knobs: { seeds: 40 } } as ArrangementRoot;
  const made = expandRepeats(linked(entity({ a: root }), "a (path).along"), LIBRARY);
  const table = made.tables!.a!;
  const state = tableState(table)!;
  for (const along of [0, 0.25, 0.6, 1]) {
    updateTable(table, state, { "a (path).along": along });
    const held = expandRepeats(entity({ a: { ...root, path: { along } } as ArrangementRoot }), LIBRARY);
    const want = read(held, "a", held.tables!.a!);
    const got = read(made, "a", table, state);
    for (let k = 0; k < got.length; k++) same(got[k]!, want[k]!, `along ${along}, value ${k}`);
  }
});

test("a knob is a property of the path, with its range, and an edit to it is written where the arrangement gives it", () => {
  const definition = entity({ a: { use: "sunflower", knobs: { seeds: 30 } } as ArrangementRoot, b: { count: 6, steps: [{ use: "ring", knobs: { radius: 40 } }], each: { d: { kind: "disc" } } } as ArrangementRoot });
  const built = instantiate(definition, [], LIBRARY);
  assert.ok(built.exposes.properties.includes("a (path).spread"));
  assert.ok(!built.exposes.properties.includes("a (path).seeds"), "a count is not a knob a link can drive");
  assert.ok(built.exposes.properties.includes("b (path).ring radius"), "a step's knob is named by its entry");
  assert.ok(built.exposes.properties.includes("a (path).along"));
  const made = expandRepeats(definition, LIBRARY);
  const edited = withProperty(made, "a (path).spread", { rest: 9 });
  assert.equal((edited.arrangements!.a as { knobs: Record<string, number> }).knobs.spread, 9);
  const step = withProperty(made, "b (path).ring radius", { rest: 70 });
  assert.equal(((step.arrangements!.b as unknown as { steps: { knobs: Record<string, number> }[] }).steps[0]!).knobs.radius, 70);
  assert.equal(withProperty(made, "a (path).along", { rest: 0.5 }).arrangements!.a!.path!.along, 0.5);
});

test("a step whose result is not a number keeps its cell's last good value", () => {
  const registry: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, inverse: { about: "x at ten over k", group: "place", knobs: { k: { default: 1, min: -1, max: 1 } }, makes: { set: { x: "10 / k" } } } } };
  const made = expandRepeats(linked(entity({ a: { count: 3, steps: [{ use: "inverse" }], each: { d: { kind: "disc" } } } as ArrangementRoot }), "a (path).inverse k"), registry);
  const table = made.tables!.a!;
  const state = tableState(table)!;
  updateTable(table, state, { "a (path).inverse k": 0.5 });
  assert.equal(tableValue(table, "x", 0, state), 20);
  updateTable(table, state, { "a (path).inverse k": 0 });
  assert.equal(tableValue(table, "x", 0, state), 20, "10 / 0 is not a number: the last good value kept");
  updateTable(table, state, { "a (path).inverse k": Number.NaN });
  assert.equal(tableValue(table, "x", 0, state), 20);
  updateTable(table, state, { "a (path).inverse k": 1 });
  assert.equal(tableValue(table, "x", 0, state), 10);
});

test("nothing is worked out while no linked knob changes", () => {
  const made = expandRepeats(linked(entity({ a: { use: "sunflower", knobs: { seeds: 20 } } as ArrangementRoot }), "a (path).spread"), LIBRARY);
  const table = made.tables!.a!;
  const state = tableState(table)!;
  assert.equal(updateTable(table, state, { "a (path).spread": 4 }), true);
  assert.equal(updateTable(table, state, { "a (path).spread": 4 }), false);
  assert.equal(updateTable(table, state, { "a (path).spread": 5 }), true);
  assert.equal(tableState(expandRepeats(entity({ a: { use: "sunflower" } as ArrangementRoot }), LIBRARY).tables!.a!), undefined, "nothing linked: no program");
});

test("a knob that sets structure, or one of copies that move, cannot be linked, and says why", () => {
  const registry: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, some: { about: "k copies", group: "composition", knobs: { k: { default: 3, min: 1, max: 9 } }, makes: { count: "round(k)", each: { d: { kind: "disc" } } } } } };
  assert.throws(() => expandRepeats(linked(entity({ a: { use: "some" } as ArrangementRoot }), "a (path).k"), registry), /"k" of "a" sets how many copies there are.*cannot be linked/);
  assert.throws(() => expandRepeats(linked(entity({ a: { count: 4, steps: [{ use: "ring" }, { use: "sway" }], each: { d: { kind: "disc" } } } as ArrangementRoot }), "a (path).along"), LIBRARY), /"along" of "a" .*cannot be linked/);
});

test("in a running scene, a knob linked to a clock moves the copies, each entity drawing its own", () => {
  const definition = entity({ a: { use: "sunflower", knobs: { seeds: 60 } } as ArrangementRoot }, {
    nodes: { clock: { op: "age", reset: 0 }, grows: { op: "multiply", a: "clock", b: 3 }, spread: { op: "add", a: "grows", b: 2 } },
    links: [{ from: "spread", to: "a (path).spread", scale: 1 }],
  });
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks: [], position: { x: 0, y: 0 } } } } as SceneDefinition, LIBRARY);
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const frames: Float32Array[] = [];
  for (let k = 0; k < 3; k++) {
    for (let s = 0; s < 30; s++) stepScene(scene, [], 1 / 120);
    drawing.sync(scene);
    const mesh = stage.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
    frames.push(((mesh.geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array as Float32Array).slice(0, drawing.count * ROW));
    // What is drawn is what the table made with spread set to its value now.
    const now = exposedInto(scene, "e", {})["a (path).spread"]!;
    const held = expandRepeats({ ...definition, links: [], arrangements: { a: { use: "sunflower", knobs: { seeds: 60, spread: now } } as ArrangementRoot } }, LIBRARY);
    const live = scene.entities.e!.definition;
    const want = rowPlaces(held, layout(held, {}, LIBRARY), LIBRARY);
    const got = rowPlaces(live, layout(live, {}, LIBRARY), LIBRARY, { "a (path).spread": now });
    got.forEach(({ place }, row) => same(place.x, want[row]!.place.x, `frame ${k} row ${row} x`));
  }
  assert.notDeepEqual(frames[0], frames[2], "the copies moved");
});

test("a link to a knob is kept when the scene is kept, and is live again when it is made again", () => {
  const made = expandRepeats(linked(entity({ a: { use: "sunflower", knobs: { seeds: 20 } } as ArrangementRoot }), "a (path).spread"), LIBRARY);
  const kept = JSON.parse(JSON.stringify(unmade(made))) as EntityDefinition;
  assert.ok(kept.links.some((link) => link.to === "a (path).spread"));
  assert.equal(kept.tables, undefined);
  const again = expandRepeats(kept, LIBRARY);
  assert.deepEqual(again.tables!.a!.program!.inputs.map((input) => input.key), ["spread"]);
  instantiate(kept, [], LIBRARY);
});
