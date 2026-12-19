import { test } from "node:test";
import assert from "node:assert/strict";
import { MOST_STEPS, STEP, stepsFor } from "../web/stepper.ts";

/** The steps taken over frames `gap` seconds apart. */
function run(gap: number, frames: number): number[] {
  let carry = 0;
  const out: number[] = [];
  for (let i = 0; i < frames; i++) {
    const next = stepsFor(carry, gap);
    carry = next.carry;
    out.push(next.steps);
  }
  return out;
}

test("60 Hz frames take two steps each, 120 Hz one", () => {
  assert.deepEqual(run(1 / 60, 6), [2, 2, 2, 2, 2, 2]);
  assert.deepEqual(run(1 / 120, 6), [1, 1, 1, 1, 1, 1]);
});

test("other rates carry the remainder, so a second is always 120 steps", () => {
  for (const hz of [90, 144, 50, 30]) {
    const steps = run(1 / hz, hz);
    assert.equal(steps.reduce((a, b) => a + b, 0), 120, `${hz} Hz`);
    assert.ok(Math.max(...steps) - Math.min(...steps) <= 1, `${hz} Hz: frames differ by at most one step`);
  }
});

test("a long gap takes at most 0.1 s of steps, and drops the rest", () => {
  assert.deepEqual(stepsFor(0, 5), { steps: MOST_STEPS, carry: 0 });
  assert.equal(MOST_STEPS * STEP, 0.1);
});

test("no time, or time going backwards, takes no steps", () => {
  assert.deepEqual(stepsFor(0, 0), { steps: 0, carry: 0 });
  assert.deepEqual(stepsFor(0.004, -1).steps, 0);
});
