import { test } from "node:test";
import assert from "node:assert/strict";
import type { Patch } from "../src/link.ts";
import { gate } from "../src/presets/index.ts";
import { checkEvents, collectEvents, react, type Event, type EventRule, type Reaction } from "../src/events.ts";
import { createPool } from "../src/pool.ts";
import { createState, step } from "../src/step.ts";
import { RING_LIFE, ringPatch } from "../web/rings.ts";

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

test("a reaction wakes the named pool with the event's values as starting values", () => {
  const rings = createPool(ringPatch, 2, RING_LIFE);
  const reactions: Reaction[] = [{ on: "tap", wake: "rings" }];
  const state = createState(patch);
  step(patch, state, { tap: 1, loudness: 0.25 }, 0.1);
  const woken = react(collectEvents(state, rules), reactions, { rings });
  assert.equal(woken.length, 1);
  assert.equal(woken[0]!.instance, 0);
  assert.deepEqual(rings.instances[0]!.start, { from: 90 });
});

test("an event may have no reactions, or several", () => {
  const a = createPool(ringPatch, 1, RING_LIFE);
  const b = createPool(ringPatch, 1, RING_LIFE);
  const events: Event[] = [{ name: "tap", time: 0, values: { from: 80 } }, { name: "loud", time: 0, values: {} }];
  const woken = react(events, [{ on: "tap", wake: "a" }, { on: "tap", wake: "b" }], { a, b });
  assert.deepEqual(woken.map((w) => w.pool), ["a", "b"]);
});

test("rules and reactions are checked against the patch and the pools", () => {
  const rings = createPool(ringPatch, 1, RING_LIFE);
  checkEvents(patch, rules, [{ on: "tap", wake: "rings" }], { rings });
  assert.throws(() => checkEvents(patch, [{ name: "x", when: "nope" }]), /"nope", which is not a node/);
  assert.throws(() => checkEvents(patch, [{ name: "x", when: "tapGate.on", carry: { v: "nope" } }]), /not a node/);
  assert.throws(() => checkEvents(patch, rules, [{ on: "swipe", wake: "rings" }], { rings }), /no event rule names/);
  assert.throws(() => checkEvents(patch, rules, [{ on: "tap", wake: "sparks" }], { rings }), /not a pool/);
});
