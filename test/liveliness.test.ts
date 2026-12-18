import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";
import type { Node, Shape } from "../src/graph.ts";
import { adsr, gate, oscillator, wobble } from "../src/presets/index.ts";
import { createState, isSettled, step } from "../src/step.ts";

const near = (actual: number | undefined, expected: number, tolerance = 1e-9) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < tolerance, `${actual} is not ${expected}`);

function waveAt(shape: Shape, x: number): number {
  const patch: Patch = {
    properties: { out: { rest: 0 } },
    nodes: { w: { op: "wave", x: "x", shape } },
    links: [{ from: "w", to: "out", scale: 1 }],
  };
  return step(patch, createState(patch), { x }, 0).out!;
}

test("wave shapes over one cycle: all but square start at their midpoint, rising", () => {
  const at = [0, 0.25, 0.5, 0.75];
  const expected: Record<Shape, number[]> = {
    sine: [0.5, 1, 0.5, 0],
    triangle: [0.5, 1, 0.5, 0],
    square: [1, 1, 0, 0],
    saw: [0.5, 0.75, 0, 0.25],
  };
  for (const shape of Object.keys(expected) as Shape[]) {
    at.forEach((x, i) => near(waveAt(shape, x), expected[shape][i]!));
    near(waveAt(shape, 3.25), waveAt(shape, 0.25));
    near(waveAt(shape, -0.75), waveAt(shape, 0.25));
  }
});

test("a wave of an endless clock reads its average", () => {
  assert.equal(waveAt("sine", Infinity), 0.5);
});

const breathing: Patch = {
  properties: { radius: { rest: 1 } },
  nodes: { ...oscillator("breath", { low: -0.1, high: 0.1, period: 4 }) },
  links: [{ from: "breath", to: "radius", scale: 1 }],
};

test("an oscillator runs on its own clock, whatever the inputs do", () => {
  const quiet = createState(breathing);
  const busy = createState(breathing);
  for (let i = 0; i < 40; i++) {
    const a = step(breathing, quiet, {}, 0.1).radius!;
    const b = step(breathing, busy, { press: i % 3, loudness: Math.random() }, 0.1).radius!;
    assert.equal(a, b);
  }
  // 4 seconds in: one full cycle, back at the midpoint.
  near(quiet.values.radius, 1);
});

test("an oscillator moves between low and high, one cycle per period", () => {
  const state = createState(breathing);
  const values = Array.from({ length: 40 }, () => step(breathing, state, {}, 0.1).radius!);
  near(values[9], 1.1); // 1 second: a quarter cycle, at the top
  near(values[29], 0.9); // 3 seconds: three quarters, at the bottom
  near(Math.max(...values), 1.1);
  near(Math.min(...values), 0.9);
});

test("an oscillator never settles, and resolve reads its average", () => {
  const state = createState(breathing);
  step(breathing, state, {}, 0.1);
  assert.ok(!isSettled(state));
  near(resolve(breathing, {}).radius, 1);
});

const trembling: Record<string, Node> = {
  ...gate("g", "press"),
  ...adsr(
    "build",
    { on: "g.on", off: "g.off" },
    { attack: { duration: 0.2, curve: "linear" }, sustain: 1, release: { duration: 0.2, curve: "linear" } },
    { sustain: wobble(1, 0.05, 0.4) },
  ),
};
const held: Patch = { properties: { size: { rest: 0 } }, nodes: trembling, links: [{ from: "build", to: "size", scale: 1 }] };

test("a wobbling sustain starts exactly at its level, then moves above and below it", () => {
  const state = createState(held);
  const values = Array.from({ length: 12 }, () => step(held, state, { press: 1 }, 0.05).size!);
  // Attack reaches 1 at the fourth step; the sustain takes over from exactly 1.
  near(values[3], 1);
  const sustained = values.slice(4);
  near(Math.max(...sustained), 1.05, 1e-3);
  near(Math.min(...sustained), 0.95, 1e-3);
  for (let i = 1; i < values.length; i++) assert.ok(Math.abs(values[i]! - values[i - 1]!) < 0.26);
  assert.ok(!isSettled(state), "a moving sustain is never settled");
  near(resolve(held, { press: 1 }).size, 1);
});

test("the wobble restarts each time its phase is entered", () => {
  const state = createState(held);
  const first = [1, 1, 1, 1, 1, 1, 1].map((press) => step(held, state, { press }, 0.05).size!);
  [0, 0, 0, 0, 0, 0].forEach((press) => step(held, state, { press }, 0.05));
  const second = [1, 1, 1, 1, 1, 1, 1].map((press) => step(held, state, { press }, 0.05).size!);
  first.forEach((value, i) => near(second[i], value));
});
