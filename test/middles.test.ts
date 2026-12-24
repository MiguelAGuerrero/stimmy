// Centre guides (web/ui/middles.ts): what a drag catches on, and the lines shown.

import { test } from "node:test";
import assert from "node:assert/strict";
import { caught, lineLabel, linesAt, spanOf, type Middle } from "../web/ui/middles.ts";

const box = (x: number, y: number, w: number, h: number) => ({ left: x - w, right: x + w, top: y - h, bottom: y + h });
const card: Middle = { label: "card", x: 0, y: 0, box: box(0, 0, 100, 60), holder: true };
const star: Middle = { label: "star", x: -62, y: 22, box: box(-62, 22, 24, 24), holder: false };

test("a drag is caught on the nearest middle within reach, across and down apart", () => {
  assert.deepEqual(caught([card, star], { x: 3, y: 20 }, 7), { x: 0, y: 22 });
  assert.deepEqual(caught([card, star], { x: 12, y: -30 }, 7), { x: 12, y: -30 });
  assert.deepEqual(caught([card], { x: 9, y: 9 }, { x: 5, y: 12 }), { x: 9, y: 0 }, "its own reach each way, as a pad has");
  const near: Middle = { ...star, x: 6 };
  assert.equal(caught([near, card], { x: 5, y: 50 }, 7).x, 6, "the nearer");
  assert.equal(caught([near, card], { x: 3, y: 50 }, 7).x, 0, "what holds it, on a tie");
});

test("what holds it shows its lines all along; one beside it only when near, and two at one place are one", () => {
  const far = linesAt([card, star], { x: 50, y: -40 }, 26);
  assert.deepEqual(far.map((l) => [l.axis, l.at, l.met]), [["x", 0, false], ["y", 0, false]]);
  const on = linesAt([card, star], { x: -62, y: 0 }, 10);
  assert.deepEqual(on.map((l) => [l.axis, l.at, l.met]), [["x", 0, false], ["x", -62, true], ["y", 0, true]]);
  const both = linesAt([card, { ...star, x: 0 }], { x: 0, y: -40 }, 26).filter((l) => l.met);
  assert.equal(both.length, 1);
  assert.equal(lineLabel(both[0]!), "middle of card and star");
});

test("a line runs through all of what holds it, or from one thing to the other", () => {
  const dragged = box(-62, -30, 10, 10);
  const [held, beside] = linesAt([card, star], { x: -62, y: -30 }, 10).filter((l) => l.axis === "x");
  assert.deepEqual(spanOf(held!, dragged), [-60, 60]);
  assert.deepEqual(spanOf(beside!, dragged), [-40, 46]);
});
