// A value from a moment ago (docs/mockups/event-history.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { carryState, createState, isSettled, step, type Patch } from "../src/core/index.ts";

const DT = 1 / 120;
const patchOf = (seconds: number): Patch => ({ properties: {}, links: [], nodes: { x: { op: "add", a: "in", b: 0 }, late: { op: "delay", x: "x", seconds } } });

test("a delay gives what a value was that long ago, whatever the step", () => {
  for (const dt of [DT, 1 / 60, 0.05]) {
    const patch = patchOf(0.5);
    const state = createState(patch);
    for (let t = dt; t < 2; t += dt) {
      step(patch, state, { in: t }, dt);
      // Read at the end of a step, it is what the next step will read.
      if (t > 0.7) assert.ok(Math.abs(state.nodes.late!.output - (t + dt - 0.5)) < dt * 0.51 + 1e-9, `${state.nodes.late!.output} at ${t} by ${dt}`);
    }
  }
});

test("before it has gone that long it gives the first, not a 0 that never was", () => {
  const patch = patchOf(1);
  const state = createState(patch);
  step(patch, state, { in: 5 }, DT);
  step(patch, state, { in: 6 }, DT);
  assert.equal(state.nodes.late!.output, 5);
});

test("it rests once what it is late with has come through, keeps next to nothing of a still value, and saves as JSON", () => {
  const patch = patchOf(0.25);
  let state = createState(patch);
  for (let i = 0; i < 12; i++) step(patch, state, { in: 1 }, DT);
  assert.ok(isSettled(state));
  step(patch, state, { in: 2 }, DT);
  for (let i = 0; i < 20; i++) step(patch, state, { in: 2 }, DT);
  assert.ok(!isSettled(state), "the change is still to come");
  state = JSON.parse(JSON.stringify(state));
  for (let i = 0; i < 20; i++) step(patch, state, { in: 2 }, DT);
  assert.equal(state.nodes.late!.output, 2);
  assert.ok(isSettled(state));
  assert.equal(state.nodes.late!.past!.length, 2);
});

test("a loop may pass through a delay, and a state carried over keeps its own past", () => {
  const patch: Patch = { properties: {}, links: [], nodes: { out: { op: "add", a: "late", b: 1 }, late: { op: "delay", x: "out", seconds: 0.1 } } };
  const state = createState(patch);
  for (let i = 0; i < 120; i++) step(patch, state, {}, DT);
  assert.ok(state.nodes.out!.output > 5 && state.nodes.out!.output < 15);
  const next = carryState(patch, state, patch);
  assert.deepEqual(next.nodes.late, state.nodes.late);
  step(patch, next, {}, DT);
  assert.notEqual(next.nodes.late!.past, state.nodes.late!.past);
});
