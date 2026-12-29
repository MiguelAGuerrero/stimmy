import assert from "node:assert/strict";
import { test } from "node:test";
import { keptClear } from "../web/room.ts";

const phone = { sideways: false, desk: false, effects: false, raised: 0 };

test("the canvas is kept clear of the tools along the scene's foot, however small the view", () => {
  for (const [width, height] of [[320, 220], [393, 340], [820, 800]] as const) {
    assert.ok(keptClear({ width, height }, phone).foot >= 8 + 40 + 8);
    assert.ok(keptClear({ width, height }, { ...phone, desk: true }).foot >= 8 + 40 + 8);
  }
});

test("a scene with effects keeps clear of their button at the top, but on a phone on its side", () => {
  const room = { width: 393, height: 340 };
  assert.ok(keptClear(room, { ...phone, effects: true }).top >= 12 + 40 + 8);
  assert.deepEqual(keptClear(room, { ...phone, sideways: true, effects: true }), { side: 60, top: 16, foot: 16 });
});

test("as the drawer goes to its highest, the tools' room is given back evenly", () => {
  const room = { width: 393, height: 340 };
  const [low, half, high] = [0, 0.5, 1].map((raised) => keptClear(room, { ...phone, raised }).foot) as [number, number, number];
  assert.equal(half, (low + high) / 2);
  assert.ok(high <= 20);
});
