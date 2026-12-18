import { test } from "node:test";
import assert from "node:assert/strict";
import type { Patch } from "../src/core/index.ts";
import { gate } from "../src/library/index.ts";
import { checkEvents, collectEvents, type EventRule } from "../src/scene/index.ts";
import { createState, step } from "../src/core/index.ts";

const patch: Patch = {
  properties: { radius: { rest: 80 } },
  nodes: { ...gate("tapGate", "tap"), ...gate("loud", "loudness", 0.5) },
  links: [{ from: "loudness", to: "radius", scale: 40 }],
};

const rules: EventRule[] = [
  { name: "tap", when: "tapGate.on", carry: { from: "radius" } },
  { name: "loud", when: "loud.on" },
];

test("an event happens on each step its flag is on, carrying values from that step", () => {
  const state = createState(patch);
  step(patch, state, { tap: 0 }, 0.1);
  assert.deepEqual(collectEvents(state, rules), []);
  step(patch, state, { tap: 1, loudness: 0.5 }, 0.1);
  assert.deepEqual(collectEvents(state, rules), [{ name: "tap", time: 0.2, values: { from: 100 } }]);
  step(patch, state, { tap: 1, loudness: 0.5 }, 0.1);
  assert.deepEqual(collectEvents(state, rules), [], "held, not a new tap");
});

test("several events in one step come in rule order", () => {
  const state = createState(patch);
  step(patch, state, { tap: 1, loudness: 1 }, 0.1);
  assert.deepEqual(collectEvents(state, rules).map((event) => event.name), ["tap", "loud"]);
});

test("rules are checked against the patch", () => {
  checkEvents(patch, rules);
  assert.throws(() => checkEvents(patch, [{ name: "x", when: "nope" }]), /"nope", which is not a node/);
  assert.throws(() => checkEvents(patch, [{ name: "x", when: "tapGate.on", carry: { v: "nope" } }]), /not a node/);
});
