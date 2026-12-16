import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Envelope, type Patch } from "../src/link.ts";
import { createState, isSettled, step } from "../src/step.ts";

const near = (actual: number | undefined, expected: number, tolerance = 1e-9) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < tolerance, `${actual} is not ${expected}`);

function patchWith(envelope: Envelope, scale = 1): Patch {
  return { properties: { size: { rest: 0 } }, links: [{ from: "gate", to: "size", scale, envelope }] };
}

/** Step `count` times with the gate at `gate` and return `size` after each step. */
function run(patch: Patch, state: ReturnType<typeof createState>, gate: number, dt: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(step(patch, state, { gate }, dt).size!);
  return out;
}

const linear = (duration: number) => ({ duration, curve: "linear" as const });

test("attack rises to 1, decay falls to sustain, sustain holds while on", () => {
  const patch = patchWith({ attack: linear(1), decay: linear(1), sustain: 0.5, release: linear(1) });
  const state = createState(patch);
  const values = run(patch, state, 1, 0.25, 12);
  [0.25, 0.5, 0.75, 1, 0.875, 0.75, 0.625, 0.5, 0.5, 0.5, 0.5, 0.5].forEach((expected, i) => near(values[i], expected));
  assert.equal(state.links[0]!.envelope!.phase, "sustain");
});

test("release returns from the held level to 0, then stays idle", () => {
  const patch = patchWith({ attack: linear(0), sustain: 1, release: linear(1) });
  const state = createState(patch);
  run(patch, state, 1, 0.1, 3);
  const values = run(patch, state, 0, 0.25, 6);
  [0.75, 0.5, 0.25, 0, 0, 0].forEach((expected, i) => near(values[i], expected));
  assert.equal(state.links[0]!.envelope!.phase, "idle");
});

test("releasing mid-attack cuts the attack and releases what had built up", () => {
  const patch = patchWith({ attack: linear(2), sustain: 1, release: linear(0.5) });
  const state = createState(patch);
  const up = run(patch, state, 1, 0.1, 6);
  near(up[5], 0.3);
  const down = run(patch, state, 0, 0.1, 6);
  // From 0.3 to 0 in 0.5 seconds: the attack stops at once, no blending.
  [0.24, 0.18, 0.12, 0.06, 0, 0].forEach((expected, i) => near(down[i], expected));
});

test("turning on again mid-release attacks from the current level without a jump", () => {
  const patch = patchWith({ attack: linear(1), sustain: 1, release: linear(1) });
  const state = createState(patch);
  run(patch, state, 1, 0.5, 4);
  const down = run(patch, state, 0, 0.5, 1);
  near(down[0], 0.5);
  const up = run(patch, state, 1, 0.5, 2);
  near(up[0], 0.75);
  near(up[1], 1);
});

test("sustain 0 makes a pulse that rises and returns even while held", () => {
  const patch = patchWith({ attack: linear(0.1), decay: linear(0.3), sustain: 0, release: linear(0.3) });
  const state = createState(patch);
  const values = run(patch, state, 1, 0.05, 12);
  near(Math.max(...values), 1);
  near(values.at(-1), 0);
  assert.equal(state.links[0]!.envelope!.phase, "sustain");
});

test("the input only counts as on above the threshold", () => {
  const patch = patchWith({ threshold: 0.5, attack: linear(0), sustain: 1, release: linear(0) });
  const state = createState(patch);
  near(run(patch, state, 0.5, 0.1, 1)[0], 0);
  near(run(patch, state, 0.51, 0.1, 1)[0], 1);
});

test("an overshooting release passes rest and settles exactly on it", () => {
  const patch = patchWith({ attack: linear(0), sustain: 1, release: { duration: 0.5, curve: "elasticOut" } }, -0.5);
  const state = createState(patch);
  run(patch, state, 1, 0.1, 2);
  const values = run(patch, state, 0, 0.01, 60);
  assert.ok(Math.max(...values) > 0.1, "it springs past rest");
  assert.equal(values.at(-1), 0);
});

test("a phase shorter than a step hands its leftover time to the next phase", () => {
  const patch = patchWith({ attack: linear(0.05), decay: linear(0.1), sustain: 0, release: linear(1) });
  const state = createState(patch);
  // 0.1 seconds: the attack takes 0.05, the decay gets the other 0.05.
  near(run(patch, state, 1, 0.1, 1)[0], 0.5);
});

test("scale multiplies the level, and resolve gives where it settles", () => {
  const patch = patchWith({ attack: linear(0.2), sustain: 0.5, decay: linear(0.2), release: linear(0.2) }, 4);
  const state = createState(patch);
  const values = run(patch, state, 1, 0.1, 10);
  near(Math.max(...values), 4);
  near(values.at(-1), resolve(patch, { gate: 1 }).size!);
  near(resolve(patch, { gate: 0 }).size!, 0);
});

test("a link with both a transition and an envelope is rejected", () => {
  const patch: Patch = {
    properties: { size: { rest: 0 } },
    links: [{ from: "gate", to: "size", scale: 1, transition: linear(1), envelope: { attack: linear(1), sustain: 1, release: linear(1) } }],
  };
  assert.throws(() => createState(patch), /both a transition and an envelope/);
});

test("an envelope is not settled until it reaches sustain or idle", () => {
  const patch = patchWith({ attack: linear(1), sustain: 1, release: linear(1) });
  const state = createState(patch);
  assert.ok(isSettled(state));
  run(patch, state, 1, 0, 1);
  assert.ok(!isSettled(state), "attacking, even before any time has passed");
  run(patch, state, 1, 0.5, 2);
  assert.ok(isSettled(state), "sustaining");
  run(patch, state, 0, 0.5, 1);
  assert.ok(!isSettled(state), "releasing");
  run(patch, state, 0, 0.5, 1);
  assert.ok(isSettled(state), "idle");
});
