// The launcher (web/ui/launcher.ts): what an address opens, and the order of one's own scenes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { askedScene } from "../web/scenes/index.ts";
import { firstToDraw, mineByChanged } from "../web/ui/launcher.ts";

test("an address that names a scene opens it; none, or one there is not, opens the launcher", () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "location");
  const at = (search: string) => {
    Object.defineProperty(globalThis, "location", { value: { search }, configurable: true });
    return askedScene();
  };
  try {
    assert.equal(at("?scene=lotus"), "lotus");
    assert.equal(at(""), undefined);
    assert.equal(at("?scene=mine-99"), undefined, "deleted since");
    assert.equal(at("?scene=toString"), undefined);
  } finally {
    if (was === undefined) delete (globalThis as { location?: unknown }).location;
    else Object.defineProperty(globalThis, "location", was);
  }
});

test("one's own scenes: the last changed first", () => {
  assert.deepEqual(mineByChanged({ "mine-1": { changed: 5 }, "mine-2": { changed: 9 }, "mine-3": { changed: 1 } }), ["mine-2", "mine-1", "mine-3"]);
});

test("of the cards waiting for their pictures, the first in view is drawn first, then the nearest", () => {
  const at = (top: number) => ({ top, bottom: top + 150 });
  assert.equal(firstToDraw([at(-400), at(900), at(100), at(300)], 800), 2);
  assert.equal(firstToDraw([at(-400), at(900)], 800), 1);
  assert.equal(firstToDraw([at(-100), at(100)], 800), 0);
  assert.equal(firstToDraw([], 800), -1);
});
