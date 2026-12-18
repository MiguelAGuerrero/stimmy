import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";
import { compile, NEVER, type Node } from "../src/graph.ts";
import { countWithin, gate } from "../src/presets/index.ts";
import { createState, isSettled, step, type State } from "../src/step.ts";

const near = (actual: number | undefined, expected: number) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

/** Taps recorded by a history of 3, with the latest two read back. */
function tapPatch(extra: Record<string, Node> = {}): Patch {
  return {
    properties: { out: { rest: 0 } },
    nodes: {
      ...gate("tapGate", "tap"),
      taps: { op: "history", when: "tapGate.on", size: 3 },
      latest: { op: "recall", from: "taps", index: 0 },
      before: { op: "recall", from: "taps", index: 1, limit: 2 },
      ...extra,
    },
    links: [{ from: "taps", to: "out", scale: 1 }],
  };
}

/** Step with a tap starting at each listed step number (a tap lasts one step). */
function run(patch: Patch, state: State, steps: number, tapsAt: number[], dt = 0.1): void {
  for (let i = 0; i < steps; i++) step(patch, state, { tap: tapsAt.includes(i) ? 1 : 0 }, dt);
}

test("history keeps the last events, newest first, and forgets older ones", () => {
  const patch = tapPatch();
  const state = createState(patch);
  run(patch, state, 10, [0, 2, 5, 8]);
  const events = state.nodes.taps!.events!;
  assert.equal(events.length, 3);
  // Events are stamped at the start of their step: steps 8, 5 and 2.
  [0.8, 0.5, 0.2].forEach((expected, i) => near(events[i], expected));
  assert.equal(state.nodes.taps!.output, 3);
});

test("recall reads seconds since an event, counted like age", () => {
  const patch = tapPatch();
  const state = createState(patch);
  run(patch, state, 1, [0]);
  near(state.nodes.latest!.output, 0.1);
  run(patch, state, 4, []);
  near(state.nodes.latest!.output, 0.5);
  run(patch, state, 1, [0]);
  near(state.nodes.latest!.output, 0.1);
  near(state.nodes.before!.output, 0.6);
});

test("an event that has not happened reads as the limit, or NEVER", () => {
  const patch = tapPatch();
  const state = createState(patch);
  assert.equal(state.nodes.latest!.output, NEVER);
  assert.equal(state.nodes.before!.output, 2);
  run(patch, state, 3, []);
  assert.equal(state.nodes.latest!.output, NEVER);
  assert.equal(state.nodes.before!.output, 2);
});

test("recall stops at its limit and then lets the patch settle", () => {
  const patch: Patch = {
    properties: { out: { rest: 0 } },
    nodes: { taps: { op: "history", when: "tap", size: 2 }, last: { op: "recall", from: "taps", index: 0, limit: 0.3 } },
    links: [{ from: "last", to: "out", scale: 1 }],
  };
  const state = createState(patch);
  step(patch, state, { tap: 1 }, 0.1);
  step(patch, state, { tap: 0 }, 0.1);
  assert.ok(!isSettled(state), "still counting");
  step(patch, state, { tap: 0 }, 0.1);
  step(patch, state, { tap: 0 }, 0.1);
  near(state.values.out, 0.3);
  assert.ok(isSettled(state));
});

test("countWithin counts the events in a recent span, and lets them age out", () => {
  const patch = tapPatch(countWithin("flurry", "taps", 3, 1));
  const state = createState(patch);
  const counts: number[] = [];
  for (let i = 0; i < 25; i++) {
    step(patch, state, { tap: [0, 2, 4].includes(i) ? 1 : 0 }, 0.1);
    counts.push(state.nodes.flurry!.output);
  }
  assert.deepEqual(counts.slice(0, 6), [1, 1, 2, 2, 3, 3]);
  // The tap at step 0 is a second old at step 10, the one at step 4 at step 14.
  assert.equal(counts[9], 3);
  assert.equal(counts[10], 2);
  assert.equal(counts[14], 0);
  assert.equal(counts[24], 0);
});

test("ages do not depend on the step length", () => {
  const patch = tapPatch();
  const coarse = createState(patch);
  step(patch, coarse, { tap: 1 }, 0.1);
  step(patch, coarse, { tap: 0 }, 0.4);
  const fine = createState(patch);
  step(patch, fine, { tap: 1 }, 0.1);
  for (let i = 0; i < 8; i++) step(patch, fine, { tap: 0 }, 0.05);
  near(coarse.nodes.latest!.output, 0.5);
  near(fine.nodes.latest!.output, 0.5);
});

test("resolve treats every event as long ago", () => {
  const patch = tapPatch({ latestOut: { op: "multiply", a: "before", b: 1 } });
  const withLink: Patch = { ...patch, links: [...patch.links, { from: "latestOut", to: "out", scale: 0 }] };
  const values = resolve(withLink, { tap: 1 });
  assert.ok(Number.isFinite(values.out!));
});

test("history and recall are checked when the patch is compiled", () => {
  const base = (nodes: Record<string, Node>): Patch => ({ properties: {}, links: [], nodes });
  assert.throws(() => compile(base({ h: { op: "history", when: "tap", size: 0 } })), /size of 1 or more/);
  assert.throws(() => compile(base({ r: { op: "recall", from: "tap", index: 0 } })), /not a history node/);
  assert.throws(
    () => compile(base({ h: { op: "history", when: "tap", size: 2 }, r: { op: "recall", from: "h", index: 2 } })),
    /keeps 2/,
  );
});
