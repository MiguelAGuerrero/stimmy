// The Timeline's pure parts: phase blocks, and scaling a lane.

import { test } from "node:test";
import assert from "node:assert/strict";
import { bounds, lanesThatFit, phaseSpans, scale } from "../web/ui/timeline.ts";

test("runs of the same phase become one block each, running to the next sample", () => {
  assert.deepEqual(phaseSpans([0, 1, 2, 3, 4], ["calm", "calm", "excited", "excited", "calm"]), [
    { from: 0, to: 2, phase: "calm" },
    { from: 2, to: 4, phase: "excited" },
    { from: 4, to: 4, phase: "calm" },
  ]);
  assert.deepEqual(phaseSpans([0, 1], [undefined, "calm"]), [{ from: 1, to: 1, phase: "calm" }]);
  // A gap of no phase ends a block; samples before `from` are skipped.
  assert.deepEqual(phaseSpans([0, 1, 2, 3], ["calm", undefined, "calm", "calm"]), [
    { from: 0, to: 1, phase: "calm" },
    { from: 2, to: 3, phase: "calm" },
  ]);
  assert.deepEqual(phaseSpans([0, 1, 2], ["calm", "calm", "excited"], 1), [
    { from: 1, to: 2, phase: "calm" },
    { from: 2, to: 2, phase: "excited" },
  ]);
});

test("a short Timeline leaves out property lanes before the events and states", () => {
  assert.equal(lanesThatFit(200, 5, 1), 5);
  assert.equal(lanesThatFit(70, 5, 1), 3);
  assert.equal(lanesThatFit(28, 5, 1), 0);
  assert.equal(lanesThatFit(10, 5, 2), 0);
});

test("a lane scales to its range, or with none to what it did, at least 1 wide", () => {
  assert.equal(scale(90, bounds({ min: 20, max: 160 }, [])), 0.5);
  assert.equal(scale(500, bounds({ min: 20, max: 160 }, [])), 1);
  const hue = bounds(undefined, [200, 260, 320]);
  assert.deepEqual(hue, { min: 200, max: 320 });
  assert.deepEqual(bounds(undefined, [258.2, 258.2]), { min: 257.7, max: 258.7 });
  assert.deepEqual(bounds(undefined, []), { min: -0.5, max: 0.5 });
  // Samples before `from`, and NaN (a lane with no history yet), are left out.
  assert.deepEqual(bounds(undefined, [0, NaN, 200, 300], 1), { min: 200, max: 300 });
});
