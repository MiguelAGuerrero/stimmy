// Who hears an input among a group's copies, and in what order (src/scene/reach.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { isSettled } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedInto, isSceneSettled, replaceEntity, stepScene, waitsOf, copyScope, type EntityDefinition, type Reach, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { unmade } from "../web/ui/compose.ts";

const EACH = "r › d (each)";

/** Five dots in a line, 100 apart, whose size a tap pulses (and a hold swells), each copy as `reach` says. */
function dots(reach: Readonly<Record<string, Reach>> | undefined, moves: readonly object[] = [{ to: `${EACH}.scale`, scale: 1, blend: "multiply" }], behaviour = "pulse", input = "hit"): EntityDefinition {
  const port = Object.keys(LIBRARY.expressions![behaviour]!.inputs)[0]!;
  return {
    components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
    arrangements: { r: { count: 5, steps: [{ use: "line", knobs: { length: 400 } }], each: { d: { use: "circle" } }, ...(reach === undefined ? {} : { reach }) } },
    racks: { bump: { behaviour, on: "r (path)", in: { [port]: input }, moves } },
  } as unknown as EntityDefinition;
}

function running(definition: EntityDefinition) {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks: ["bump"], position: { x: 0, y: 0 } } } }, LIBRARY);
  const scales = () => { const v = exposedInto(scene, "e", {}); return [1, 2, 3, 4, 5].map((i) => v[`r ${i} d.scale`]!); };
  /** The step, from 0, at which each copy first grows; -1 for never. */
  const starts = (signal: Omit<Signal, "value">, steps = 200) => {
    const at = [-1, -1, -1, -1, -1];
    for (let k = 0; k < steps; k++) {
      stepScene(scene, k === 0 ? [{ ...signal, value: 1 }] : [], 0.01);
      scales().forEach((v, i) => { if (at[i] === -1 && v > 1.001) at[i] = k; });
    }
    return at;
  };
  return { scene, scales, starts };
}

test("a reach of everyone, together, plays the copies as they play with none", () => {
  const plain = running(dots(undefined));
  const all = running(dots({ hit: {} }));
  for (let k = 0; k < 120; k++) {
    const signals = k === 10 || k === 40 ? [{ input: "hit", value: 1 }] : [];
    stepScene(plain.scene, signals, 0.01);
    stepScene(all.scene, signals, 0.01);
    plain.scales().forEach((v, i) => assert.ok(Math.abs(v - all.scales()[i]!) < 1e-9, `step ${k}, copy ${i}: ${v} ${all.scales()[i]}`));
  }
  assert.ok(isSettled(all.scene.entities.e!.state) && isSceneSettled(all.scene));
});

test("from the middle: each copy later the farther it is, over the seconds given", () => {
  const [a, b, c, d, e] = running(dots({ hit: { order: { use: "from middle" }, over: 0.4 } })).starts({ input: "hit" });
  assert.deepEqual([b! - c!, d! - c!, a! - c!, e! - c!], [20, 20, 40, 40]);
});

test("a wave: outward from where the finger lands, in the frame of the group's path", () => {
  const definition = dots({ hit: { order: { use: "touch wave" }, over: 0.8 } });
  const at = running(definition).starts({ input: "hit", to: ["e"], place: { x: -200, y: 0 } });
  assert.deepEqual(at.map((k) => k - at[0]!), [0, 20, 40, 60, 80]);
  // The path moved and turned a half: the same place on the screen is its other end.
  const { arrangements, ...rest } = definition;
  const turned = { ...rest, arrangements: { r: { ...arrangements!.r!, path: { x: 50, angle: 180 } } } } as EntityDefinition;
  const other = running(turned).starts({ input: "hit", to: ["e"], place: { x: -150, y: 0 } });
  assert.deepEqual(other.map((k) => k - other[4]!), [80, 60, 40, 20, 0]);
});

