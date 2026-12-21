// The engine's edges hold (docs/architecture-audit.md, findings 1 and 2):
// a refused edit to a copy leaves its group running, and a value that is not
// a finite number is never read in or kept in memory.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createLanes, createState, isSettled, laneOutput, referenceStep, step, stepLanes, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, replaceEntity, stepScene, type EntityDefinition } from "../src/scene/index.ts";

const tile: EntityDefinition = { properties: { size: { rest: 1 } }, exposes: { properties: ["size"], events: {} }, nodes: {}, links: [] } as unknown as EntityDefinition;

test("a refused edit to one copy leaves the group as it was, still stepping", () => {
  const scene = createScene({ entities: { tile: { definition: tile, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "ring", count: 3, radius: 10 } } } } as never, LIBRARY);
  stepScene(scene, [], 1 / 120);
  const before = { group: scene.groups.tile, copies: { ...scene.copies } };
  const bad = { ...tile, nodes: { osc: { preset: "nosuch" } } } as unknown as EntityDefinition;
  assert.throws(() => replaceEntity(scene, "tile 2", { definition: bad }), /nosuch/);
  assert.equal(scene.groups.tile, before.group);
  assert.deepEqual(scene.copies, before.copies);
  for (let i = 0; i < 5; i++) stepScene(scene, [], 1 / 120);
  // A good edit after it still goes through.
  replaceEntity(scene, "tile 2", { definition: { ...tile, properties: { size: { rest: 2 } } } as unknown as EntityDefinition });
  stepScene(scene, [], 1 / 120);
  assert.deepEqual(Object.keys(scene.groups), ["tile"]);
});

// A property limited in rate (a loop through `previous`), and an accumulator fed back through `previous`.
const limited: Patch = { properties: { r: { rest: 1, range: { min: 0, max: 10 }, maxRate: 100 } }, nodes: { n: { op: "multiply", a: "x", b: 2 } }, links: [{ from: "n", to: "r", scale: 1 }] } as unknown as Patch;
const accumulator: Patch = {
  properties: { r: { rest: 0, range: { min: -100, max: 100 } } },
  nodes: { n: { op: "multiply", a: "x", b: 1 }, p: { op: "previous", x: "acc" }, acc: { op: "add", a: "p", b: "n" }, big: { op: "multiply", a: "x", b: 1e308 }, huge: { op: "multiply", a: "big", b: 10 }, held: { op: "latch", when: 1, value: "huge" } },
  links: [{ from: "acc", to: "r", scale: 1 }],
} as unknown as Patch;

for (const [name, run] of [["step", step], ["referenceStep", referenceStep]] as const) {
  test(`${name}: a NaN or Infinity input reads as 0, and memory keeps its last finite value`, () => {
    const s = createState(limited);
    for (const bad of [NaN, Infinity, -Infinity]) assert.ok(Number.isFinite(run(limited, s, { x: bad }, 1 / 120).r!));
    for (let i = 0; i < 200; i++) run(limited, s, { x: 1 }, 1 / 120);
    assert.equal(s.values.r, 3, "its rest, 1, and the link's 2");
    assert.ok(isSettled(s));

    const a = createState(accumulator);
    run(accumulator, a, { x: 1e-300 }, 1 / 120);
    const kept = a.nodes.held!.output;
    assert.ok(kept > 0 && Number.isFinite(kept));
    // x = 1 overflows to Infinity inside the patch: the latch keeps what it had.
    run(accumulator, a, { x: 1 }, 1 / 120);
    assert.equal(a.nodes.held!.output, kept, "a latch keeps its last finite value");
    run(accumulator, a, { x: NaN }, 1 / 120);
    assert.equal(a.values.r, 1 + 1e-300, "the NaN read as 0");
  });
}

test("lanes: a non-finite input in one lane leaves memory finite there, and the other lanes untouched", () => {
  const lanes = createLanes([accumulator, accumulator], [createState(accumulator), createState(accumulator)]);
  const x = lanes.inputs.x!;
  x[0] = 1e-300; x[1] = 1;
  stepLanes(lanes, 1 / 120);
  const kept = laneOutput(lanes, "held", 0);
  // Lane 0 overflows inside the patch; NaN written straight into its column (the scene never does).
  x[0] = 1e10; x[1] = 1;
  stepLanes(lanes, 1 / 120);
  assert.equal(laneOutput(lanes, "held", 0), kept);
  x[0] = NaN;
  stepLanes(lanes, 1 / 120);
  x[0] = 1; x[1] = 1;
  stepLanes(lanes, 1 / 120);
  stepLanes(lanes, 1 / 120);
  assert.ok(kept > 0);
  assert.ok(Number.isFinite(laneOutput(lanes, "acc", 0)), "the accumulator recovers");
  assert.equal(laneOutput(lanes, "acc", 1), 5);
});

test("a scene: a NaN signal is not heard, and does not spoil another merged with it", () => {
  const hears: EntityDefinition = {
    properties: { size: { rest: 0, range: { min: 0, max: 10 } } },
    exposes: { properties: ["size"], events: {}, parameters: { level: { min: 0, max: 10 } } },
    nodes: { n: { op: "multiply", a: "level", b: 1 } },
    links: [{ from: "n", to: "size", scale: 1 }],
  } as unknown as EntityDefinition;
  const scene = createScene({ entities: { one: { definition: hears, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
  stepScene(scene, [{ input: "level", value: NaN }, { input: "level", value: 3 }], 1 / 120);
  assert.equal(scene.entities.one!.state.values.size, 3);
});
