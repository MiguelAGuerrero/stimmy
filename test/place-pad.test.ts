// Where a place is measured from (web/ui/visual-controls.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { isAside } from "../web/ui/visual-controls.ts";

test("a place measured from somewhere other than the canvas's middle needs saying", () => {
  assert.equal(isAside({ origin: { x: 0, y: 0.1 } }), false);
  assert.equal(isAside({ origin: { x: 0, y: -3 } }), true);
});
