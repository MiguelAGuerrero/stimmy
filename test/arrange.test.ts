// Formulas, arrangements and library entries (docs/components-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTRIES, LIBRARY } from "../src/library/index.ts";
import { arrange, ARRANGEMENT_BUDGET, createScene, evaluate, expandRepeats, hash, instantiate, layout, namesIn, parseFormula, type EntityDefinition } from "../src/scene/index.ts";
import { GARDEN } from "../web/scenes/garden.ts";

const near = (a: number, b: number, why = "") => assert.ok(Math.abs(a - b) < 1e-9, `${why} ${a} ≠ ${b}`);
const rest = (use: { properties?: Readonly<Record<string, { rest?: number }>> }, key: string) => use.properties?.[key]?.rest;

test("a formula: precedence, the power to the right, a leading minus below it, and calls", () => {
  near(evaluate("1 + 2 * 3", {}), 7);
  near(evaluate("2 ^ 3 ^ 2", {}), 512);
  near(evaluate("-2 ^ 2", {}), -4);
  near(evaluate("(1 + 2) * 3", {}), 9);
  near(evaluate("cos(tau) + max(2, 3)", {}), 4);
  near(evaluate("parent.t * 4 + i", { "parent.t": 0.5, i: 1 }), 3);
  near(evaluate("-7 % 3", {}), 2, "a remainder is never below 0");
  near(evaluate(3, {}), 3);
});

test("a formula that cannot be read, or reads an unknown name, is refused, naming it", () => {
  assert.throws(() => parseFormula("1 +"), /"1 \+" cannot be read/);
  assert.throws(() => parseFormula("cos(1, 2)"), /takes 1 argument/);
  assert.throws(() => parseFormula("nope(1)"), /no function "nope"/);
  assert.throws(() => parseFormula("constructor(1)"), /no function/);
  assert.throws(() => evaluate("radius * 2", { i: 0 }), /reads "radius"/);
  assert.throws(() => evaluate("1 / 0", {}), /not a number/);
  assert.deepEqual(namesIn("radius * cos(t * tau) + parent.i"), ["radius", "t", "parent.i"]);
});

test("hash is a pure scatter: the same argument, the same number, between 0 and 1", () => {
  const values = Array.from({ length: 1000 }, (_, i) => hash(i));
  assert.deepEqual(values, Array.from({ length: 1000 }, (_, i) => hash(i)));
  assert.ok(values.every((v) => v >= 0 && v < 1));
  const mean = values.reduce((a, b) => a + b) / values.length;
  assert.ok(Math.abs(mean - 0.5) < 0.05, `mean ${mean}`);
});

test("an arrangement's copies read their numbers; a ring entry places them round", () => {
  const out = arrange("dots", { count: 4, steps: [{ use: "ring", knobs: { radius: 10 } }], each: { dot: { kind: "disc", properties: { radius: "1 + i" } } } }, LIBRARY);
  assert.deepEqual(Object.keys(out), ["dots 1 dot", "dots 2 dot", "dots 3 dot", "dots 4 dot"]);
  near(rest(out["dots 1 dot"]!, "x")!, 10);
  near(rest(out["dots 2 dot"]!, "y")!, 10, "a quarter turn, clockwise on the screen");
  assert.equal(rest(out["dots 3 dot"]!, "radius"), 3);
  assert.equal(out["dots 1 dot"]!.made, "dots");
});

test("an entry's knob wins over a copy's value of the same name: spiral's angle is its knob, not the copy's turn", () => {
  const out = Object.values(arrange("s", { use: "sunflower", knobs: { seeds: 20 } }, LIBRARY));
  const ys = out.map((use) => rest(use, "y")!);
  assert.ok(ys.some((y) => Math.abs(y) > 1), "seeds spread round, not along one line");
  near(rest(out[1]!, "y")!, 7.4 * Math.sqrt(1.5) * Math.sin((137.508 * Math.PI) / 180));
});

test("nested copies are placed in their parent copy's frame, turned and scaled with it, and read parent.*", () => {
  const out = arrange("a", {
    count: 2,
    steps: [{ set: { x: 100, angle: "i * 90", scale: 2 } }],
    each: { b: { count: 1, steps: [{ set: { x: 10, "fill.h": "parent.i * 100" } }], each: { c: { kind: "disc" } } } },
  }, LIBRARY);
  const second = out["a 2 b 1 c"]!;
  near(rest(second, "x")!, 100, "turned a quarter: its 10 across, twice as large, is 20 down");
  near(rest(second, "y")!, 20);
  near(rest(second, "angle")!, 90);
  near(rest(second, "scale")!, 2);
  near(rest(second, "fill.h")!, 100, "values are handed down to a shape that has the property");
});

