import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";
import { compile } from "../src/graph.ts";
import { createState, step } from "../src/step.ts";

const near = (actual: number | undefined, expected: number) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

/** Red when the radius, after its range and rate, is above 1.5. */
const redWhenBig: Patch = {
  properties: {
    radius: { rest: 1, range: { min: 0.25, max: 2 }, maxRate: 2 },
    red: { rest: 0 },
  },
  nodes: { big: { op: "compare", a: "radius", test: ">", b: 1.5 } },
  links: [{ from: "loudness", to: "radius", scale: 1 }, { from: "big", to: "red", scale: 1 }],
};

test("a node can read a property's value, after its range and rate", () => {
  const state = createState(redWhenBig);
  const reds: number[] = [];
  const radii: number[] = [];
  for (let i = 0; i < 6; i++) {
    const values = step(redWhenBig, state, { loudness: 5 }, 0.1);
    radii.push(values.radius!);
    reds.push(values.red!);
  }
  // Rate-limited from 1 toward the top of its range, 2: red once past 1.5, in the same step.
  [1.2, 1.4, 1.6, 1.8, 2, 2].forEach((expected, i) => near(radii[i], expected));
  assert.deepEqual(reds, [0, 0, 1, 1, 1, 1]);
  near(state.wanted.radius, 2);
  assert.deepEqual(resolve(redWhenBig, { loudness: 0 }), { radius: 1, red: 0 });
});

test("each property is a node after the nodes it sums and before the nodes that read it", () => {
  const order = compile(redWhenBig).order.map(({ id }) => id);
  assert.ok(order.indexOf("radius") < order.indexOf("big"));
  assert.ok(order.indexOf("big") < order.indexOf("red"));
});

test("a property cannot drive itself except through previous", () => {
  const loop: Patch = {
    properties: { radius: { rest: 1 } },
    nodes: { half: { op: "multiply", a: "radius", b: 0.5 } },
    links: [{ from: "half", to: "radius", scale: 1 }],
  };
  assert.throws(() => compile(loop), /loop must pass through "previous"/);

  // Through previous it is allowed: each step adds half of last step's radius.
  const growing: Patch = {
    properties: { radius: { rest: 1, range: { min: 0, max: 4 } } },
    nodes: { last: { op: "previous", x: "radius", initial: 1 }, half: { op: "multiply", a: "last", b: 0.5 } },
    links: [{ from: "half", to: "radius", scale: 1 }],
  };
  const state = createState(growing);
  const radii = [0, 1, 2, 3].map(() => step(growing, state, {}, 0.1).radius!);
  [1.5, 1.75, 1.875, 1.9375].forEach((expected, i) => near(radii[i], expected));
});

test("a property and a node cannot share a name", () => {
  const patch: Patch = { properties: { glow: { rest: 0 } }, nodes: { glow: { op: "constant", value: 1 } }, links: [] };
  assert.throws(() => compile(patch), /same name as a node/);
});

test("a maximum rate must be above 0", () => {
  const patch: Patch = { properties: { glow: { rest: 0, maxRate: 0 } }, links: [] };
  assert.throws(() => compile(patch), /maxRate above 0/);
});
