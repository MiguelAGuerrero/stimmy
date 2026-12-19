import { test } from "node:test";
import assert from "node:assert/strict";
import { cutSamples, quietEnds, trimLevels, trimMarks } from "../web/sources/trim.ts";
import { checkMarks } from "../web/sources/clip.ts";
import { checkLevels } from "../web/sources/levels.ts";

test("trimming keeps the marks inside, cuts those across an edge, and shifts them to start at 0", () => {
  const marks = [
    { word: "hit", at: 1, strength: 1 },
    { word: "hit", at: 15.5, strength: 0.5 },
    { word: "note", start: 14, end: 16, strength: 0.8 },
    { word: "note", start: 17.9, end: 18, strength: 0.8 },
    { word: "note", start: 2, end: 3, strength: 0.8 },
  ];
  const kept = trimMarks(marks, 15, 2.95);
  assert.deepEqual(kept, [
    { word: "hit", at: 0.5, strength: 0.5 },
    { word: "note", start: 0, end: 1, strength: 0.8 },
    { word: "note", start: 2.9, end: 2.95, strength: 0.8 },
  ]);
  assert.deepEqual(checkMarks(kept, 2.95), []);
});

test("trimmed levels keep their value at both new ends", () => {
  const lanes = [
    { word: "expression", points: [{ at: 0, value: 0 }, { at: 10, value: 1 }] },
    { word: "mod", points: [{ at: 2, value: 0.5 }, { at: 6, value: 0.7 }] },
  ];
  const kept = trimLevels(lanes, 5, 3);
  assert.deepEqual(kept[0]!.points, [{ at: 0, value: 0.5 }, { at: 3, value: 0.8 }]);
  assert.deepEqual(kept[1]!.points, [{ at: 0, value: 0.65 }, { at: 1, value: 0.7 }, { at: 3, value: 0.7 }]);
  assert.deepEqual(checkLevels(kept, 3), []);
});

test("quiet ends: from the first loud stretch to the last, with room either side", () => {
  const curve = [...Array(1500).fill(0.001), ...Array(300).fill(0.5), ...Array(10).fill(0)];
  assert.deepEqual(quietEnds(curve), { start: 14.95, end: 18.05 });
  assert.equal(quietEnds(Array(10).fill(0)), undefined);
});

test("a cut is faded at its cut edges only", () => {
  const samples = new Float32Array(1000).fill(1);
  const cut = cutSamples(samples, 1000, 0, 0.5, 0.01);
  assert.equal(cut.length, 500);
  assert.equal(cut[0], 1);
  assert.equal(cut[499], 0);
  const middle = cutSamples(samples, 1000, 0.2, 1, 0.01);
  assert.equal(middle[0], 0);
  assert.equal(middle.at(-1), 1);
});
