// Which of the drawer's views is in the middle of their row, and where the row
// rests (web/ui/tab-scrub.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { nearest, restsAt } from "../web/ui/tab-scrub.ts";

test("the view in the middle is the one whose centre is nearest, past either end the last there is", () => {
  const centres = [30, 90, 170];
  assert.deepEqual([-50, 59, 61, 129, 131, 900].map((at) => nearest(centres, at)), [0, 0, 1, 1, 2, 2]);
  assert.equal(nearest([], 10), -1);
});

test("with none open the row rests from its start, or in the middle where all of it fits", () => {
  assert.equal(restsAt(200, 700, 400), 400);
  assert.equal(restsAt(200, 500, 400), 350);
});
