// Add's library in columns (web/ui/add-columns.ts): a picture of each entry worked out from what it makes, and rows that let all of it be seen.

import assert from "node:assert/strict";
import { test } from "node:test";

import { LIBRARY } from "../src/library/index.ts";
import { isCurve } from "../src/scene/index.ts";
import { pictureLines, rowsOf } from "../web/ui/add-columns.ts";
import { entriesIn, rootFor, shapesIn } from "../web/ui/compose.ts";

test("every shape, design and path of the library has a picture, inside its box", () => {
  for (const group of ["shape", "composition", "place"] as const) {
    for (const [name, entry] of entriesIn(LIBRARY, group).filter(([, it]) => it.container === undefined)) {
      const root = rootFor(name, entry);
      const picture = pictureLines(root, LIBRARY);
      assert.ok(picture !== undefined, name);
      const numbers = `${picture.filled}${picture.open}`.replace(/h0/g, "").match(/-?\d+(\.\d+)?/g)!.map(Number);
      assert.ok(numbers.every((n) => n >= 1.9 && n <= 18.1), name);
      assert.equal(picture.look === "dots", group === "place" && !isCurve(root, LIBRARY), name);
    }
  }
});

test("no two shapes have the same picture", () => {
  const all = shapesIn(LIBRARY).map(([name, entry]) => JSON.stringify(pictureLines(rootFor(name, entry), LIBRARY)));
  assert.equal(new Set(all).size, all.length);
});

test("a stack's rows count its headings after the first", () => {
  assert.deepEqual(rowsOf([{ across: 2, counts: [15, 1] }, { across: 2, counts: [14] }, { across: 1, counts: [10] }]), [10, 7, 10]);
});
