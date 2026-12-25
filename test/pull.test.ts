import assert from "node:assert/strict";
import { test } from "node:test";
import { pulled } from "../web/ui/pull.ts";

test("a pull towards the edge puts a drawer away, and one from it brings it back", () => {
  assert.equal(pulled(60, false), true);
  assert.equal(pulled(-60, true), true);
});

test("a short pull, or one the way it already is, changes nothing", () => {
  assert.equal(pulled(10, false), false);
  assert.equal(pulled(-10, true), false);
  assert.equal(pulled(-60, false), false);
  assert.equal(pulled(60, true), false);
});
