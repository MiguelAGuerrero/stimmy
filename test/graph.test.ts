import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Envelope, type Patch } from "../src/link.ts";
import type { GroupNode, Node } from "../src/graph.ts";
import { adsr, gate, hold, ramp, transition } from "../src/presets/index.ts";
import { createState, isSettled, step } from "../src/step.ts";

const near = (actual: number | undefined, expected: number, tolerance = 1e-9) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < tolerance, `${actual} is not ${expected}`);

const build: Envelope = { attack: { duration: 1, curve: "easeOut" }, sustain: 1, release: { duration: 0.5, curve: "elasticOut" } };
const pulse: Envelope = { attack: { duration: 0.1, curve: "linear" }, decay: { duration: 0.3, curve: "easeOut" }, sustain: 0, release: { duration: 0.3, curve: "linear" } };

/** Press and release sequences used to compare patches step by step. */
const presses = [0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];

function trace(patch: Patch, input: string): Record<string, number>[] {
  const state = createState(patch);
  return presses.map((value) => ({ ...step(patch, state, { [input]: value }, 0.07) }));
}

/** A patch with one property, `size`, driven by node `out`. */
function single(nodes: Record<string, Node>, out = "out"): Patch {
  return { properties: { size: { rest: 0 } }, nodes, links: [{ from: out, to: "size", scale: 1 }] };
}

test("presets on shared gates give exactly what link shorthand gives", () => {
  const properties = { radius: { rest: 1 }, glow: { rest: 0 } };
  const asLinks: Patch = {
    properties,
    links: [
      { from: "press", to: "radius", scale: -0.5, envelope: build },
      { from: "tap", to: "radius", scale: 0.35, envelope: pulse },
      { from: "tap", to: "glow", scale: 0.4, envelope: pulse },
      { from: "press", to: "glow", scale: 0.5, transition: { duration: 0.3, curve: "easeOut" } },
    ],
  };
  const asNodes: Patch = {
    properties,
    nodes: {
      ...gate("pressGate", "press"),
      ...gate("tapGate", "tap"),
      ...adsr("build", { on: "pressGate.on", off: "pressGate.off" }, build),
      ...adsr("pulse", { on: "tapGate.on", off: "tapGate.off" }, pulse),
      half: { op: "multiply", a: "press", b: 0.5 },
      ...transition("eased", "half", 0.3, "easeOut"),
    },
    links: [
      { from: "build", to: "radius", scale: -0.5 },
      { from: "pulse", to: "radius", scale: 0.35 },
      { from: "pulse", to: "glow", scale: 0.4 },
      { from: "eased", to: "glow", scale: 1 },
    ],
  };
  for (const input of ["press", "tap"]) assert.deepEqual(trace(asNodes, input), trace(asLinks, input));
});

test("arithmetic primitives, read in any order of declaration", () => {
  const patch = single({
    out: { op: "add", a: "double", b: 1 },
    double: { op: "multiply", a: "half", b: 4 },
    half: { op: "divide", a: "x", b: 2 },
  });
  assert.equal(step(patch, createState(patch), { x: 3 }, 0.1).size, 7);
  assert.equal(resolve(patch, { x: 3 }).size, 7);
});

test("divide by zero gives zero", () => {
  assert.equal(resolve(single({ out: { op: "divide", a: "x", b: 0 } }), { x: 3 }).size, 0);
});

test("compare, clamp, curve and mix", () => {
  const values = (x: number) => resolve({
    properties: { c: { rest: 0 }, k: { rest: 0 }, e: { rest: 0 }, m: { rest: 0 } },
    nodes: {
      cNode: { op: "compare", a: "x", test: ">=", b: 0.5 },
      kNode: { op: "clamp", x: "x", min: 0, max: 1 },
      eNode: { op: "curve", x: "kNode", curve: "easeIn" },
      mNode: { op: "mix", a: 10, b: 20, t: "kNode" },
    },
    links: ["c", "k", "e", "m"].map((name) => ({ from: `${name}Node`, to: name, scale: 1 })),
  }, { x });
  assert.deepEqual(values(0.5), { c: 1, k: 0.5, e: 0.125, m: 15 });
  assert.deepEqual(values(2), { c: 1, k: 1, e: 1, m: 20 });
  assert.deepEqual(values(-1), { c: 0, k: 0, e: 0, m: 10 });
});

test("a gate turns on only above its threshold, and marks the steps it turns on and off", () => {
  const patch: Patch = {
    properties: { on: { rest: 0 }, rising: { rest: 0 }, falling: { rest: 0 } },
    nodes: gate("g", "x", 0.5),
    links: [
      { from: "g", to: "on", scale: 1 },
      { from: "g.on", to: "rising", scale: 1 },
      { from: "g.off", to: "falling", scale: 1 },
    ],
  };
  const state = createState(patch);
  const seen = [0.5, 0.6, 0.9, 0.2, 0.1].map((x) => ({ ...step(patch, state, { x }, 0.1) }));
  assert.deepEqual(seen.map((v) => v.on), [0, 1, 1, 0, 0]);
  assert.deepEqual(seen.map((v) => v.rising), [0, 1, 0, 0, 0]);
  assert.deepEqual(seen.map((v) => v.falling), [0, 0, 0, 1, 0]);
});

test("age counts from the step its reset fired and stops at its limit", () => {
  const patch = single({ out: { op: "age", reset: "r", limit: 0.25 } });
  const state = createState(patch);
  const ages = [1, 0, 0, 0, 1, 0].map((r) => step(patch, state, { r }, 0.1).size!);
  [0.1, 0.2, 0.25, 0.25, 0.1, 0.2].forEach((expected, i) => near(ages[i], expected));
});

