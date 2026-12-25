// How the pieces of a path's stroke meet (web/render/draw.ts, `joinsOf`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { joinsOf } from "../web/render/draw.ts";
import { ROUND_END } from "../web/render/shapes.ts";

const round = (n: number, r: number) => Array.from({ length: n + 1 }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * (i % n)) / n), y: r * Math.sin((2 * Math.PI * (i % n)) / n) }));

test("round a circle every piece is cut half way to the next, its first and last too", () => {
  const joins = joinsOf(round(60, 80), 6);
  for (const join of joins) assert.ok(Math.abs(join - Math.tan(Math.PI / 60)) < 1e-9);
});

test("a corner and an open end are round, and so is a bend tighter than the stroke is wide", () => {
  assert.deepEqual(joinsOf([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }], 6), [ROUND_END, ROUND_END, ROUND_END]);
  assert.deepEqual(joinsOf([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }], 6), [ROUND_END, 0, ROUND_END]);
  assert.ok(joinsOf(round(60, 5), 40).every((join) => join === ROUND_END));
});
