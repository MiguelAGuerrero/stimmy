import { test } from "node:test";
import assert from "node:assert/strict";
import { createPool, instantiate, isLive, stepPool, wake } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { RING } from "../web/entities/ring.ts";

const ringPatch = instantiate(RING, [], LIBRARY).patch;
const RING_LIFE = 1;

const near = (actual: number | undefined, expected: number, tolerance = 1e-9) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < tolerance, `${actual} is not ${expected}`);

const values = (pool: ReturnType<typeof createPool>, i: number) => pool.instances[i]!.state.values;

test("every ring starts resting and invisible", () => {
  const pool = createPool(ringPatch, 4, RING_LIFE);
  stepPool(pool, 0.1);
  for (let i = 0; i < 4; i++) {
    assert.ok(!isLive(pool, pool.instances[i]!));
    assert.equal(values(pool, i)["ring.alpha"], 0);
  }
});

test("a woken ring starts where it was woken, grows and fades over its life, then rests", () => {
  const pool = createPool(ringPatch, 4, RING_LIFE);
  const i = wake(pool, { from: 90 });
  stepPool(pool, 0.001);
  near(values(pool, i)["ring.radius"], 90, 0.5);
  near(values(pool, i)["ring.alpha"], 1, 0.01);
  for (let t = 0; t < 499; t++) stepPool(pool, 0.001);
  const half = { ...values(pool, i) };
  assert.ok(half["ring.radius"]! > 150 && half["ring.radius"]! < 210, `half way: ${half["ring.radius"]}`);
  assert.ok(half["ring.alpha"]! > 0 && half["ring.alpha"]! < 0.5, `half way: ${half["ring.alpha"]}`);
  for (let t = 0; t < 500; t++) stepPool(pool, 0.001);
  assert.ok(!isLive(pool, pool.instances[i]!));
  assert.equal(values(pool, i)["ring.alpha"], 0);
  near(values(pool, i)["ring.radius"], 210);
});

test("its starting value holds steady for its whole life", () => {
  const pool = createPool(ringPatch, 1, RING_LIFE);
  wake(pool, { from: 50 });
  for (let t = 0; t < 5; t++) stepPool(pool, 0.1);
  near(pool.instances[0]!.state.nodes.origin!.output, 50);
});

test("waking claims free rings first, then recycles the one woken longest ago", () => {
  const pool = createPool(ringPatch, 3, RING_LIFE);
  assert.deepEqual([0, 1, 2].map(() => wake(pool, { from: 80 })), [0, 1, 2]);
  stepPool(pool, 0.1);
  assert.equal(wake(pool, { from: 120 }), 0, "all live: the oldest is recycled");
  stepPool(pool, 0.001);
  near(values(pool, 0)["ring.radius"], 120, 1);
  near(values(pool, 0)["ring.alpha"], 1, 0.1);
  assert.equal(wake(pool, { from: 80 }), 1);
});

test("a ring frees itself when its life is over", () => {
  const pool = createPool(ringPatch, 2, RING_LIFE);
  wake(pool, { from: 80 });
  for (let t = 0; t < 6; t++) stepPool(pool, 0.1);
  wake(pool, { from: 80 });
  for (let t = 0; t < 5; t++) stepPool(pool, 0.1);
  assert.ok(!isLive(pool, pool.instances[0]!), "ring 0 has finished");
  assert.equal(wake(pool, { from: 80 }), 0, "so it is free again before ring 1");
});

test("only live rings are stepped", () => {
  const pool = createPool(ringPatch, 2, RING_LIFE);
  wake(pool, { from: 80 });
  for (let t = 0; t < 3; t++) stepPool(pool, 0.1);
  near(pool.instances[0]!.state.time, 0.3);
  assert.equal(pool.instances[1]!.state.time, 0);
});

test("a pool is checked when it is made", () => {
  assert.throws(() => createPool(ringPatch, 0, 1), /size of 1 or more/);
  assert.throws(() => createPool(ringPatch, 2, 0), /lifetime above 0/);
});
