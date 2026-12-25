import { test } from "node:test";
import assert from "node:assert/strict";
import { createTwoFingers } from "../web/two-fingers.ts";

const at = (...places: [number, number][]) => new Map(places.map(([x, y], k) => [`f${k}`, { x, y }]));
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a}, not ${b}`);

test("two fingers: nothing with one, a pinch by how far apart they went, a twist by how far round", () => {
  const two = createTwoFingers();
  assert.equal(two("it", at([0, 0])), undefined);
  assert.deepEqual(two("it", at([-50, 0], [50, 0])), { pinch: 0, twist: 0 });
  near(two("it", at([-100, 0], [100, 0]))!.pinch, 0.5);
  near(two("it", at([-25, 0], [25, 0]))!.pinch, -0.5);
  near(two("it", at([0, -50], [0, 50]))!.twist, 0.5);
  // One lifted and put down again begins again.
  two("it", at([0, -50]));
  assert.deepEqual(two("it", at([0, -50], [0, 80])), { pinch: 0, twist: 0 });
});

test("two fingers: past half a turn a twist is still that way round", () => {
  const two = createTwoFingers();
  let last = 0;
  for (let k = 0; k <= 24; k++) {
    const way = (k / 24) * 1.5 * Math.PI;
    const now = two("it", at([0, 0], [80 * Math.cos(way), 80 * Math.sin(way)]))!.twist;
    assert.ok(now >= last - 1e-9);
    last = now;
  }
  assert.equal(last, 1);
});

test("every scene hears a pinch and a twist, one kept before they were heard too", async () => {
  const { DEFAULT_INPUTS, soundWords, TWO_FINGERS } = await import("../web/vocabulary.ts");
  const { plainly } = await import("../web/scenes/mine.ts");
  const older = Object.fromEntries(Object.entries(DEFAULT_INPUTS).filter(([name]) => !Object.hasOwn(TWO_FINGERS, name)));
  const read = plainly({ inputs: older, entities: {} });
  for (const name of Object.keys(TWO_FINGERS)) {
    assert.ok(Object.hasOwn(read.inputs!, name), name);
    assert.ok(!soundWords().includes(name), `no sound is marked with ${name}`);
  }
});
