// What was done to a scene, a step at a time (web/steps.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createSteps } from "../web/steps.ts";

test("edits close together are one step, and those after a pause or a step back are not", () => {
  const steps = createSteps("a");
  assert.equal(steps.add("a", 0), false);
  steps.add("b", 1000);
  steps.add("c", 1100);
  steps.add("d", 5000);
  assert.deepEqual([steps.states, steps.at], [["a", "c", "d"], 2]);
  steps.went(1);
  steps.add("e", 5100);
  assert.deepEqual([steps.states, steps.at], [["a", "c", "e"], 2], "what was undone is gone");
  steps.apart();
  steps.add("f", 5101);
  assert.equal(steps.at, 3);
});

test("what was done before a reload goes first, and an edit soon after the page opens is a step of its own", () => {
  const steps = createSteps("b");
  steps.follow({ states: ["a", "b", "undone"], at: 1 });
  assert.deepEqual([steps.states, steps.at], [["a", "b", "undone"], 1]);
  // The page's clock has hardly begun.
  steps.add("c", 300);
  assert.deepEqual([steps.states, steps.at], [["a", "b", "c"], 2]);

  const quick = createSteps("b");
  quick.add("c", 100);
  quick.follow({ states: ["a", "b", "undone"], at: 1 });
  assert.deepEqual([quick.states, quick.at], [["a", "b", "c"], 2]);
});