test("an entry's knobs: defaults, the use's formulas, whole numbers rounded, kept in range; an unknown knob is refused", () => {
  const out = arrange("s", { use: "sunflower", knobs: { seeds: "20.4", grow: 99 } }, LIBRARY);
  assert.equal(Object.keys(out).length, 20);
  assert.equal(Object.keys(arrange("s", { use: "sunflower", knobs: { seeds: 3 } }, LIBRARY)).length, 12, "kept to its least, 12");
  near(rest(out["s 20 seed"]!, "scale")!, 0.5 + 2 * 1, "grow kept to its most, 2");
  assert.throws(() => arrange("s", { use: "sunflower", knobs: { petals: 3 } }, LIBRARY), /no knob "petals"/);
  assert.throws(() => arrange("s", { use: "nothing" }, LIBRARY), /no library entry is called "nothing"/);
  assert.throws(() => arrange("s", { count: 2, steps: [{ use: "flower" }], each: {} }, LIBRARY), /makes a shape, not a step/);
  assert.throws(() => arrange("s", { count: 2, each: { a: { use: "ring" } } }, LIBRARY), /makes a step/);
  assert.throws(() => arrange("s", { count: 2, steps: [{ set: { i: 3 } }], each: {} }, LIBRARY), /one of a copy's own numbers/);
  assert.throws(() => arrange("s", { count: "0.2", each: {} }, LIBRARY), /1 or more/);
});

test("an entry that uses itself is refused rather than run for ever", () => {
  const library = { ...LIBRARY, entries: { ...ENTRIES, loop: { group: "place" as const, about: "", makes: { use: "loop" } } } };
  assert.throws(() => arrange("s", { count: 1, steps: [{ use: "loop" }], each: {} }, library), /may use itself/);
});

test("no arrangement makes more than the budget", () => {
  assert.throws(() => arrange("s", { count: ARRANGEMENT_BUDGET + 1, each: { d: { kind: "disc" } } }, LIBRARY), /more than 2000/);
});

test("every composition and shape in the library expands, every place, turn and vary entry runs, and each knob default is in its range", () => {
  for (const [name, entry] of Object.entries(ENTRIES)) {
    for (const [knob, spec] of Object.entries(entry.knobs ?? {})) assert.ok(spec.default >= spec.min && spec.default <= spec.max, `${name}.${knob}`);
    const root = entry.group === "shape" || entry.group === "composition" ? { use: name } : { count: 7, steps: [{ use: name }], each: { d: { kind: "disc" } } };
    const out = arrange("x", root, LIBRARY);
    assert.ok(Object.keys(out).length > 0, name);
    for (const use of Object.values(out)) for (const [key, value] of Object.entries(use.properties ?? {})) assert.ok(Number.isFinite(value.rest), `${name}: ${key}`);
  }
});

test("a hex entry gives a honeycomb: no two copies in one place, each ring its count of cells out", () => {
  const out = Object.values(arrange("h", { count: 37, steps: [{ use: "hex", knobs: { gap: 10 } }], each: { d: { kind: "disc" } } }, LIBRARY));
  const at = out.map((u) => `${rest(u, "x")!.toFixed(3)} ${rest(u, "y")!.toFixed(3)}`);
  assert.equal(new Set(at).size, 37);
  const rings = out.map((u) => Math.round(Math.hypot(rest(u, "x")!, rest(u, "y")!) / 10 * 100) / 100);
  assert.equal(rings.filter((r) => r === 0).length, 1);
  assert.equal(rings.filter((r) => r === 1).length, 6);
});

test("an entity's arrangements are made after its own components, nested in one if asked; expanding twice, or again after a change, is the same", () => {
  const definition: EntityDefinition = {
    components: { wheel: { kind: "disc", properties: { radius: { rest: 0 } } } },
    arrangements: { petals: { count: 3, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { p: { use: "petal" } }, parent: "wheel" } },
    properties: {},
    nodes: {},
    links: [],
    exposes: { properties: [], events: {} },
  };
  const made = expandRepeats(definition, LIBRARY);
  assert.deepEqual(Object.keys(made.components!), ["wheel", "petals 1 p", "petals 2 p", "petals 3 p"]);
  assert.equal(made.components!["petals 1 p"]!.parent, "wheel");
  assert.equal(expandRepeats(made, LIBRARY), made);
  const changed = expandRepeats({ ...made, arrangements: { petals: { ...definition.arrangements!.petals!, count: 5 } } }, LIBRARY);
  assert.equal(Object.keys(changed.components!).length, 6, "made afresh, not added to");
  assert.throws(() => expandRepeats({ ...definition }), /without a registry/);
  assert.throws(() => expandRepeats({ ...definition, arrangements: { a: { count: 1, each: {}, parent: "nope" } } }, LIBRARY), /not one of the entity's own components/);
  // The wheel turns them all.
  const entity = instantiate(definition, [], LIBRARY);
  const places = layout(expandRepeats(definition, LIBRARY), { "wheel.angle": 90 }, LIBRARY);
  near(places["petals 1 p"]!.y, 20);
  assert.ok(entity.exposes.properties.length >= 0);
});

test("the Garden scene runs: its mandala and sky made from the library", () => {
  const scene = createScene(GARDEN, LIBRARY);
  const garden = scene.entities.garden!;
  const parts = Object.keys(expandRepeats(GARDEN.entities.garden.definition, LIBRARY).components!);
  assert.ok(parts.length > 150, `${parts.length}`);
  assert.ok(garden !== undefined);
});
