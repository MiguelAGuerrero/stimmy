import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Envelope, type Patch } from "../src/link.ts";
import { adsr, type EnvelopeNode } from "../src/graph.ts";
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

test("shared gate and envelope nodes give exactly what separate link envelopes gave", () => {
  const properties = { radius: { rest: 1 }, glow: { rest: 0 } };
  const asLinks: Patch = {
    properties,
    links: [
      { from: "press", to: "radius", scale: -0.5, envelope: build },
      { from: "tap", to: "radius", scale: 0.35, envelope: pulse },
      { from: "tap", to: "glow", scale: 0.4, envelope: pulse },
    ],
  };
  const asNodes: Patch = {
    properties,
    nodes: {
      pressGate: { kind: "gate", from: "press" },
      tapGate: { kind: "gate", from: "tap" },
      build: adsr("pressGate", build),
      pulse: adsr("tapGate", pulse),
    },
    links: [
      { from: "build", to: "radius", scale: -0.5 },
      { from: "pulse", to: "radius", scale: 0.35 },
      { from: "pulse", to: "glow", scale: 0.4 },
    ],
  };
  for (const input of ["press", "tap"]) assert.deepEqual(trace(asNodes, input), trace(asLinks, input));
});

test("a node can read another node, in any order of declaration", () => {
  const patch: Patch = {
    properties: { size: { rest: 0 } },
    nodes: { double: { kind: "scale", from: "half", by: 4 }, half: { kind: "scale", from: "x", by: 0.5 } },
    links: [{ from: "double", to: "size", scale: 1 }],
  };
  assert.equal(step(patch, createState(patch), { x: 3 }, 0.1).size, 6);
  assert.equal(resolve(patch, { x: 3 }).size, 6);
});

test("a gate turns on only above its threshold", () => {
  const patch: Patch = {
    properties: { size: { rest: 0 } },
    nodes: { on: { kind: "gate", from: "x", threshold: 0.5 } },
    links: [{ from: "on", to: "size", scale: 1 }],
  };
  assert.equal(resolve(patch, { x: 0.5 }).size, 0);
  assert.equal(resolve(patch, { x: 0.6 }).size, 1);
});

// A group the fixed envelope could not express: once started, the attack
// always finishes and then releases on its own, so every tap gives a full pulse.
const oneShot: EnvelopeNode = {
  kind: "envelope",
  from: "tap",
  start: "idle",
  phases: {
    idle: { kind: "hold", value: 0 },
    attack: { kind: "ramp", to: 1, duration: 0.2, curve: "linear" },
    release: { kind: "ramp", to: 0, duration: 0.2, curve: "linear" },
  },
  switches: [
    { from: ["idle", "release"], when: "on", to: "attack" },
    { from: "attack", when: "done", to: "release" },
    { from: "release", when: "done", to: "idle" },
  ],
};

test("a custom group: a tap shorter than the attack still reaches the full peak", () => {
  const patch: Patch = { properties: { size: { rest: 0 } }, nodes: { oneShot }, links: [{ from: "oneShot", to: "size", scale: 1 }] };
  const state = createState(patch);
  const values = [1, 0, 0, 0, 0, 0, 0, 0, 0].map((tap) => step(patch, state, { tap }, 0.05).size!);
  near(Math.max(...values), 1);
  near(values.at(-1), 0);
  assert.ok(isSettled(state));
});

test("a custom group settles where its phases lead", () => {
  const patch: Patch = { properties: { size: { rest: 0 } }, nodes: { oneShot }, links: [{ from: "oneShot", to: "size", scale: 1 }] };
  assert.equal(resolve(patch, { tap: 1 }).size, 0, "attack then release then idle");
});

test("a hold phase between ramps keeps the value it is given", () => {
  const node: EnvelopeNode = {
    ...oneShot,
    phases: { ...oneShot.phases, peak: { kind: "hold", value: 1 } },
    switches: [
      { from: ["idle", "release"], when: "on", to: "attack" },
      { from: "attack", when: "done", to: "peak" },
      { from: "peak", when: "off", to: "release" },
      { from: "release", when: "done", to: "idle" },
    ],
  };
  const patch: Patch = { properties: { size: { rest: 0 } }, nodes: { node }, links: [{ from: "node", to: "size", scale: 2 }] };
  const state = createState(patch);
  const held = [1, 1, 1, 1, 1, 1].map((tap) => step(patch, state, { tap }, 0.1).size!);
  near(held.at(-1), 2);
  assert.equal(state.nodes.node!.envelope!.phase, "peak");
});

test("a loop between nodes is rejected", () => {
  const patch: Patch = {
    properties: { size: { rest: 0 } },
    nodes: { a: { kind: "scale", from: "b", by: 1 }, b: { kind: "scale", from: "a", by: 1 } },
    links: [{ from: "a", to: "size", scale: 1 }],
  };
  assert.throws(() => createState(patch), /part of a loop/);
});

test("a switch to a phase that does not exist is rejected", () => {
  const node: EnvelopeNode = { ...oneShot, switches: [{ from: "idle", when: "on", to: "missing" }] };
  const patch: Patch = { properties: { size: { rest: 0 } }, nodes: { node }, links: [] };
  assert.throws(() => resolve(patch, {}), /unknown phase "missing"/);
});
