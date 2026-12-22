import { test } from "node:test";
import assert from "node:assert/strict";
import { compose, instantiate } from "../src/scene/index.ts";
import { breathing, LIBRARY } from "../src/library/index.ts";
import type { Patch } from "../src/core/index.ts";
import { carryState, createState, step } from "../src/core/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { everyNode } from "./every-node.ts";

const circleWith = (names: readonly string[]) => instantiate(CIRCLE, names, LIBRARY);

const base: Patch = {
  properties: { radius: { rest: 80 } },
  nodes: { clock: { op: "age", reset: 0 } },
  links: [],
};

test("compose adds a rack's nodes and links to the entity", () => {
  const { patch } = compose(base, [breathing("breath", { period: 2, drives: { radius: 10 } })]);
  assert.ok("clock" in (patch.nodes ?? {}) && "breath" in (patch.nodes ?? {}));
  assert.deepEqual(patch.links, [{ from: "breath", to: "radius", scale: 10 }]);
});

test("compose refuses a name already in the entity", () => {
  assert.throws(() => compose(base, [{ nodes: { clock: { op: "constant", value: 1 } }, links: [] }]), /"clock" is already/);
  assert.throws(() => compose(base, [{ nodes: { radius: { op: "constant", value: 1 } }, links: [] }]), /"radius" is already/);
});

test("breathing moves what it drives between rest and rest plus its amount, once a period", () => {
  const { patch } = compose(base, [breathing("breath", { period: 2, drives: { radius: 10 } })]);
  const state = createState(patch);
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < 400; i++) {
    const r = step(patch, state, {}, 0.01).radius!;
    low = Math.min(low, r);
    high = Math.max(high, r);
  }
  assert.ok(Math.abs(low - 80) < 0.01 && Math.abs(high - 90) < 0.01, `${low} to ${high}`);
});

test("carryState keeps the memory of unchanged nodes, starts new ones and drops removed ones", () => {
  const { patch: before } = compose(base, [breathing("breath", { period: 2, drives: { radius: 10 } })]);
  const state = createState(before);
  for (let i = 0; i < 50; i++) step(before, state, {}, 0.01);
  const after: Patch = { ...base, nodes: { ...base.nodes, fresh: { op: "age", reset: 0 } } };
  const copy = JSON.stringify(state);
  const next = carryState(before, state, after);
  assert.equal(JSON.stringify(state), copy, "the old state is not changed");
  assert.ok(Math.abs(next.time - 0.5) < 1e-9);
  assert.ok(Math.abs(next.nodes.clock!.output - 0.5) < 1e-9, "the clock keeps counting from where it was");
  assert.equal(next.nodes.fresh!.output, 0);
  assert.ok(!("breath" in next.nodes) && !("breath.clock" in next.nodes));
  assert.deepEqual(JSON.parse(JSON.stringify(next)), next);
});

test("carryState gives the new state memory of its own, whatever a node keeps", () => {
  const patch = everyNode();
  const state = createState(patch);
  const press = (i: number) => ({ press: Math.floor(i / 20) % 2 });
  for (let i = 0; i < 100; i++) step(patch, state, press(i), 0.01);
  const kept = JSON.stringify(state.nodes);
  const next = carryState(patch, state, { ...patch });
  assert.equal(JSON.stringify(next.nodes), kept);
  for (let i = 100; i < 200; i++) step(patch, next, press(i), 0.01);
  assert.notEqual(JSON.stringify(next.nodes), kept);
  assert.equal(JSON.stringify(state.nodes), kept, "running on does not reach back into the old state");
});

test("carryState starts afresh a node whose definition changed", () => {
  const state = createState(base);
  for (let i = 0; i < 50; i++) step(base, state, {}, 0.01);
  const changed: Patch = { ...base, nodes: { clock: { op: "age", reset: 0, limit: 10 } } };
  assert.equal(carryState(base, state, changed).nodes.clock!.output, 10);
});

/** Four hits 0.5 s apart, as the circle sees them. */
function tapFour(patch: Patch, state: ReturnType<typeof createState>) {
  for (let t = 0; t < 4; t++) {
    step(patch, state, { beat: 1 }, 0.01);
    for (let i = 0; i < 49; i++) step(patch, state, { beat: 0 }, 0.01);
  }
}

test("the circle runs with any choice of its racks", () => {
  for (const names of [[], ["breathing"], ["excitement"], ["breathing", "excitement"]] as const) {
    const patch = circleWith(names).patch;
    const state = createState(patch);
    tapFour(patch, state);
    assert.equal("excitement.amount" in state.nodes, names.includes("excitement" as never));
    assert.equal("breathing.amount" in state.nodes, names.includes("breathing" as never));
  }
});

test("without breathing, the circle at rest stays still", () => {
  const patch = circleWith(["excitement"]).patch;
  const state = createState(patch);
  for (let i = 0; i < 300; i++) step(patch, state, {}, 0.01);
  assert.equal(state.values["disc.radius"], 80);
});

test("removing breathing while excited keeps the circle excited", () => {
  const both = circleWith(["breathing", "excitement"]).patch;
  let state = createState(both);
  tapFour(both, state);
  assert.equal(state.nodes["excitement.amount"]!.group!.phase, "excited");
  const calmer = circleWith(["excitement"]).patch;
  state = carryState(both, state, calmer);
  step(calmer, state, {}, 0.01);
  assert.equal(state.nodes["excitement.amount"]!.group!.phase, "excited");
});
