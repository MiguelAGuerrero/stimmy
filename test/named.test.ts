// What a scene names for itself: formulas and components of its own (src/scene/named.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { copyCentres, createScene, expandRepeats, formulaRef, ownOf, registryOf, stepScene, type LibraryEntry, type OwnFunctions, type Registry, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { unmade } from "../web/ui/compose.ts";

type Parts = { readonly formulas?: OwnFunctions; readonly components?: Readonly<Record<string, LibraryEntry>> };
const scene = (definition: object, named: Parts = {}): SceneDefinition => ({
  inputs: DEFAULT_INPUTS, ...named,
  entities: { it: { racks: Object.keys((definition as { racks?: object }).racks ?? {}), position: { x: 0, y: 0 }, definition: { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...definition } } },
}) as unknown as SceneDefinition;
const disc = (properties: object) => ({ kind: "disc", properties });
const ran = (it: SceneDefinition, steps = 5, signals: readonly Signal[] = [], library: Registry = LIBRARY) => {
  const world = createScene(it, library);
  for (let k = 0; k < steps; k++) stepScene(world, signals, 1 / 120);
  return world.entities.it!.state;
};
const radii = (it: SceneDefinition, steps?: number, signals?: readonly Signal[], library?: Registry) =>
  Object.fromEntries(Object.entries(ran(it, steps, signals, library).values).filter(([name]) => /^[^›~]*\.radius$/.test(name)).map(([name, value]) => [name.replace(".radius", ""), Math.round(value * 1000) / 1000]));
const fn = (body: string, ...params: string[]) => ({ params, body });

const FORMULAS = { big: fn("10 + step(n)", "n"), step: fn("5 * k", "k"), odd: fn("i % 2"), slow: fn("time > 0.5") };

test("a scene's formula is called in any of its groups: in a value, a step, a selector, a layout's knob and a group inside", () => {
  const groups = {
    a: { count: 2, steps: [{ set: { x: "big(i)" } }, { set: { y: 9 }, where: "big(i) > 12" }], each: { d: disc({ radius: "big(i)" }) } },
    b: { count: 2, steps: [{ use: "row", knobs: { gap: "big(1)" } }], each: { inner: { count: 2, each: { d: disc({ radius: "big(parent.i)" }) } } } },
  };
  const it = scene({ arrangements: groups }, { formulas: FORMULAS });
  assert.deepEqual(radii(it), { "a 1 d": 10, "a 2 d": 15, "b 1 inner 1 d": 10, "b 1 inner 2 d": 10, "b 2 inner 1 d": 15, "b 2 inner 2 d": 15 });
  // Its guide and its copies' places know it too.
  assert.deepEqual(copyCentres(groups.a as never, registryOf(it, LIBRARY)), [{ x: 10, y: 0 }, { x: 15, y: 9 }]);
  assert.throws(() => createScene(scene({ arrangements: groups }), LIBRARY), /no function "big"/);
});

test("a group's own function comes before the scene's of that name", () => {
  assert.deepEqual(radii(scene({ arrangements: { a: { count: 1, functions: { step: fn("1 * k", "k") }, each: { d: disc({ radius: "big(2)" }) } } } }, { formulas: FORMULAS })), { "a 1 d": 12 });
});

test("a link reads a formula, each copy its own where it reads the copy", () => {
  const follows = (name: string) => ({ behaviour: "follows", on: "a (path)", in: { value: formulaRef(name) }, moves: [{ to: "a › d (each).radius", scale: 4 }] });
  const it = (name: string) => scene({ arrangements: { a: { count: 3, each: { d: disc({ radius: 5 }) } } }, racks: { m: follows(name) } }, { formulas: FORMULAS });
  assert.deepEqual(radii(it("odd")), { "a 1 d": 5, "a 2 d": 9, "a 3 d": 5 });
  assert.deepEqual([radii(it("slow"), 5)["a 1 d"], radii(it("slow"), 90)["a 1 d"]], [5, 9]);
  // By itself, with no group in sight.
  const alone = scene({ components: { dot: { kind: "disc", properties: { radius: { rest: 5 } } } }, racks: { m: { behaviour: "follows", on: "dot", in: { value: formulaRef("slow") }, moves: [{ to: "dot.radius", scale: 4 }] } } }, { formulas: FORMULAS });
  assert.deepEqual([radii(alone, 5).dot, radii(alone, 90).dot], [5, 9]);
  assert.throws(() => createScene(it("gone"), LIBRARY), /no formula called "gone"/);
  assert.throws(() => createScene(it("big"), LIBRARY), /takes n/);
});