test("latch takes its value when triggered and holds it", () => {
  const patch = single({ out: { op: "latch", value: "x", when: "w" } });
  const state = createState(patch);
  const held = [[5, 0], [6, 1], [7, 0], [8, 0], [9, 1]].map(([x, w]) => step(patch, state, { x: x!, w: w! }, 0.1).size);
  assert.deepEqual(held, [0, 6, 6, 6, 9]);
});

test("a loop is allowed through previous: a counter", () => {
  const patch = single({ out: { op: "add", a: "last", b: 1 }, last: { op: "previous", x: "out" } });
  const state = createState(patch);
  assert.deepEqual([1, 2, 3].map(() => step(patch, state, {}, 0.1).size), [1, 2, 3]);
});

test("a loop that does not pass through previous is rejected", () => {
  const patch = single({ out: { op: "multiply", a: "b", b: 1 }, b: { op: "multiply", a: "out", b: 1 } });
  assert.throws(() => createState(patch), /part of a loop/);
});

// A group the fixed envelope could not express: once started, the attack
// always finishes and then releases on its own, so every tap gives a full pulse.
const oneShot: GroupNode = {
  op: "group",
  start: "idle",
  phases: {
    idle: hold(0),
    attack: ramp(1, { duration: 0.2, curve: "linear" }),
    release: ramp(0, { duration: 0.2, curve: "linear" }),
  },
  switches: [
    { from: ["idle", "release"], when: "tapGate.on", to: "attack" },
    { from: "attack", when: "done", to: "release" },
    { from: "release", when: "done", to: "idle" },
  ],
};

test("a custom group: a tap shorter than the attack still reaches the full peak", () => {
  const patch = single({ ...gate("tapGate", "tap"), out: oneShot });
  const state = createState(patch);
  const values = [1, 0, 0, 0, 0, 0, 0, 0, 0].map((tap) => step(patch, state, { tap }, 0.05).size!);
  near(Math.max(...values), 1);
  near(values.at(-1), 0);
  assert.ok(isSettled(state));
});

test("a custom group settles where its phases lead", () => {
  assert.equal(resolve(single({ ...gate("tapGate", "tap"), out: oneShot }), { tap: 1 }).size, 0, "attack, release, then idle");
});

test("a hold phase between ramps keeps the value it is given", () => {
  const out: GroupNode = {
    ...oneShot,
    phases: { ...oneShot.phases, peak: hold(1) },
    switches: [
      { from: ["idle", "release"], when: "tapGate.on", to: "attack" },
      { from: "attack", when: "done", to: "peak" },
      { from: "peak", when: "tapGate.off", to: "release" },
      { from: "release", when: "done", to: "idle" },
    ],
  };
  const patch = single({ ...gate("tapGate", "tap"), out });
  const state = createState(patch);
  const held = [1, 1, 1, 1, 1, 1].map((tap) => step(patch, state, { tap }, 0.1).size!);
  near(held.at(-1), 1);
  assert.equal(state.nodes.out!.group!.phase, "peak");
});

test("a phase can be any branch of memoryless nodes, and one that moves with its age is never settled", () => {
  // A sustain that keeps rising slowly while held: proof that phases are not
  // limited to holds and ramps.
  const out: GroupNode = {
    op: "group",
    start: "idle",
    phases: {
      idle: hold(0),
      swell: { nodes: { grow: { op: "multiply", a: "@age", b: 0.1 } }, output: "grow" },
    },
    switches: [
      { from: "idle", when: "g.on", to: "swell" },
      { from: "swell", when: "g.off", to: "idle" },
    ],
  };
  const patch = single({ ...gate("g", "x"), out });
  const state = createState(patch);
  const values = [1, 1, 1].map((x) => step(patch, state, { x }, 0.5).size!);
  [0.05, 0.1, 0.15].forEach((expected, i) => near(values[i], expected));
  assert.ok(!isSettled(state));
});

test("a phase may not hold memory", () => {
  const out: GroupNode = {
    op: "group",
    start: "idle",
    phases: { idle: { nodes: { a: { op: "age", reset: 0 } }, output: "a" } },
    switches: [],
  };
  assert.throws(() => createState(single({ out })), /only hold memoryless nodes/);
});

test("a loop inside a phase is rejected, and its nodes run in dependency order", () => {
  const looped: GroupNode = {
    op: "group",
    start: "idle",
    phases: { idle: { nodes: { a: { op: "add", a: "b", b: 1 }, b: { op: "add", a: "a", b: 1 } }, output: "a" } },
    switches: [],
  };
  assert.throws(() => createState(single({ out: looped })), /has a loop at "a"/);
  // Listed before the node it reads, it still sees that node's value.
  const ordered: GroupNode = {
    op: "group",
    start: "idle",
    phases: { idle: { nodes: { a: { op: "add", a: "b", b: 1 }, b: { op: "multiply", a: 2, b: 3 } }, output: "a" } },
    switches: [],
  };
  near(resolve(single({ out: ordered }), {}).size, 7);
});

test("a switch to a phase that does not exist is rejected", () => {
  const out: GroupNode = { ...oneShot, switches: [{ from: "idle", when: 1, to: "missing" }] };
  assert.throws(() => resolve(single({ out }), {}), /unknown phase "missing"/);
});
