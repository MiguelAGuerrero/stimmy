// An image pictured in the drawer as the shader draws it (web/ui/image-face.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageOf } from "../src/library/index.ts";
import { coverLeft, tablesOf } from "../web/ui/image-face.ts";

test("an image goes from its dark side's colour to its light side's as light falls on it", () => {
  const tables = tablesOf({ picture: imageOf("heart") }, "#ff8000", "#200040").map((one) => one.split(" ").map(Number));
  assert.deepEqual(tables.map((one) => Math.round(one[0]! * 255)), [0x20, 0, 0x40]);
  assert.deepEqual(tables.map((one) => Math.round(one.at(-1)! * 255)), [0xff, 0x80, 0]);
  assert.ok(tables[0]!.every((v, k, all) => k === 0 || v >= all[k - 1]!));
});

test("a surface that shines turns between the two as its light moves", () => {
  const at = (shine: number) => tablesOf({ picture: imageOf("opal"), shine }, "#ffffff", "#000000")[0].split(" ").map(Number);
  assert.deepEqual([at(0)[0], at(0.5)[0]], [0, 1]);
});

test("whole until it dissolves, then its thinnest parts go first, and nothing covers more than all", () => {
  for (const cover of [0, 0.2, 0.7, 1]) assert.equal(coverLeft(cover, 0), cover);
  assert.ok(coverLeft(0.2, 0.5) / 0.2 < coverLeft(0.9, 0.5) / 0.9);
  assert.ok(coverLeft(1, 0.3) <= 1);
});
