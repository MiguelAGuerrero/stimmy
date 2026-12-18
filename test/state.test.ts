import { test } from "node:test";
import assert from "node:assert/strict";
import type { Patch } from "../src/core/index.ts";
import { adsr, countWithin, gate, oscillator, transition, wobble } from "../src/library/index.ts";
import { createState, isSettled, step, type State } from "../src/core/index.ts";

// Every kind of memory: ages with and without limits, latches, previous loops,
// groups, a property's rate limit, a derived state that reads a property, and
// a history of events.
const patch: Patch = {
  properties: {
    radius: { rest: 80, range: { min: 20, max: 160 }, maxRate: 200 },
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
  },
  nodes: {
    ...gate("pressGate", "press"),
    ...adsr("build", { on: "pressGate.on", off: "pressGate.off" }, {
      attack: { duration: 1, curve: "easeOut" }, sustain: 1, release: { duration: 0.5, curve: "elasticOut" },
    }, { sustain: wobble(1, 0.05, 0.2) }),
    ...oscillator("breath", { low: 0, high: 1, period: 4 }),
    big: { op: "compare", a: "radius", test: ">", b: 110 },
    ...transition("redness", "big", 0.3, "easeInOut"),
    presses: { op: "history", when: "pressGate.on", size: 3 },
    ...countWithin("recent", "presses", 3, 2),
    lastPress: { op: "recall", from: "presses", index: 0 },
  },
  links: [
    { from: "breath", to: "radius", scale: 6 },
    { from: "loudness", to: "radius", scale: 40, transition: { duration: 0.2, curve: "linear" } },
    { from: "build", to: "radius", scale: -40 },
    { from: "redness", to: "glow", scale: 1 },
    { from: "recent", to: "glow", scale: 0.1 },
  ],
};

/** A few seconds of input: loud, quiet, a press held and released, uneven frames. */
const script: { inputs: Record<string, number>; dt: number }[] = [];
for (let i = 0; i < 120; i++) {
  script.push({
    inputs: { loudness: i > 10 && i < 40 ? 1 : 0, press: (i > 50 && i < 90) || i % 23 === 0 ? 1 : 0 },
    dt: [0.016, 0.017, 0.033, 0.008][i % 4]!,
  });
}

const save = (state: State): State => JSON.parse(JSON.stringify(state));

test("stepping depends only on its arguments: the same inputs give the same values", () => {
  const a = createState(patch);
  const b = createState(patch);
  for (const { inputs, dt } of script) assert.deepEqual(step(patch, a, inputs, dt), step(patch, b, inputs, dt));
});

test("a state saved as JSON at any point continues exactly as the original", () => {
  for (const at of [0, 15, 45, 60, 95]) {
    const original = createState(patch);
    script.slice(0, at).forEach(({ inputs, dt }) => step(patch, original, inputs, dt));
    const text = JSON.stringify(original);
    assert.ok(!text.includes("null"), `nothing JSON cannot hold, at step ${at}`);
    const restored = save(original);
    for (const { inputs, dt } of script.slice(at)) {
      assert.deepEqual({ ...step(patch, restored, inputs, dt) }, { ...step(patch, original, inputs, dt) });
      assert.equal(isSettled(restored), isSettled(original));
    }
  }
});
