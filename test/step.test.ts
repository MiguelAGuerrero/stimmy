import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";
import { createState, step, MAX_TASKS_PER_LINK } from "../src/step.ts";

const near = (actual: number | undefined, expected: number) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

/** Step `count` times and return the value of `name` after each step. */
function run(patch: Patch, state: ReturnType<typeof createState>, inputs: Record<string, number>, dt: number, count: number, name: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(step(patch, state, inputs, dt)[name]!);
  return out;
}

const eased: Patch = {
  properties: { radius: { rest: 1 } },
  links: [{ from: "press", to: "radius", scale: 1, transition: { duration: 1, curve: "linear" } }],
};

test("with no transitions and no rate limit, step gives what resolve gives", () => {
  const patch: Patch = {
    properties: { radius: { rest: 1, range: { min: 0, max: 2 } }, glow: { rest: 0 } },
    links: [{ from: "a", to: "radius", scale: 0.5 }, { from: "a", to: "glow", scale: 1 }, { from: "b", to: "radius", scale: 3 }],
  };
  const state = createState(patch);
  const cases: Record<string, number>[] = [{}, { a: 1 }, { a: 1, b: 1 }, { b: -2 }];
  for (const inputs of cases) {
    assert.deepEqual({ ...step(patch, state, inputs, 0.016) }, resolve(patch, inputs));
  }
});

test("a change arrives over the link's duration and then stays", () => {
  const state = createState(eased);
  const values = run(eased, state, { press: 1 }, 0.25, 6, "radius");
  [1.25, 1.5, 1.75, 2, 2, 2].forEach((expected, i) => near(values[i], expected));
  assert.equal(state.links[0]!.tasks.length, 0);
});

test("the curve shapes the path but not the destination", () => {
  const patch: Patch = { ...eased, links: [{ ...eased.links[0]!, transition: { duration: 1, curve: "easeOut" } }] };
  const state = createState(patch);
  const values = run(patch, state, { press: 1 }, 0.5, 2, "radius");
  near(values[0], 1.875);
  near(values[1], 2);
});

test("releasing mid-transition turns around without a jump and returns to rest", () => {
  const state = createState(eased);
  const up = run(eased, state, { press: 1 }, 0.1, 5, "radius");
  near(up[4], 1.5);
  const down = run(eased, state, { press: 0 }, 0.1, 12, "radius");
  // The rising task still adds 0.1 a step while the falling one removes 0.1.
  near(down[0], 1.5);
  near(down[4], 1.5);
  // Once the rising task has finished, only the falling one is left.
  near(down[5], 1.4);
  near(down[9], 1);
  near(down[11], 1);
  const all = [...up, ...down];
  for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i]! - all[i - 1]!) <= 0.1 + 1e-9);
});

test("overlapping tasks always end exactly at the target", () => {
  const state = createState(eased);
  for (const press of [0.3, 0.9, 0.1, 0.7, 0.2]) step(eased, state, { press }, 0.05);
  const values = run(eased, state, { press: 0.2 }, 0.05, 40, "radius");
  assert.equal(values.at(-1), resolve(eased, { press: 0.2 }).radius);
});

test("the range is applied after the tasks are added", () => {
  const patch: Patch = { properties: { radius: { rest: 1, range: { min: 0, max: 1.5 } } }, links: eased.links };
  const values = run(patch, createState(patch), { press: 1 }, 0.25, 4, "radius");
  [1.25, 1.5, 1.5, 1.5].forEach((expected, i) => near(values[i], expected));
});

test("a property never moves faster than its maximum rate, and catches up", () => {
  const patch: Patch = {
    properties: { glow: { rest: 0, maxRate: 2 } },
    links: [{ from: "loudness", to: "glow", scale: 1 }],
  };
  const state = createState(patch);
  const values = run(patch, state, { loudness: 1 }, 0.1, 7, "glow");
  [0.2, 0.4, 0.6, 0.8, 1, 1, 1].forEach((expected, i) => near(values[i], expected));
  near(state.wanted.glow, 1);
});

test("the maximum rate wins over a faster link transition", () => {
  const patch: Patch = {
    properties: { radius: { rest: 0, maxRate: 1 } },
    links: [{ from: "press", to: "radius", scale: 1, transition: { duration: 0.2, curve: "linear" } }],
  };
  const state = createState(patch);
  const values = run(patch, state, { press: 1 }, 0.1, 10, "radius");
  near(values[1], 0.2);
  near(state.wanted.radius, 1);
  near(values[9], 1);
});

test("a link keeps at most a fixed number of tasks", () => {
  const state = createState(eased);
  for (let i = 0; i < 100; i++) step(eased, state, { press: i % 2 }, 0.001);
  assert.equal(state.links[0]!.tasks.length, MAX_TASKS_PER_LINK);
  const values = run(eased, state, { press: 1 }, 0.1, 12, "radius");
  near(values.at(-1), 2);
});

test("the same sequence of steps gives the same values", () => {
  const sequence = [0, 1, 1, 0.5, 0, 0, 1, 0];
  const once = (): number[] => {
    const state = createState(eased);
    return sequence.map((press) => step(eased, state, { press }, 0.07).radius!);
  };
  assert.deepEqual(once(), once());
});

test("createState rejects a link to an unknown property", () => {
  const patch: Patch = { properties: {}, links: [{ from: "a", to: "missing", scale: 1 }] };
  assert.throws(() => createState(patch), /unknown property "missing"/);
});
