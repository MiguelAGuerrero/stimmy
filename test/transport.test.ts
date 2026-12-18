// The transport's clock: the scene's time as minutes, seconds and tenths.

import { test } from "node:test";
import assert from "node:assert/strict";
import { clock } from "../web/ui/transport.ts";

test("the clock reads minutes, seconds and tenths, rounding down", () => {
  assert.equal(clock(0), "0:00.0");
  assert.equal(clock(9.99), "0:09.9");
  assert.equal(clock(61.25), "1:01.2");
  assert.equal(clock(600), "10:00.0");
});
