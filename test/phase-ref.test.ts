import { test } from "node:test";
import assert from "node:assert/strict";
import type { Patch } from "../src/core/index.ts";
import { compile, type Node, createState, step } from "../src/core/index.ts";
import { gate, LIBRARY } from "../src/library/index.ts";
import { buildNodes } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";

const DT = 0.02;

const patch: Patch = {
  properties: { out: { rest: 0 } },
  nodes: {
    ...gate("tapGate", "tap"),
    taps: { op: "history", when: "tapGate.on", size: 4 },
    // The circle's mood, as written in its excitement behaviour.
    ...buildNodes(CIRCLE.behaviours.excitement.nodes, LIBRARY),
    // The component's state as a flag, and a tap gated by it.
    excited: { op: "multiply", a: "mood=excited", b: 1 },
  },
  links: [{ from: "excited", to: "out", scale: 1 }],
};

/** Tap at the listed seconds; record each step's excited flag and excited taps. */
function play(tapTimes: number[], until: number) {
  const state = createState(patch);
  const tapSteps = new Set(tapTimes.map((t) => Math.round(t / DT)));
  const flags: number[] = [];
  const excitedTaps: number[] = [];
  for (let i = 0; i < Math.round(until / DT); i++) {
    step(patch, state, { tap: tapSteps.has(i) ? 1 : 0 }, DT);
    flags.push(state.nodes.excited!.output);
    if (state.nodes.excitedTap!.output === 1) excitedTaps.push(Math.round(i * DT * 100) / 100);
  }
  return { flags, excitedTaps, state };
}

test("group=phase reads 1 while the group is in that phase, else 0", () => {
  const { flags } = play([0, 0.5, 1, 1.5], 6);
  assert.equal(flags[Math.round(1.4 / DT)], 0, "calm before the bar completes");
  assert.equal(flags[Math.round(1.5 / DT)], 1, "excited from the detecting tap's own step");
  assert.equal(flags[Math.round(4.4 / DT)], 1);
  assert.equal(flags[Math.round(4.6 / DT)], 0, "settling 3 s after the last detection");
});

test("a tap gated by the state: only taps while excited get through, the detecting tap included", () => {
  // The last detection is at 2.5 s, so excited lasts until 5.5 s: the tap at 6 s is calm.
  const { excitedTaps } = play([0, 0.5, 1, 1.5, 2, 2.5, 3.5, 6], 7);
  assert.deepEqual(excitedTaps, [1.5, 2, 2.5, 3.5]);
});

test("group=phase is checked when the patch is compiled", () => {
  const base = (nodes: Record<string, Node>): Patch => ({ properties: {}, links: [], nodes });
  const group: Node = { op: "group", start: "a", phases: { a: { output: 0 } }, switches: [] };
  compile(base({ g: group, f: { op: "multiply", a: "g=a", b: 1 } }));
  assert.throws(() => compile(base({ g: group, f: { op: "multiply", a: "g=b", b: 1 } })), /has no phase "b"/);
  assert.throws(() => compile(base({ n: { op: "constant", value: 1 }, f: { op: "multiply", a: "n=a", b: 1 } })), /not a group/);
});

test("a name with = that names no node is still an input", () => {
  const p: Patch = { properties: { out: { rest: 0 } }, links: [{ from: "x=y", to: "out", scale: 1 }] };
  assert.equal(step(p, createState(p), { "x=y": 3 }, 0.1).out, 3);
});
