import { test } from "node:test";
import assert from "node:assert/strict";
import { createFingerTaps } from "../web/ui/finger-taps.ts";

/** `count` fingers down 0.02 s apart and up at `ends`, `moved` how far the last went. */
function tapped(count: number, { ends = 0.2, moved = 3, counts = true, taken = false, spoil = false } = {}) {
  const taps = createFingerTaps();
  for (let id = 0; id < count; id++) taps.down(id, id * 60, 0, id * 0.02, counts || id !== count - 1);
  taps.move(count - 1, (count - 1) * 60 + moved, 0);
  if (spoil) taps.spoil();
  const said = Array.from({ length: count }, (_, id) => taps.up(id, ends, taken && id === 0));
  assert.ok(said.slice(0, -1).every((one) => one === undefined), "only as the last lifts");
  assert.equal(taps.several, count > 1);
  return said.at(-1);
}

test("fingers tapped together are counted as the last lifts", () => {
  assert.deepEqual([1, 2, 3, 4].map((count) => tapped(count)), [undefined, 2, 3, 4]);
});

test("no tap: held, moved, one of them elsewhere, taken away, or doing something else", () => {
  for (const how of [{ ends: 0.5 }, { moved: 20 }, { counts: false }, { taken: true }, { spoil: true }]) assert.equal(tapped(2, how), undefined);
});

test("a tap after one that was spoiled is a tap", () => {
  const taps = createFingerTaps();
  taps.down(1, 0, 0, 0, false);
  assert.equal(taps.up(1, 0.1), undefined);
  taps.down(2, 0, 0, 1, true);
  taps.down(3, 60, 0, 1, true);
  taps.up(2, 1.1);
  assert.equal(taps.up(3, 1.1), 2);
});
