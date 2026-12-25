// A scene's undo history, kept over a reload (web/undo-kept.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { kept, readBack } from "../web/undo-kept.ts";

test("a history is kept as it is, and only as much as there is room for, nearest where it is at", () => {
  assert.deepEqual(kept({ states: ["a", "b", "c"], at: 1 }), { states: ["a", "b", "c"], at: 1 });
  const many = Array.from({ length: 250 }, (_, k) => String(k));
  const last = kept({ states: many, at: 249 });
  assert.equal(last.states.length, 100);
  assert.equal(last.states[last.at], "249");
  const big = ["a", "b", "c"].map((it) => it.repeat(1_900_000));
  const some = kept({ states: big, at: 2 });
  assert.deepEqual([some.states.length, some.at, some.states[some.at] === big[2]], [2, 1, true]);
  assert.deepEqual(kept({ states: ["x".repeat(5_000_000)], at: 0 }).at, 0, "where it is at, always");
});

test("a history is read back only for the scene as it is now", () => {
  assert.deepEqual(readBack({ states: ["a", "b"], at: 1, changed: 5 }, "b"), { states: ["a", "b"], at: 1 });
  assert.equal(readBack({ states: ["a", "b"], at: 1 }, "a"), undefined, "changed elsewhere since");
  for (const wrong of [undefined, null, "a", { states: "ab", at: 0 }, { states: [1], at: 0 }, { states: ["a"] }]) assert.equal(readBack(wrong, "a"), undefined);
});
