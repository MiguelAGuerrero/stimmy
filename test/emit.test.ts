// Emitters (docs/particles-plan.md): an arrangement whose copies are thrown, live and are thrown again.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { arrange, controlsOf, copyCentres, createScene, guideOf, stepScene, withControl, type Arrangement, type ArrangementRoot, type EntityDefinition, type Scene, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { formulaAt, refusal, roomed, withFormula } from "../web/ui/formula-edits.ts";
import { EMITTERS } from "../web/ui/compose.ts";
import { long } from "./long.ts";

const DT = 1 / 120;
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const definitionOf = (it: ArrangementRoot, more: Partial<EntityDefinition> = {}): EntityDefinition => ({ components: {}, arrangements: { it }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...more });
const sceneOf = (it: ArrangementRoot, more: Partial<EntityDefinition> = {}): Scene => {
  const definition = definitionOf(it, more);
  return createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, LIBRARY);
};
const run = (scene: Scene, seconds: number, signals: Signal[] = []) => {
  for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(scene, signals, DT);
};
const value = (scene: Scene, name: string) => scene.entities.a!.state.values[name]!;
const dot = (properties: Record<string, number | string> = {}) => ({ dot: { kind: "disc", properties } });
/** The copies in the air, each its x. */
const flying = (scene: Scene, count: number) => Array.from({ length: count }, (_, i) => `it ${i + 1} dot`).filter((name) => value(scene, `${name}.scale`) > 0).map((name) => value(scene, `${name}.x`));

test("each copy goes by how long ago it was thrown, one after another, and is thrown again when its life is over", () => {
  const scene = sceneOf({ count: 4, emits: { life: 1 }, steps: [{ set: { x: "100 * age", y: "throw" } }], each: dot({ opacity: "1 - t" }) });
  run(scene, 3);
  const xs = flying(scene, 4).sort((a, b) => a - b);
  assert.equal(xs.length, 4, "as many as its life and its count make");
  for (let k = 1; k < 4; k++) near(xs[k]! - xs[k - 1]!, 25, 1.7);
  for (let i = 1; i <= 4; i++) {
    near(value(scene, `it ${i} dot.opacity`), 1 - value(scene, `it ${i} dot.x`) / 100, 1e-6);
    assert.equal(value(scene, `it ${i} dot.y`) % 4, i - 1, "throw k is copy k % count");
  }
});

test("a rate throws so many a second, and is held to what its copies can keep in the air", () => {
  const thrown = (rate: number) => {
    const scene = sceneOf({ count: 6, emits: { life: 1, rate }, steps: [{ set: { y: "throw" } }], each: dot() });
    run(scene, 0.5);
    const from = Math.max(...Array.from({ length: 6 }, (_, i) => value(scene, `it ${i + 1} dot.y`)));
    run(scene, 4);
    return Math.max(...Array.from({ length: 6 }, (_, i) => value(scene, `it ${i + 1} dot.y`))) - from;
  };
  near(thrown(3), 12, 1);
  near(thrown(50), 24, 1);
});

test("one thrown by a tap starts empty, and throws one a tap; what is over is not seen", () => {
  const scene = sceneOf({ count: 3, emits: { life: 0.5, on: "tap" }, steps: [{ set: { x: "100 * age" } }], each: dot() });
  run(scene, 0.2);
  assert.deepEqual(flying(scene, 3), []);
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  run(scene, 0.1);
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  run(scene, 0.1);
  assert.equal(flying(scene, 3).length, 2);
  run(scene, 0.6);
  assert.deepEqual(flying(scene, 3), []);
});

test("a value read is as it is now, and `thrown` as it was when its copy was", () => {
  const scene = sceneOf({ count: 3, emits: { life: 2, on: "tap" }, steps: [], each: dot({ x: "100 * hold", y: "thrown(100 * hold)" }) });
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  run(scene, 1, [{ input: "note", value: 1 }]);
  assert.ok(value(scene, "it 1 dot.x") > 50);
  near(value(scene, "it 1 dot.y"), 0, 2);
});

test("its pace is how fast time goes for all of it: at 0 what is in the air hangs there", () => {
  const scene = sceneOf({ count: 4, emits: { life: 1, pace: "1 - (hold > 0)" }, steps: [{ set: { x: "100 * age" } }], each: dot() });
  run(scene, 1);
  stepScene(scene, [{ input: "note", value: 1 }], DT);
  stepScene(scene, [{ input: "note", value: 1 }], DT);
  const before = flying(scene, 4);
  run(scene, 1, [{ input: "note", value: 1 }]);
  assert.deepEqual(flying(scene, 4), before);
});

test("what a throw holds may be copies of its own, which read when it was thrown", () => {
  const scene = sceneOf({ count: 2, emits: { life: 1, on: "tap" }, steps: [], each: { burst: { count: 3, steps: [{ use: "ring", knobs: { radius: "100 * age" } }], each: dot({ radius: "1 + parent.throw" }) } } });
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  run(scene, 0.5);
  near(value(scene, "it 1 burst 1 dot.x"), 50, 1e-6);
  near(value(scene, "it 1 burst 1 dot.radius"), 1);
});

