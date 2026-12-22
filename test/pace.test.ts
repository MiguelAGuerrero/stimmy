import assert from "node:assert/strict";
import { test } from "node:test";
import { createPace, type Pace } from "../web/render/pace.ts";

/** Run `frames` frames, each taking what `cost` says at the scale then drawn; the scales it went through. */
function run(pace: Pace, frames: number, cost: (scale: number) => number): number[] {
  const scales = [pace.scale];
  for (let i = 0; i < frames; i++) if (pace.frame(cost(pace.scale))) scales.push(pace.scale);
  return scales;
}

test("a device that keeps up is drawn at full resolution", () => {
  assert.deepEqual(run(createPace(), 5000, () => 16.7), [1]);
});

test("a device slowed by pixels is drawn smaller, as far as it needs", () => {
  assert.deepEqual(run(createPace(), 300, (scale) => Math.max(16.7, 30 * scale ** 2)), [1, 0.75]);
  assert.deepEqual(run(createPace(), 300, (scale) => 80 * scale ** 2), [1, 0.75, 0.5]);
});

test("a screen of 30 a second keeps its full resolution: fewer pixels did not help", () => {
  const pace = createPace();
  assert.deepEqual(run(pace, 900, () => 33.3), [1, 0.75, 1]);
  // Asked again after 30 s, then 60 s, then 120 s: four short tries in ten minutes at most.
  assert.ok(run(pace, 18_000, () => 33.3).filter((scale) => scale === 0.75).length <= 4);
});

test("slow because something else was busy, it still finds out later that fewer pixels help", () => {
  const pace = createPace();
  run(pace, 300, () => 60);
  assert.equal(pace.scale, 1);
  run(pace, 1500, (scale) => 60 * scale ** 2);
  assert.equal(pace.scale, 0.5);
});

test("a hitch, or a page left and come back to, changes nothing", () => {
  let i = 0;
  assert.deepEqual(run(createPace(), 1000, () => (++i % 20 === 0 ? 120 : i % 77 === 0 ? 60_000 : 16.7)), [1]);
});

test("smooth for a while, full resolution is tried again, less and less often", () => {
  const pace = createPace();
  let busy = true;
  run(pace, 200, (scale) => (busy ? 38 * scale ** 2 : 16.7));
  assert.equal(pace.scale, 0.75);
  busy = false;
  assert.deepEqual(run(pace, 2500, () => 16.7), [0.75, 1]);
  // Always too slow at full: every try costs a moment, so tries grow apart.
  const slow = createPace();
  let full = 0;
  const at: number[] = [];
  for (let i = 0, ms = 0; i < 20_000; i++) {
    const gap = slow.scale === 1 ? 40 : 16.7;
    ms += gap;
    if (slow.frame(gap) && slow.scale === 1) at.push(ms), full++;
  }
  assert.ok(full >= 3, `${full} tries`);
  assert.ok(at[2]! - at[1]! > 1.8 * (at[1]! - at[0]!), "each wait about twice the last");
});

test("a changed window starts again at full", () => {
  const pace = createPace();
  run(pace, 300, () => 33.3);
  pace.reset();
  assert.equal(pace.scale, 1);
  assert.deepEqual(run(pace, 300, (scale) => 80 * scale ** 2), [1, 0.75, 0.5]);
});
