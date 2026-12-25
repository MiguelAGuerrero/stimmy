// − and + beside a number (web/ui/number.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { nudged, nudgeOf, placeScale } from "../web/ui/number.ts";

test("a nudge is one, or a decimal where there are few units", () => {
  assert.equal(nudgeOf({ min: -180, max: 180 }), 1);
  assert.equal(nudgeOf({ min: 0, max: 24, whole: true }), 1);
  assert.equal(nudgeOf({ min: 0, max: 8, whole: true }), 1);
  assert.equal(nudgeOf({ min: 0.2, max: 20 }), 0.1);
  assert.equal(nudgeOf({ min: 0, max: 1 }), 0.01);
});

test("nudged, a number stops at its ends, but a place goes on", () => {
  const share = { min: 0, max: 1 };
  assert.equal(nudged(0.29, 1, share), 0.3);
  assert.equal(nudged(1, 1, share), 1);
  assert.equal(nudged(0, -1, share), 0);
  // Typed past its end, it is not thrown back by one.
  assert.equal(nudged(1.5, 1, share), 1.5);
  assert.equal(nudged(200, 1, placeScale(0)), 201);
});
