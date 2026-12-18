import { test } from "node:test";
import assert from "node:assert/strict";
import type { Patch } from "../src/core/index.ts";
import { createState, step, type State } from "../src/core/index.ts";
import { gate, steadyBeat, LIBRARY } from "../src/library/index.ts";
import { buildNodes } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";

const DT = 0.02;

const patch: Patch = {
  properties: { hue: { rest: 0 } },
  nodes: {
    ...gate("tapGate", "tap"),
    taps: { op: "history", when: "tapGate.on", size: 4 },
    ...steadyBeat("plain", "taps"),
    // The circle's mood, as written in its excitement behaviour.
    ...buildNodes(CIRCLE.behaviours.excitement.nodes, LIBRARY),
  },
  links: [{ from: "mood", to: "hue", scale: 1 }],
};

/** Tap at each listed second (one step each), then run until `until`; return the state. */
function play(tapTimes: number[], until: number, watch?: (state: State, time: number) => void): State {
  const state = createState(patch);
  const tapSteps = new Set(tapTimes.map((t) => Math.round(t / DT)));
  const steps = Math.round(until / DT);
  for (let i = 0; i < steps; i++) {
    step(patch, state, { tap: tapSteps.has(i) ? 1 : 0 }, DT);
    watch?.(state, (i + 1) * DT);
  }
  return state;
}

const phase = (state: State) => state.nodes.mood!.group!.phase;

test("four evenly spaced taps are a steady beat; the average gap is the beat", () => {
  const state = play([0, 0.5, 1, 1.5], 1.52);
  assert.equal(state.nodes.plain!.output, 1);
  assert.ok(Math.abs(state.nodes["plain.interval"]!.output - 0.5) < 1e-9);
});

test("three taps, uneven taps, or taps too slow are not a beat", () => {
  assert.equal(play([0, 0.5, 1], 1.02).nodes.plain!.output, 0, "three taps");
  assert.equal(play([0, 0.5, 0.8, 1.5], 1.52).nodes.plain!.output, 0, "uneven");
  assert.equal(play([0, 2, 4, 6], 6.02).nodes.plain!.output, 0, "slower than 1.5 s a beat");
});

test("a steady bar of four taps enters the excited phase, whose hue swings in time", () => {
  const hues: number[] = [];
  let entered = -1;
  play([0, 0.5, 1, 1.5], 2.5, (state, time) => {
    if (entered < 0 && phase(state) === "excited") entered = time;
    if (entered >= 0) hues.push(state.values.hue!);
  });
  assert.ok(Math.abs(entered - 1.52) < 1e-9, `entered at ${entered}`);
  // One full swing every two beats (1 s): up to +60 a quarter of the way, down to -60 three quarters.
  assert.ok(Math.max(...hues) > 59 && Math.min(...hues) < -59);
});

test("excited ends 3 seconds after the last detection, then settles back to 0", () => {
  const phases = new Map<number, string>();
  const state = play([0, 0.5, 1, 1.5, 2], 6, (s, time) => phases.set(Math.round(time * 100), phase(s)));
  // The tap at 2 s detects again (its last four taps are still steady), so excited lasts until 5 s.
  assert.equal(phases.get(498), "excited");
  assert.equal(phases.get(502), "settle");
  assert.equal(phases.get(560), "calm");
  assert.equal(state.values.hue, 0);
});

test("an uneven tap does not extend excitement", () => {
  const phases = new Map<number, string>();
  play([0, 0.5, 1, 1.5, 1.7], 5, (s, time) => phases.set(Math.round(time * 100), phase(s)));
  assert.equal(phases.get(448), "excited");
  assert.equal(phases.get(452), "settle");
});
