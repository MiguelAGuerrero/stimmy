import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step } from "../src/core/index.ts";
import { holderPatch, metronomePatch, TAP_LENGTH } from "../web/sources/index.ts";

/** Step a patch for `seconds` in steps of `dt` and return the times its `name` property rose. */
function rises(patch: typeof metronomePatch, name: string, inputs: Record<string, number>, seconds: number, dt: number) {
  const state = createState(patch);
  const times: number[] = [];
  let last = 0;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const value = step(patch, state, inputs, dt)[name]!;
    if (value > last) times.push(state.time);
    last = value;
  }
  return times;
}

test("the metronome taps at once, then every period", () => {
  const times = rises(metronomePatch, "tap", { period: 1 }, 3.5, 0.01);
  assert.equal(times.length, 4);
  times.forEach((t, i) => assert.ok(Math.abs(t - (i + 0.01)) < 0.02, `tap ${i} at ${t}`));
});

test("each metronome tap stays down for about its tap length", () => {
  const state = createState(metronomePatch);
  let down = 0;
  for (let i = 0; i < 100; i++) if (step(metronomePatch, state, { period: 1 }, 0.01).tap === 1) down++;
  assert.ok(Math.abs(down * 0.01 - TAP_LENGTH) <= 0.011, `down for ${down * 0.01} s`);
});

test("no tap is lost when a step is longer than a tap", () => {
  // Steps of 0.1 s, longer than the 0.08 s tap: still one rise per period.
  const times = rises(metronomePatch, "tap", { period: 0.5 }, 5, 0.1);
  assert.equal(times.length, 10);
});

test("the holder holds, then lets go, repeating", () => {
  const state = createState(holderPatch);
  const at = (t: number) => {
    while (state.time < t - 1e-9) step(holderPatch, state, { hold: 2, release: 3 }, 0.01);
    return state.values.press;
  };
  assert.equal(at(0.5), 1);
  assert.equal(at(1.9), 1);
  assert.equal(at(2.1), 0);
  assert.equal(at(4.9), 0);
  assert.equal(at(5.1), 1);
});

test("a source's lengths follow its inputs while it runs", () => {
  const fast = rises(metronomePatch, "tap", { period: 0.25 }, 0.95, 0.01);
  assert.equal(fast.length, 4);
});

test("a source's state stays plain data", () => {
  const state = createState(metronomePatch);
  for (let i = 0; i < 50; i++) step(metronomePatch, state, { period: 1 }, 0.02);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
});