test("its rate, its life and its pace are properties of its path, linked as any other", () => {
  const it: ArrangementRoot = { count: 20, emits: { life: 1, rate: 2 }, steps: [{ use: "flies" }], each: dot() };
  const path = controlsOf("it", it, LIBRARY)[0]!;
  for (const [key, rest] of [["rate", 2], ["life", 1], ["pace", 1]] as const) assert.equal(path.slots.find((slot) => slot.property === key)?.kind.rest, rest);
  const scene = sceneOf(it, { racks: { pours: { behaviour: "eases", on: "it (path)", in: { to: "note" }, knobs: { time: 0.1 }, moves: [{ to: "it (path).rate", scale: 18 }] } } });
  run(scene, 2);
  assert.ok(flying(scene, 20).length <= 3);
  run(scene, 2, [{ input: "note", value: 1 }]);
  assert.ok(flying(scene, 20).length >= 18);
});

test("changing its rate or its life makes room for what they ask", () => {
  const it: ArrangementRoot = { count: 10, emits: { life: 1, rate: 10 }, steps: [{ use: "flies" }], each: dot() };
  const more = withControl("it", it, "it (path)", "rate", 20, LIBRARY) as Arrangement;
  assert.deepEqual([more.count, more.emits], [20, { life: 1, rate: 20 }]);
  assert.equal((withControl("it", more as ArrangementRoot, "it (path)", "life", 0.5, LIBRARY) as Arrangement).count, 10);
  assert.equal((withControl("it", { ...it, count: 40 }, "it (path)", "rate", 20, LIBRARY) as Arrangement).count, 40, "what was made roomier stays so");
});

test("a link on its rate is given the copies it asks for", () => {
  const it: ArrangementRoot = { count: 10, emits: { life: 1, rate: 10 }, steps: [{ use: "flies" }], each: dot() };
  const racks = { pours: { behaviour: "swell", on: "it (path)", in: { hold: "note" }, moves: [{ to: "it (path).rate", scale: 15 }] } };
  const made = roomed(definitionOf(it, { racks }), LIBRARY);
  assert.equal((made.arrangements!.it as Arrangement).count, 25);
  assert.equal(roomed(made, LIBRARY), made, "once");
});

test("a layout lays an emitter out by time, and its guide is the way they go", () => {
  const it: ArrangementRoot = { count: 12, emits: { life: 2 }, steps: [{ use: "flies", knobs: { spread: 0, uneven: 0, speed: 100 } }], each: dot() };
  const [line] = guideOf(it, LIBRARY);
  near(line!.at(-1)!.y, -100 * 2 * (11 / 12), 0.5);
  assert.equal(copyCentres(it, LIBRARY).length, 12);
  const ring = sceneOf({ count: 2, emits: { life: 4 }, steps: [{ use: "ring", knobs: { radius: 100 } }], each: dot() });
  run(ring, 1);
  const was = value(ring, "it 1 dot.x");
  run(ring, 1);
  assert.notEqual(value(ring, "it 1 dot.x"), was, "round the ring as they live");
});

test("a formula in an emitter reads age, life and throw; one that is none cannot, and an emitter's step does nothing there", () => {
  const it: ArrangementRoot = { count: 8, emits: { life: 1 }, steps: [{ use: "flies" }], each: dot({ radius: 4 }) };
  const at = (root: ArrangementRoot, property: string) => {
    const definition = definitionOf(root);
    const components = arrange("it", root, LIBRARY);
    const controls = Object.fromEntries(controlsOf("it", root, LIBRARY).map((control) => [control.component, control.use!]));
    return formulaAt({ ...definition, components: { ...components, ...controls } }, property, LIBRARY)!;
  };
  assert.ok(at(it, "it › dot (each).radius").words.includes("age"));
  assert.equal(refusal(at(it, "it › dot (each).radius"), "4 * (1 - age / life)", LIBRARY), undefined);
  assert.equal(refusal(at(it, "it (path).flies.speed"), "100 + throw", LIBRARY), undefined);
  assert.equal(refusal(at(it, "it (path).rate"), "20 * hold", LIBRARY), undefined);
  const { emits: _emits, ...still } = it;
  assert.equal(refusal(at(still, "it › dot (each).radius"), "age", LIBRARY), '"age" is not known here');
  assert.deepEqual([arrange("it", still, LIBRARY)["it 3 dot"]!.properties!.x], [{ rest: 0 }]);
});

test("every emitter offered makes a scene that runs", () => {
  for (const { label, root } of EMITTERS) {
    const scene = sceneOf(root as ArrangementRoot);
    run(scene, 1);
    stepScene(scene, [{ input: "hit", value: 1 }], DT);
    run(scene, 0.3);
    for (const [name, at] of Object.entries(scene.entities.a!.state.values)) assert.ok(Number.isFinite(at), `${label}: ${name}`);
    assert.ok(Object.keys(scene.entities.a!.state.values).some((name) => /\.scale$/.test(name) && value(scene, name) > 0), label);
  }
});

