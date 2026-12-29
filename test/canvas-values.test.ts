// The values with no edge to drag for, on the canvas (web/ui/canvas-values.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { canvasValues, dragged } from "../web/ui/canvas-values.ts";
import { pulled } from "../web/ui/value-pictures.ts";

const keys = (kind: string, view: "shape" | "look", taken: string[] = []) => canvasValues(view, LIBRARY.components![kind]!.properties, new Set(taken)).map(({ key }) => key);

test("what a shape's box cannot be dragged for has a button, in the view it is a value of", () => {
  assert.deepEqual(keys("form", "shape"), ["points", "pinch", "round", "strokeWidth"]);
  assert.deepEqual(keys("form", "look"), ["fillAmount", "shadowAmount"]);
  assert.ok(keys("path", "look").includes("strokeWidth"), "a layout has no shape of its own: its line is how it looks");
  assert.ok(!keys("form", "shape", ["pinch"]).includes("pinch"), "one of its own handles does it already");
});

test("a button gives what its picture does, for the same drag", () => {
  const { pinch, points } = LIBRARY.components!.form!.properties;
  assert.equal(dragged(0.6, 0, -50, pinch!), pulled(0.6, 50, { min: 0.2, max: 20 }));
  assert.ok(dragged(0.6, 0, -50, pinch!) < 1, "and a small one stays small");
  assert.equal(dragged(5, 34, 0, points!), 7);
  assert.equal(dragged(5, -900, 0, points!), 0);
});
