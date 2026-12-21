// The form kind: the superformula's shape (docs/components-plan.md, "Form").

import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, FORMS, formPeak, superformula } from "../src/library/index.ts";
import { ROW, SHAPES } from "../web/render/shapes.ts";

test("no points is a circle: the same radius at every angle", () => {
  for (let j = 0; j < 16; j++) assert.equal(superformula(0, 1, 3, j), 1);
  assert.equal(formPeak(0, 1, 3), 1);
});

test("every preset's farthest point, divided by its peak, is 1", () => {
  for (const [name, f] of Object.entries(FORMS)) {
    let most = 0;
    for (let j = 0; j < 4000; j++) most = Math.max(most, superformula(f.points, f.pinch, f.round, (j / 4000) * 2 * Math.PI) / formPeak(f.points, f.pinch, f.round));
    assert.ok(most > 0.995 && most < 1.0001, `${name}: ${most}`);
  }
});

test("every preset is within the form's ranges", () => {
  const kind = COMPONENTS.form!.properties;
  for (const [name, f] of Object.entries(FORMS)) {
    for (const key of ["points", "pinch", "round"] as const) {
      const range = kind[key]!.range!;
      assert.ok(f[key] >= range.min && f[key] <= range.max, `${name}.${key}`);
    }
  }
});

test("a form's row: the radius over its peak, and its points carrying its turn as a fraction", () => {
  const out = new Float32Array(ROW);
  const flower = FORMS.flower!;
  SHAPES.form!.pack({ "fill.l": 0.5, "fill.c": 0.1, "fill.h": 10, radius: 30, points: 6.2, pinch: flower.pinch, round: flower.round, alpha: 1, angle: 450 }, 0, 0, out, 0);
  assert.ok(Math.abs(out[8]! - 30 / formPeak(6, flower.pinch, flower.round)) < 1e-4);
  assert.equal(Math.floor(out[9]!), 6, "points rounded");
  assert.ok(Math.abs((out[9]! % 1) - 0.25) < 1e-5, `a quarter turn: ${out[9]}`);
  assert.equal(out[2], 32, "its square reaches its radius and a soft edge");
});
