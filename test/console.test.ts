// The Console's bookkeeping: what to add to its list and what to take off.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createLog } from "../web/ui/console.ts";

test("the log keeps the last few, and says once what was added and evicted", () => {
  const log = createLog<number>(3);
  for (const n of [1, 2]) log.add(n);
  assert.deepEqual(log.take(), { added: [1, 2], evicted: [] });
  assert.deepEqual(log.take(), { added: [], evicted: [] });
  for (const n of [3, 4, 5]) log.add(n);
  assert.deepEqual(log.entries, [3, 4, 5]);
  // 1 and 2 were shown, so their rows go; 3, 4 and 5 are new.
  assert.deepEqual(log.take(), { added: [3, 4, 5], evicted: [1, 2] });
});

test("an entry evicted before it was ever taken was never shown", () => {
  const log = createLog<number>(2);
  log.add(1);
  log.take();
  for (const n of [2, 3, 4, 5]) log.add(n);
  assert.deepEqual(log.take(), { added: [4, 5], evicted: [1] });
  log.add(6);
  log.clear();
  assert.deepEqual(log.take(), { added: [], evicted: [] });
  assert.deepEqual(log.entries, []);
});