test("who: the one touched, those near, every other, the next each time, a share", () => {
  const who = (use: string, knobs: object, place: { x: number; y: number }) => running(dots({ hit: { who: { use, knobs } as never } })).starts({ input: "hit", to: ["e"], place }).map((k) => k >= 0);
  assert.deepEqual(who("touched", {}, { x: 90, y: 30 }), [false, false, false, true, false]);
  assert.deepEqual(who("near", { reach: 120 }, { x: 100, y: 0 }), [false, false, true, true, true]);
  assert.deepEqual(who("every other", {}, { x: 0, y: 0 }), [true, false, true, false, true]);
  const { starts } = running(dots({ hit: { who: { use: "next" }, order: { use: "in turn" }, over: 2 } }));
  for (let k = 0; k < 6; k++) {
    const at = starts({ input: "hit" });
    assert.deepEqual(at.map((s) => s >= 0), [0, 1, 2, 3, 4].map((i) => i === k % 5));
    assert.ok(at[k % 5]! <= 2, "a copy answering alone answers at once, whatever the order");
  }
  const copies = Array.from({ length: 200 }, (_, i) => copyScope({ x: i, y: 0 }, i, 200));
  const picked = (tap: number) => waitsOf({ who: { use: "random" } }, copies, { x: 0, y: 0, tap }, LIBRARY).map((w) => w >= 0);
  assert.ok(Math.abs(picked(0).filter(Boolean).length - 60) < 20);
  assert.notDeepEqual(picked(0), picked(1), "others each time");
});

test("a hold travels whole: each copy starts, and lets go, as late as the other", () => {
  const { scene, scales } = running(dots({ note: { order: { use: "in turn" }, over: 1 } }, undefined, "swell", "note"));
  const on = [-1, -1, -1, -1, -1];
  const peak = [0, 0, 0, 0, 0];
  const top = [0, 0, 0, 0, 0];
  for (let k = 0; k < 500; k++) {
    stepScene(scene, k < 100 ? [{ input: "note", value: 1 }] : [], 0.01);
    scales().forEach((v, i) => { if (on[i] === -1 && v > 1.0001) on[i] = k; if (v > top[i]! + 1e-9) [top[i], peak[i]] = [v, k]; });
  }
  assert.deepEqual(on.map((k) => k - on[0]!), [0, 20, 40, 60, 80]);
  assert.deepEqual(peak.map((k) => k - peak[0]!), [0, 20, 40, 60, 80]);
});

test("two fingers travel apart, and a step's knob is each copy's own: a burst", () => {
  const two = running(dots({ hit: { who: { use: "touched" } } }));
  stepScene(two.scene, [{ input: "hit", value: 1, by: "a", place: { x: -200, y: 0 } }, { input: "hit", value: 1, by: "b", place: { x: 200, y: 0 } }], 0.01);
  for (let k = 0; k < 8; k++) stepScene(two.scene, [], 0.01);
  assert.deepEqual(two.scales().map((v) => v > 1.001), [true, false, false, false, true]);
  const burst = running(dots({ hit: { order: { use: "in turn" }, over: 1 } }, [{ to: "r (path).line.length", scale: 400 }]));
  const xs = () => { const v = exposedInto(burst.scene, "e", {}); return [1, 5].map((i) => v[`r ${i} d.x`]!); };
  const before = xs();
  for (let k = 0; k < 10; k++) stepScene(burst.scene, k === 0 ? [{ input: "hit", value: 1 }] : [], 0.01);
  assert.ok(xs()[0]! < before[0]! - 20, "the first is thrown");
  assert.ok(Math.abs(xs()[1]! - before[1]!) < 1e-9, "the last not yet");
});

test("what a reach makes is made afresh and never kept; a group that loses it lets go of what was on its way", () => {
  const definition = dots({ hit: { order: { use: "in turn" }, over: 5 } });
  const made = expandRepeats(definition, LIBRARY);
  assert.ok(made.reached !== undefined);
  const kept = unmade(made);
  assert.equal(kept.reached, undefined);
  assert.deepEqual(expandRepeats(kept, LIBRARY).reached, made.reached);
  const { scene } = running(definition);
  stepScene(scene, [{ input: "hit", value: 1 }], 0.01);
  assert.ok(!isSceneSettled(scene));
  replaceEntity(scene, "e", { definition: dots(undefined) });
  for (let k = 0; k < 200; k++) stepScene(scene, [], 0.01);
  assert.ok(isSceneSettled(scene));
  assert.throws(() => expandRepeats(dots({ hit: { who: { use: "circle" } } }), LIBRARY), /neither who answers/);
});
