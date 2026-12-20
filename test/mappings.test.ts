// Mappings (docs/mappings-plan.md): one of the scene's inputs straight to
// properties, each over its own range, in a mode; a mapping sets a
// property's base, and links and behaviours act on top.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { buildRack, createScene, stepScene, type EntityDefinition, type MappingUse, type SceneDefinition } from "../src/scene/index.ts";

const DT = 1 / 120;

test("a set link replaces the rest; adds act on top; the last set wins", () => {
  const patch: Patch = {
    properties: { size: { rest: 80 } },
    links: [
      { from: "a", to: "size", scale: 50, blend: "set", offset: 100 },
      { from: "b", to: "size", scale: 10 },
    ],
  };
  const state = createState(patch);
  step(patch, state, { a: 0.5, b: 1 }, DT);
  assert.equal(state.values.size, 135);
  const two: Patch = { ...patch, links: [...patch.links, { from: "c", to: "size", scale: 0, blend: "set", offset: 20 }] };
  const other = createState(two);
  step(two, other, { a: 0.5, b: 1, c: 0 }, DT);
  assert.equal(other.values.size, 30);
  assert.throws(() => step({ ...patch, links: [{ from: "a", to: "size", scale: 1, offset: 3 }] }, createState(patch), {}, DT), /only a set has an offset/);
});

/** A mapping alone on two properties: what each is after stepping the inputs given, one per step. */
function run(use: MappingUse, inputs: readonly number[]): { size: number; hue: number }[] {
  const rack = buildRack(use, LIBRARY, "map");
  const patch: Patch = { properties: { size: { rest: 85 }, hue: { rest: 258 } }, nodes: rack.nodes, links: rack.links };
  const state = createState(patch);
  return inputs.map((x) => {
    step(patch, state, { [use.map]: x }, DT);
    return { size: state.values.size!, hue: state.values.hue! };
  });
}

const BOTH = [{ to: "size", from: 85, at: 140 }, { to: "hue", from: 258, at: 385 }];

test("set: a level moves both targets across their ranges at once, and back when it stops", () => {
  const [half, full, stopped] = run({ map: "build-up", shape: "level", targets: BOTH }, [0.5, 1, 0]);
  assert.equal(half!.size, 112.5);
  assert.equal(half!.hue, 321.5);
  assert.equal(full!.size, 140);
  assert.equal(stopped!.size, 85);
});

test("set: a moment puts its targets at its strength's place, where they stay", () => {
  const out = run({ map: "hit", shape: "moment", targets: BOTH }, [0, 0.6, 0, 0, 0.2, 0]);
  assert.deepEqual(out.map((o) => +o.size.toFixed(2)), [85, 118, 118, 118, 96, 96]);
});

test("nudge: each moment steps by its amount, held to the range", () => {
  const out = run({ map: "hit", shape: "moment", mode: "nudge", amount: 0.4, targets: BOTH }, [1, 0, 1, 0, 1, 0]);
  assert.deepEqual(out.map((o) => +o.size.toFixed(2)), [107, 107, 129, 129, 140, 140]);
});

test("toggle: each press flips between the ends", () => {
  const out = run({ map: "note", shape: "span", mode: "toggle", targets: BOTH }, [1, 1, 0, 1, 0, 0]);
  assert.deepEqual(out.map((o) => o.size), [140, 140, 140, 85, 85, 85]);
});

test("hold: a span holds the end while on; a moment holds, then comes back over the glide", () => {
  assert.deepEqual(run({ map: "note", shape: "span", mode: "hold", targets: BOTH }, [0, 1, 1, 0]).map((o) => o.size), [85, 140, 140, 85]);
  const moment = run({ map: "hit", shape: "moment", mode: "hold", glide: 0.25, targets: BOTH }, [1, ...Array(59).fill(0)]);
  assert.equal(moment[0]!.size, 140);
  assert.equal(moment[25]!.size, 140);
  assert.ok(moment[45]!.size > 85 && moment[45]!.size < 140);
  assert.equal(moment[59]!.size, 85);
});

test("glide eases a target to its new value", () => {
  const out = run({ map: "build-up", glide: 0.1, targets: BOTH }, Array(30).fill(1));
  assert.ok(out[0]!.size < 100);
  assert.ok(out[6]!.size > out[0]!.size && out[6]!.size < 140);
  assert.ok(Math.abs(out[29]!.size - 140) < 0.5);
});

test("in a scene: an assigned mapping hears its input, broadcast; unassigned, it does not", () => {
  const definition: EntityDefinition = {
    properties: {},
    components: { disc: { kind: "disc" } },
    exposes: { properties: [], events: {} },
    nodes: {},
    links: [],
    racks: { rise: { map: "build-up", shape: "level", targets: [{ to: "disc.radius", from: 85, at: 140 }] } },
  };
  const scene: SceneDefinition = {
    inputs: { "build-up": { shape: "level" } },
    entities: { on: { definition, racks: ["rise"], position: { x: 0, y: 0 } }, off: { definition, racks: [], position: { x: 0, y: 0 } } },
  };
  const world = createScene(scene, LIBRARY);
  assert.ok(world.entities.on!.hears.includes("build-up"));
  assert.ok(!world.entities.off!.hears.includes("build-up"));
  stepScene(world, [{ input: "build-up", value: 0.62 }], DT);
  assert.equal(+world.entities.on!.state.values["disc.radius"]!.toFixed(2), 119.1);
  const rest = world.entities.off!.state.values["disc.radius"]!;
  assert.notEqual(rest, 119.1);
});
