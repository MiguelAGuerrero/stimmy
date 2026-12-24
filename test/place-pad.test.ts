// The pad a place is set on (web/ui/visual-controls.ts): the canvas in small, and what the place is measured from.

import { test } from "node:test";
import assert from "node:assert/strict";
import { isAside, measuredFrom, padScale } from "../web/ui/visual-controls.ts";

test("the pad holds the whole canvas, and what is off it, about the canvas's middle", () => {
  const pad = { width: 340, height: 196 };
  const canvas = { width: 390, height: 360 };
  const k = padScale(pad, canvas, []);
  assert.ok(canvas.height * k <= pad.height && canvas.width * k <= pad.width);
  // On the canvas, nothing changes; far off it, the canvas is drawn smaller, so it is still on the pad.
  assert.equal(padScale(pad, canvas, [{ x: -90, y: 20 }]), k);
  const far = padScale(pad, canvas, [{ x: -1200, y: 0 }]);
  assert.ok(far < k && 1200 * far <= pad.width / 2);
});

test("what a place is measured from is said, with where that is when it is not the canvas's middle", () => {
  assert.equal(measuredFrom({ origin: { x: 0, y: 0.1 }, from: "the middle of Scene 1" }), "Measured from the middle of the canvas");
  assert.equal(measuredFrom({ origin: { x: -99, y: 0 }, from: "the middle of Scene 1" }), "Measured from the middle of Scene 1, 99 to the left of the canvas's middle");
  assert.equal(isAside({ origin: { x: 0, y: -3 } }), true);
});
