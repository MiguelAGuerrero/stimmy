// A contour's arrival, worked out ahead by formulas as they are today: launch time, plus distance over speed.
// What each shape needs is where the others are and when they sounded; both are formulas here, so nothing is told.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type EntityDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const DT = 1 / 120;
const SPEED = 100;
/** Four discs, unevenly placed. A tap's contour reaches each (first), each then sends its own, and every other hears it. */
const X = [-90, -20, 50, 110];
const Y = [0, 60, -50, 20];
const functions = {
  px: { params: ["j"], body: `pick(j + 1, ${X.join(", ")}, 0, 0, 0, 0)` },
  py: { params: ["j"], body: `pick(j + 1, ${Y.join(", ")}, 0, 0, 0, 0)` },
  // When, after the tap, its contour reaches shape j.
  first: { params: ["j"], body: `sqrt((px(j) - tap.x) * (px(j) - tap.x) + (py(j) - tap.y) * (py(j) - tap.y)) / ${SPEED}` },
  apart: { params: ["j"], body: "sqrt((px(j) - px(index)) * (px(j) - px(index)) + (py(j) - py(index)) * (py(j) - py(index)))" },
  // Shape j's own contour is over this one now: it left j at first(j).
  from: { params: ["j"], body: `(abs((tap.ago - first(j)) * ${SPEED} - apart(j)) < 5) * (abs(j - index) > 0.5)` },
};
const scene = (properties: Record<string, string | number>, own: object = functions) => {
  const definition = {
    components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
    arrangements: { dots: { count: 4, functions: own, steps: [], each: { dot: { kind: "disc", properties } } } },
  } as unknown as EntityDefinition;
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  return (signals: readonly Omit<Signal, "to">[] = []) => {
    stepScene(world, signals.map((s) => ({ ...s, to: ["it"] })), DT);
    return exposedInto(world, "it", {}) as Record<string, number>;
  };
};
const tap = (x: number, y: number) => [{ input: "hit", value: 0.7 }, { input: "tapAcross", value: x / FINGER_FAR }, { input: "tapUp", value: -y / FINGER_FAR }];
/** When `on` first holds, in seconds after the tap. */
const spans = (step: ReturnType<typeof scene>, at: readonly [number, number], seconds: number, property = "radius") => {
  const seen = [1, 2, 3, 4].map(() => [] as number[]);
  const was = [0, 0, 0, 0];
  for (let k = 0; k < seconds / DT; k++) {
    const v = step(k < 6 ? tap(...at) : []);
    for (let i = 0; i < 4; i++) {
      const now = v[`dots ${i + 1} dot.${property}`]!;
      if (now > 15 && was[i]! <= 15) seen[i]!.push(k * DT);
      was[i] = now;
    }
  }
  return seen;
};
const said = { x: "px(index)", y: "py(index)" };
const gap = (i: number, j: number) => Math.hypot(X[i]! - X[j]!, Y[i]! - Y[j]!);

test("every shape's contour reaches every other when distance over speed says, by one formula they all share", () => {
  const step = scene({ ...said, radius: "10 + 10 * max(from(0), max(from(1), max(from(2), from(3))))" });
  for (let k = 0; k < 10; k++) step();
  const at: [number, number] = [-90, 0];
  const seen = spans(step, at, 5);
  const first = (j: number) => Math.hypot(X[j]! - at[0], Y[j]! - at[1]) / SPEED;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) if (i !== j) {
      const due = first(j) + (gap(i, j) - 5) / SPEED;
      // Either it starts then, or another's was already over it.
      assert.ok(seen[i]!.some((t) => t <= due + 0.03 && t >= due - 0.11), `${j} to ${i}: due ${due.toFixed(2)}, seen ${seen[i]!.map((t) => t.toFixed(2))}`);
    }
  }
});

test("how many arrive at once is a sum, so a hit is a formula too", () => {
  const count = "from(0) + from(1) + from(2) + from(3)";
  // Four corners of a square, tapped in the middle: at each, the two beside it arrive together.
  const square = { ...functions, px: { params: ["j"], body: "pick(j + 1, -50, 50, 50, -50, 0, 0, 0, 0)" }, py: { params: ["j"], body: "pick(j + 1, -50, -50, 50, 50, 0, 0, 0, 0)" } };
  const step = scene({ ...said, radius: count }, square);
  for (let k = 0; k < 10; k++) step();
  let most = 0;
  for (let k = 0; k < 3 / DT; k++) most = Math.max(most, step(k < 6 ? tap(0, 0) : [])["dots 1 dot.radius"]!);
  assert.equal(most, 2);
});

test("a shape that moves by a formula is met where it is as the contour gets there", () => {
  // The first drifts right at 20 a second, from the tap; the contour starts at the tap's place and catches it.
  const step = scene({ x: "px(index) + 20 * min(tap.ago, 9)", y: "py(index)", radius: `10 + 10 * (tap.ago * ${SPEED} > sqrt((px(index) + 20 * tap.ago - tap.x) * (px(index) + 20 * tap.ago - tap.x) + (py(index) - tap.y) * (py(index) - tap.y)))` });
  for (let k = 0; k < 10; k++) step();
  const seen = spans(step, [-190, 0], 3);
  assert.ok(Math.abs(seen[0]!.at(-1)! - 100 / (SPEED - 20)) < 0.03, `${seen[0]}`);
});

test("where it stops: a second tap takes the first's place, so a contour on its way is lost", () => {
  const step = scene({ ...said, radius: `10 + 10 * (abs(tap.ago * ${SPEED} - sqrt((px(index) - tap.x) * (px(index) - tap.x) + (py(index) - tap.y) * (py(index) - tap.y))) < 5)` });
  for (let k = 0; k < 10; k++) step();
  let reached = false;
  for (let k = 0; k < 4 / DT; k++) {
    const t = k * DT;
    // At the first shape, then a second later at the last. The first tap's contour is due at the last at 2 s.
    const v = step(t < 0.05 ? tap(-90, 0) : t >= 1 && t < 1.05 ? tap(110, 20) : []);
    if (t > 1.8 && t < 2.2 && v["dots 4 dot.radius"]! > 15) reached = true;
  }
  assert.equal(reached, false);
});

test("where it stops: a formula cannot name another shape's value unless it is a neighbour in its own group", () => {
  assert.throws(() => scene({ ...said, radius: "dots.x" }), /not known here/);
  assert.doesNotThrow(() => scene({ x: "px(index)", y: "py(index)", radius: "previous.x" }));
  // Nor is there any word for when another last sounded.
  assert.throws(() => scene({ ...said, radius: "previous.ago" }), /has no "ago"|not known/);
});
