// A ribbon (step 363): its height and thickness as formulas along it, at a few points; and the box a long thin shape is drawn in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, RIBBON_POINTS } from "../src/library/index.ts";
import { arrange, createScene, exposedInto, stepScene, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { CORNER_ROW, packFrame, packShadow, ROW, SHAPES } from "../web/render/shapes.ts";
import { across, formulaAt, namesAt, refusal } from "../web/ui/formula-edits.ts";
import { expandRepeats, withValues, type Made } from "../src/scene/index.ts";
import { shapeOf } from "../web/ui/components.ts";

const near = (a: number, b: number, by = 0.001) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const bands = (properties: Record<string, number | string>, functions = {}): ArrangementRoot => ({ count: 3, functions, each: { band: { kind: "ribbon", properties } } }) as ArrangementRoot;
const restOf = (made: ReturnType<typeof arrange>, name: string, key: string) => (made[name]!.properties![key] as { rest: number } | undefined)?.rest;

test("a formula of `along` is worked out at each point, a copy's own numbers and the group's functions with it; without it, it is one number", () => {
  const made = arrange("g", bands({ rise: "hill(10) + index", width: "20 * along" }, { hill: { params: ["h"], body: "h * along" } }), LIBRARY);
  near(restOf(made, "g 2 band", "rise1")!, 1);
  near(restOf(made, "g 2 band", `rise${RIBBON_POINTS.rise}`)!, 11);
  near(restOf(made, "g 1 band", `width${RIBBON_POINTS.width}`)!, 20);
  assert.equal(restOf(made, "g 1 band", "width"), 0, "its own thickness is only what is added to all");
  const level = arrange("g", bands({ rise: "5 * index" }), LIBRARY);
  assert.equal(restOf(level, "g 3 band", "rise"), 10);
  assert.equal(restOf(level, "g 3 band", "rise1"), undefined);
  assert.throws(() => arrange("g", bands({ radius: "along * 5" }), LIBRARY), /along/, "nothing else runs along it");
});

test("a curve that reads the time moves; a scene of still ones rests", () => {
  const world = (rise: string) => createScene({ inputs: DEFAULT_INPUTS, entities: { it: { racks: [], position: { x: 0, y: 0 }, definition: { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: bands({ rise }) } } as unknown as EntityDefinition } } }, LIBRARY);
  const moving = world("10 * sin(along + time)");
  for (let k = 0; k < 120; k++) stepScene(moving, [], 1 / 120);
  near((exposedInto(moving, "it", {}) as Record<string, number>)["g 1 band.rise1"]!, 10 * Math.sin(1), 0.2);
  assert.equal(Object.keys(world("10 * sin(along)").entities.it!.entity.patch.nodes ?? {}).length, 0);
});

test("along is offered for its height and thickness and nothing else, and its view is the curve", () => {
  const definition = { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: bands({}) } } as unknown as EntityDefinition;
  const all = expandRepeats(definition, LIBRARY);
  const at = formulaAt(all, "g › band (each).rise", LIBRARY)!;
  assert.equal(namesAt(at)[0]!.name, "along");
  assert.equal(refusal(at, "3 * along", LIBRARY), undefined);
  const curve = across(at, "3 * along", LIBRARY);
  assert.deepEqual([curve.length, curve[0], curve.at(-1)], [RIBBON_POINTS.rise, 0, 3]);
  assert.equal(across(at, "index", LIBRARY).length, 3);
  assert.ok(namesAt(formulaAt(all, "g › band (each).radius", LIBRARY)!).every(({ name }) => name !== "along" && !/^rise\d/.test(name)));
});

const LOOK = { "fill.l": 0.5, "fill.c": 0.1, "fill.h": 10, alpha: 1 };
const points = (name: string, n: number, at: (k: number) => number) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`${name}${k + 1}`, at(k)]));

test("its points are written y up, each curve going on past its ends, its own height and thickness added to all", () => {
  const values = { ...LOOK, radius: 50, rise: 2, width: 4, ...points("rise", RIBBON_POINTS.rise, (k) => k), ...points("width", RIBBON_POINTS.width, () => 1) };
  const out = new Float32Array(CORNER_ROW);
  SHAPES.ribbon!.corners!(values, out, 0);
  assert.deepEqual([...out], [...Array.from({ length: RIBBON_POINTS.rise + 2 }, (_, k) => -(1 + k)), ...Array.from({ length: RIBBON_POINTS.width + 2 }, () => 5)]);
  assert.equal(RIBBON_POINTS.rise + RIBBON_POINTS.width + 4, CORNER_ROW, "as many as a row's corners hold");
});

test("a long thin shape is drawn in a box as thin as it is, a round one in its square, its shadow's blur a margin all round", () => {
  const box = (kind: string, values: Record<string, number>, shadow = false) => {
    const out = new Float32Array(ROW);
    SHAPES[kind]!.pack({ ...LOOK, ...values }, 0, 0, out, 0);
    if (shadow) packShadow({ ...LOOK, ...values }, out, 0);
    packFrame(values, out, 0);
    const [extent, tall] = [out[2]!, out[19]!];
    return [extent * Math.min(1, 1 / tall), extent * Math.min(1, tall)] as const;
  };
  const same = (a: readonly number[], b: readonly number[]) => a.forEach((v, k) => near(v, b[k]!, 0.01));
  same(box("disc", { radius: 10 }), [12, 12]);
  same(box("disc", { radius: 10, stretch: 4 }), [42, 12]);
  same(box("disc", { radius: 10, stretch: 0.2 }), [4, 12]);
  same(box("disc", { radius: 10, stretch: 4, shadowX: 0, shadowY: 0, shadowBlur: 6, shadowAmount: 1, "shadow.l": 0, "shadow.c": 0, "shadow.h": 0 }, true), [48, 18]);
  same(box("line", { length: 200, width: 2 }), [100 + 49, 49]);
  same(box("ring", { radius: 10, stretch: 2 }), [140, 140]);
  const flat = { radius: 100, rise: -20, width: 0, ...points("rise", RIBBON_POINTS.rise, () => 0), ...points("width", RIBBON_POINTS.width, () => 8) };
  same(box("ribbon", flat), [102, 27]);
});

test("a library shape written out (its colour picked) is the shape it was: what runs along it keeps its size", () => {
  for (const use of ["strand", "ribbon", "solid ring", "rectangle", "sharp star", "petal"]) {
    const held = { use, knobs: { size: 40 } };
    const of = shapeOf(held, LIBRARY)!;
    const numbers = (made: Made) => Object.fromEntries(Object.entries(arrange("g", { count: 1, each: { it: made } } as ArrangementRoot, LIBRARY)["g 1 it"]!.properties!).map(([key, one]) => [key, (one as { rest: number }).rest]));
    const [was, now] = [numbers(held), numbers({ ...of.shape, properties: { ...of.shape.properties, "fill.h": 200 } })];
    for (const key of Object.keys(was)) if (key !== "fill.h") near(now[key]!, was[key]!, 0.01);
  }
  assert.equal(shapeOf({ use: "strand", knobs: { size: 40 } }, LIBRARY)!.shape.properties!.rise, "40 * 0.2 * sin(pi * along)");
});

test("names written out as what they are: only whole names, never what is called or what is read off another", () => {
  assert.equal(withValues("size * sizes + tap.size + size(2) - along", { size: -3, along: 0.5 }), "(-3) * sizes + tap.size + size(2) - 0.5");
});