test("an arrow reads a formula: the whole's, a copy's own, and a neighbour's", () => {
  const chart = (when: object) => ({ states: { off: { name: "off", x: 0, y: 0 }, box: { name: "box", x: 0, y: 0 }, rest: { name: "rest", in: "box", x: 0, y: 0 }, lit: { name: "lit", in: "box", x: 0, y: 0 } }, arrows: { begins: { from: "off", to: "box", when: [{ read: "time", test: ">", at: 0.01 }] }, lights: { from: "rest", to: "lit", when: [{ test: ">", at: 0.5, ...when }] } } });
  const lit = (when: object) => {
    const { nodes } = ran(scene({ arrangements: { a: { count: 3, steps: [{ use: "row" }], each: { d: disc({ radius: 5 }) } } }, charts: { "a (path)": chart(when) } }, { formulas: FORMULAS }), 90);
    return [0, 1, 2].map((i) => nodes[ownOf("a", i, "a (path) states.lit")]!.output);
  };
  assert.deepEqual(lit({ read: formulaRef("odd") }), [0, 1, 0]);
  assert.deepEqual(lit({ read: formulaRef("odd"), of: "previous" }), [0, 0, 1]);
  assert.deepEqual(lit({ read: formulaRef("slow"), of: "group" }), [1, 1, 1]);
});

const component = (functions?: OwnFunctions): LibraryEntry => ({
  group: "component", about: "", makes: { count: 1, each: { b: { count: 2, each: { d: disc({ radius: "big(i)" }) } } } },
  racks: { m: { behaviour: "follows", on: "@ › b (path)", in: { value: formulaRef("on") }, moves: [{ to: "@ › b › d (each).radius", scale: 100 }] } },
  ...(functions === undefined ? {} : { functions }),
} as unknown as LibraryEntry);
const uses = { arrangements: { g: { count: 1, each: { p: { use: "part-1" } } } } };

test("a scene's own component is used by it alone, and reads the scene's formulas, or its own before them", () => {
  const formulas = { big: fn("20 + n", "n"), on: fn("1") };
  assert.deepEqual(radii(scene(uses, { formulas, components: { "part-1": component() } })), { "g 1 p 1 b 1 d": 120, "g 1 p 1 b 2 d": 121 });
  // What a component carries is its own: the scene's of that name are others, and its never leak out.
  const own = component({ big: fn("n", "n"), on: fn("0") });
  assert.deepEqual(radii(scene(uses, { formulas, components: { "part-1": own } })), { "g 1 p 1 b 1 d": 0, "g 1 p 1 b 2 d": 1 });
  assert.throws(() => createScene(scene({ arrangements: { ...uses.arrangements, h: { count: 1, each: { d: disc({ radius: "big(1)" }) } } } }, { components: { "part-1": own } }), LIBRARY), /no function "big"/);
  assert.throws(() => createScene(scene(uses), LIBRARY), /no library entry is called "part-1"/);
  // The scene's copy is the one it runs on, whatever the library's of that name is now.
  const library = registryOf({ components: { "part-1": component({ big: fn("1", "n"), on: fn("0") }) } }, LIBRARY);
  assert.deepEqual(radii(scene(uses, { components: { "part-1": own } }), 5, [], library), { "g 1 p 1 b 1 d": 0, "g 1 p 1 b 2 d": 1 });
});

test("a component made of a group with functions of its own works where it is used", () => {
  const entry = { group: "component", about: "", makes: { count: 1, each: { b: { count: 2, functions: { f: fn("7 + x", "x") }, each: { d: disc({ radius: "f(i)" }) } } } } } as unknown as LibraryEntry;
  assert.deepEqual(radii(scene(uses, { components: { "part-1": entry } })), { "g 1 p 1 b 1 d": 7, "g 1 p 1 b 2 d": 8 });
});

test("what is written down of it is what was written: nothing worked out stays", () => {
  const it = scene({ arrangements: { a: { count: 3, each: { d: disc({ radius: "big(i)" }) } } }, racks: { m: { behaviour: "follows", on: "a (path)", in: { value: formulaRef("slow") }, moves: [{ to: "a › d (each).radius", scale: 4 }] } } }, { formulas: FORMULAS });
  const { definition } = it.entities.it!;
  assert.deepEqual(unmade(expandRepeats(definition, registryOf(it, LIBRARY))), definition);
});
