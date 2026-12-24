// A formula on any property of a shape in a group (docs/mockups/formula-values.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { controlName, controlWritten, createScene, stepScene, evaluate, readFunction, withControl, withOwn, writtenFunction, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";

const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const ROW: ArrangementRoot = { count: 4, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { petal: { kind: "line", properties: { length: 30 } } } } as never;
const EACH = controlName.each("row", [], "petal");
const made = (root: ArrangementRoot) => {
  const world = createScene({ inputs: {}, entities: { e: { definition: { ...base, arrangements: { row: root } } as unknown as EntityDefinition, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY);
  const components = world.entities.e!.definition.components ?? {};
  return (key: string) => [1, 2, 3, 4].map((i) => (components[`row ${i} petal`]!.properties![key] as { rest: number }).rest);
};

test("waves over turns: a triangle, a saw, on and off", () => {
  assert.deepEqual([0, 0.25, 0.5, 0.75, 1.25].map((x) => evaluate("tri(x)", { x })), [0, 0.5, 1, 0.5, 0.5]);
  assert.deepEqual([0, 0.25, 0.99, 1.5].map((x) => +evaluate("saw(x)", { x }).toFixed(2)), [0, 0.25, 0.99, 0.5]);
  assert.deepEqual([0, 0.49, 0.5, 0.99, 1.2].map((x) => evaluate("pulse(x)", { x })), [1, 1, 0, 0, 1]);
});

test("a function of one's own is written out where it is called, and reads what is known there", () => {
  const own = { gap: { params: ["r"], body: "2 * r * tan(pi / count)" }, twice: { params: ["a", "b"], body: "gap(a) + gap(b)" } };
  assert.equal(withOwn("gap(radius + length) * 0.8", own), "(2 * (radius + length) * tan(pi / count)) * 0.8");
  assert.equal(evaluate(withOwn("twice(1, max(2, 3))", own), { count: 4 }), 2 * Math.tan(Math.PI / 4) + 6 * Math.tan(Math.PI / 4));
  assert.equal(withOwn("sin(x) + 1", own), "sin(x) + 1");
  assert.throws(() => withOwn("gap(1, 2)", own), /takes 1 argument, not 2/);
  assert.throws(() => withOwn("loop(1)", { loop: { params: ["x"], body: "loop(x) + 1" } }), /calls itself/);
  assert.throws(() => withOwn("gap(1", own), /not closed/);
  const read = readFunction("gap(r) = 2 * r * tan(pi / count)");
  assert.deepEqual(read, { name: "gap", fn: own.gap });
  assert.equal(writtenFunction(read.name, read.fn), "gap(r) = 2 * r * tan(pi / count)");
  assert.throws(() => readFunction("sin(x) = x"), /already a name/);
  assert.throws(() => readFunction("nothing"), /name\(x\) = formula/);
});

test("a shape's property is a number or a formula of which copy it is, by words, of its other values and of the group's functions", () => {
  let root = withControl("row", ROW, EACH, "length", "10 + gap(index) * count", LIBRARY)!;
  root = withControl("row", root, EACH, "width", "length / 10", LIBRARY)!;
  root = withControl("row", root, EACH, "angle", "position * 360", LIBRARY)!;
  root = { ...root, functions: { gap: { params: ["r"], body: "2 * r" } } };
  assert.equal(controlWritten("row", root, EACH, "length", LIBRARY), "10 + gap(index) * count");
  assert.equal(controlWritten("row", ROW, EACH, "length", LIBRARY), 30);
  assert.equal(controlWritten("row", root, EACH, "alpha", LIBRARY), undefined);
  const values = made(root);
  assert.deepEqual(values("length"), [10, 18, 26, 34]);
  assert.deepEqual(values("width"), [1, 1.8, 2.6, 3.4]);
  assert.deepEqual(values("angle"), [0, 90, 180, 270]);
  // Back to a number, it is one number for them all.
  assert.deepEqual(made(withControl("row", root, EACH, "length", 44, LIBRARY)!)("length"), [44, 44, 44, 44]);
  // A value it does not say is read as the kind has it; one that reads itself is refused, as is a name nothing has.
  assert.deepEqual(made(withControl("row", ROW, EACH, "length", "width * 10", LIBRARY)!)("length"), [20, 20, 20, 20]);
  assert.throws(() => made(withControl("row", withControl("row", ROW, EACH, "length", "width + 1", LIBRARY)!, EACH, "width", "length + 1", LIBRARY)!), /reads itself/);
  assert.throws(() => made(withControl("row", ROW, EACH, "length", "nothing * 2", LIBRARY)!), /not known here/);
});

test("a layout's knob as a formula calls the group's functions and reads its other knobs", () => {
  const root = { count: 3, functions: { twice: { params: ["x"], body: "2 * x" } }, steps: [{ use: "ring", knobs: { radius: "twice(10) + start", start: 0.25 } }], each: { petal: { kind: "line", properties: { length: 30 } } } } as never;
  const world = createScene({ inputs: {}, entities: { e: { definition: { ...base, arrangements: { row: root } } as unknown as EntityDefinition, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY);
  const { x, y } = world.entities.e!.definition.components!["row 1 petal"]!.properties as unknown as Record<string, { rest: number }>;
  assert.equal(Math.round(Math.hypot(x!.rest, y!.rest) * 100) / 100, 20.25);
  assert.throws(() => createScene({ inputs: {}, entities: { e: { definition: { ...base, arrangements: { row: { count: 3, steps: [{ use: "ring", knobs: { radius: "start", start: "radius" } }], each: {} } } } as unknown as EntityDefinition, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY), /reads itself/);
});

test("previous and next read a neighbour's value as it is written there, round and round, and only where there is one", () => {
  const widths = (properties: Record<string, unknown>) => made({ ...(ROW as object), each: { petal: { kind: "line", properties } } } as never)("width");
  assert.deepEqual(widths({ length: "10 * (index + 1)", width: "previous.length / 10" }), [4, 1, 2, 3]);
  assert.deepEqual(widths({ length: "10 * (index + 1)", width: "next.length + previous.length" }), [60, 40, 60, 40]);
  assert.deepEqual(widths({ length: 30, width: "previous.length" }), [30, 30, 30, 30]);
  assert.throws(() => widths({ length: 30, width: "previous.radius" }), /a line has no "radius"/);
  assert.throws(() => widths({ length: "previous.length + 1", width: 2 }), /itself reads a neighbour/);
  const alone = { ...base, arrangements: { one: { kind: "line", properties: { length: 30, width: "previous.length" } } } } as unknown as EntityDefinition;
  assert.throws(() => createScene({ inputs: {}, entities: { e: { definition: alone, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY), /not one of several copies/);
});

test("a neighbour's value is read as it moves, where something moves it on the copies", () => {
  const scene = (width: string, racks: string[]) => {
    const definition = {
      ...base,
      arrangements: { ring: { count: 4, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { bar: { kind: "line", properties: { length: "10 * (index + 1)", width } } } } },
      racks: { grow: { behaviour: "follows", on: "ring › bar (each)", in: { value: "level" }, moves: [{ to: "ring › bar (each).length", from: "amount", scale: 100 }] } },
    } as unknown as EntityDefinition;
    return createScene({ inputs: { level: { shape: "level" } } as never, entities: { e: { definition, racks, position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY);
  };
  const widths = (world: ReturnType<typeof scene>) => [1, 2, 3, 4].map((i) => +world.entities.e!.state.values[`ring ${i} bar.width`]!.toFixed(2));
  for (const [width, rest, moved] of [["previous.length", [40, 10, 20, 30], [90, 60, 70, 80]], ["2 + previous.length / 10", [6, 3, 4, 5], [11, 8, 9, 10]]] as const) {
    const world = scene(width, ["grow"]);
    assert.deepEqual(widths(world), rest);
    for (let i = 0; i < 30; i++) stepScene(world, [{ input: "level", value: 0.5 }], 1 / 120);
    assert.deepEqual(widths(world), moved);
  }
  // Nothing moving it, it is a number worked out once: no link is made for it.
  const still = { ...base, arrangements: { ring: { count: 4, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { bar: { kind: "line", properties: { length: "10 * (index + 1)", width: "previous.length" } } } } } } as unknown as EntityDefinition;
  const world = createScene({ inputs: {}, entities: { e: { definition: still, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY);
  assert.equal(world.entities.e!.definition.links.filter((link) => link.to.endsWith(".width")).length, 0);
});

test("nearest reads the copies closest by, evened out where several are as close, and only the outermost group's", () => {
  const read = (steps: unknown, count: number) => {
    const world = createScene({ inputs: {}, entities: { e: { definition: { ...base, arrangements: { row: { count, steps, each: { petal: { kind: "line", properties: { length: "index", width: "nearest.length" } } } } } } as unknown as EntityDefinition, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY);
    return Array.from({ length: count }, (_, i) => (world.entities.e!.definition.components![`row ${i + 1} petal`]!.properties!.width as { rest: number }).rest);
  };

  // Round a ring, the two beside it; along a row that spreads out, the one before.
  assert.deepEqual(read([{ use: "ring", knobs: { radius: 80 } }], 5), [2.5, 1, 2, 3, 1.5]);
  assert.deepEqual(read([{ set: { x: "index * index * 10" } }], 5), [1, 0, 1, 2, 3]);
  const nested = { ...base, arrangements: { g: { count: 3, steps: [{ use: "ring" }], each: { inner: { count: 2, steps: [{ use: "ring", knobs: { radius: 10 } }], each: { bar: { kind: "line", properties: { length: 3, width: "nearest.length" } } } } } } } } as unknown as EntityDefinition;
  assert.throws(() => createScene({ inputs: {}, entities: { e: { definition: nested, racks: [], position: { x: 0, y: 0 } } }, routes: [] }, LIBRARY), /only the copies of the outermost group/);
});
