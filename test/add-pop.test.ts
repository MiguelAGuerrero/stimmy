// Where Add's card goes by the button that asked for it (web/ui/add-pop.ts).

import assert from "node:assert/strict";
import { test } from "node:test";

import { spotBy } from "../web/ui/add-pop.ts";

const at = (left: number, top: number, wide = 36, high = 36) => ({ left, top, right: left + wide, bottom: top + high });

test("from a panel at the left it is just right of the button, its top at the button's", () => {
  assert.deepEqual(spotBy(at(199, 50), 392, { width: 1440, height: 900 }), { left: 243, top: 50, room: 842 });
});

test("elsewhere it is just under the button, inside the window; over it where there is more room", () => {
  const view = { width: 1000, height: 760 };
  assert.deepEqual(spotBy(at(960, 83), 392, view), { left: 600, top: 127, room: 625 });
  assert.deepEqual(spotBy(at(700, 600, 120), 392, view), { left: 564, bottom: 168, room: 584 });
});

test("it always has room, however low the button is", () => {
  for (let top = 0; top <= 700; top += 20) for (const left of [0, 180, 500, 950]) {
    const { room, left: x } = spotBy(at(left, top), 392, { width: 1000, height: 760 });
    assert.ok(room >= 340, `${left}, ${top}: ${room}`);
    assert.ok(x >= 0 && x + 392 <= 1000);
  }
});