/** The entity with what its arrangement makes beside it, as the editor holds it. */
const held = (it: ArrangementRoot): EntityDefinition => ({ ...definitionOf(it), components: { ...arrange("it", it, LIBRARY), ...Object.fromEntries(controlsOf("it", it, LIBRARY).map((control) => [control.component, control.use!])) } });

long("every value of every emitter offered takes a formula, keeps it, and runs by it", () => {
  for (const { label, root } of EMITTERS) {
    const it = { ...root, count: Math.min(4, root.count as number) } as ArrangementRoot;
    const definition = held(it);
    for (const { component, slots } of controlsOf("it", it, LIBRARY)) for (const { property: key, kind } of slots) {
      const property = `${component}.${key}`;
      const at = formulaAt(definition, property, LIBRARY);
      assert.ok(at !== undefined, `${label}: ${property}`);
      const formula = `${kind.rest === 0 ? 0.01 : kind.rest} + 0.001 * swell(hold) + 0.001 * wave(time)`;
      assert.equal(refusal(at, formula, LIBRARY), undefined, `${label}: ${property}`);
      const written = withFormula(definition, at, formula, LIBRARY).arrangements!.it!;
      const after = held(written);
      assert.equal(formulaAt(after, property, LIBRARY)?.written, formula, `${label}: ${property} is found again`);
      const scene = sceneOf(written);
      run(scene, 0.1, [{ input: "note", value: 1 }]);
      for (const [name, value] of Object.entries(scene.entities.a!.state.values)) assert.ok(Number.isFinite(value), `${label}: ${property}: ${name}`);
    }
  }
});

test("what a throw holds is placed, faded and sized by formulas of its age, a library shape or a layout alike", () => {
  const faded = { path: { opacity: 1, y: 0, formulas: { opacity: { is: "1 - t", gave: 1 }, y: { is: "10 * age", gave: 0 } } } };
  const scene = sceneOf({ count: 2, emits: { life: 1, on: "tap" }, steps: [], each: { spark: { use: "circle", knobs: { size: "8 * (1 - t)" }, ...faded }, ring: { count: 2, steps: [{ use: "ring", knobs: { radius: 10 } }], each: dot(), ...faded } } });
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  run(scene, 0.5);
  near(value(scene, "it 1 spark.opacity"), 0.5, 0.01);
  near(value(scene, "it 1 spark.y"), 5, 0.1);
  near(value(scene, "it 1 spark.radius"), 4, 0.1);
  near(value(scene, "it 1 ring (pivot).opacity"), 0.5, 0.01);
  near(value(scene, "it 1 ring (pivot).y"), 5, 0.1);
});

test("where an emitter is may follow the scene, a link on it goes on from there, and a number set by hand is that number", () => {
  const it = { count: 2, emits: { life: 1 }, steps: [], each: dot(), path: { x: 0, formulas: { x: { is: "100 * time", gave: 0 } } } } as ArrangementRoot;
  const scene = sceneOf(it);
  run(scene, 0.5);
  near(value(scene, "it (path).x"), 50, 1);
  const linked = sceneOf(it, { racks: { goes: { behaviour: "eases", on: "it (path)", in: { to: "note" }, knobs: { time: 0.01 }, moves: [{ to: "it (path).x", scale: 30 }] } } });
  run(linked, 0.5, [{ input: "note", value: 1 }]);
  near(value(linked, "it (path).x"), 80, 1.5);
  const dragged = sceneOf({ ...it, path: { ...it.path, x: 7 } });
  run(dragged, 0.5);
  near(value(dragged, "it (path).x"), 7);
});

test("one is thrown each time any formula comes on: each hold, a wave, and once for a spring that settles", () => {
  const thrown = (on: string) => {
    const scene = sceneOf({ count: 9, emits: { life: 3, on }, steps: [], each: dot({ y: "throw" }) });
    for (let k = 0; k < 720; k++) stepScene(scene, k % 240 > 20 && k % 240 < 100 ? [{ input: "note", value: 1 }] : [], DT);
    return 1 + Math.max(...Array.from({ length: 9 }, (_, i) => value(scene, `it ${i + 1} dot.y`)));
  };
  assert.deepEqual(["hold", "swell(hold)", "hold > 0.5", "wave(time) > 0.5", "wave(time * 3 / life) > 0.5"].map(thrown), [3, 3, 3, 6, 6]);
});

test("a rate or a life written as a formula is given the copies the most of it asks for", () => {
  const count = (emits: object, more: object = {}) => (roomed(definitionOf({ count: 10, emits, steps: [], each: dot(), ...more } as ArrangementRoot), LIBRARY).arrangements!.it as Arrangement).count;
  assert.equal(count({ life: 2, rate: "5 + 30 * swell(hold)" }), 70);
  assert.equal(count({ life: "1 + hold", rate: 20 }), 40);
  assert.equal(count({ life: 1, rate: "clamp(tap.ago, 0, 25)" }), 25);
  assert.equal(count({ life: 1, rate: "10 * time" }), 60, "as far as its row goes, where it has no end");
  assert.equal(count({ life: 1, rate: "pours(hold)" }, { functions: { pours: { params: ["x"], body: "40 * x" } } }), 40);
  assert.equal(count({ life: 1, rate: 5 }), 10);
});
