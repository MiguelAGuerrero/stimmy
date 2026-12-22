import { test } from "node:test";
import assert from "node:assert/strict";
import { cutSamples, inPart, quietEnds, trimLevels, trimMarks, withoutQuiet } from "../web/sources/trim.ts";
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

test("without its quiet ends: within the part given, nothing when there is none to trim or too little left", () => {
  const curve = [...Array(100).fill(0), ...Array(100).fill(0.5), ...Array(100).fill(0)];
  assert.deepEqual(withoutQuiet(curve, { start: 0, end: 3 }), { start: 0.95, end: 2.05 });
  assert.deepEqual(withoutQuiet(curve, { start: 2, end: 5 }), { start: 2.95, end: 4.05 });
  assert.equal(withoutQuiet(Array(300).fill(0.5), { start: 0, end: 3 }), "none");
  assert.equal(withoutQuiet(Array(300).fill(0), { start: 0, end: 3 }), "silent");
  assert.equal(withoutQuiet([1, ...Array(300).fill(0)], { start: 0, end: 3.01 }), "none", "a click alone is under the shortest sound");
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

test("a trim narrows the part that plays, keeping the rest; all of it is no part", async () => {
  const { setPart, partOf, isWhole, SHORTEST_SOUND } = await import("../web/sources/trim.ts");
  assert.deepEqual(setPart(4, 3, 1), { part: { start: 1, end: 3 } }, "either way round");
  assert.deepEqual(setPart(4, -1, 9), { part: undefined }, "all of it, and beyond: no part");
  assert.deepEqual(setPart(4, 1, 1 + SHORTEST_SOUND / 2), { tooShort: true });
  assert.deepEqual(partOf({ length: 4 }), { start: 0, end: 4 });
  assert.deepEqual(partOf({ length: 4, part: { start: 1, end: 2 } }), { start: 1, end: 2 });
  assert.ok(isWhole({ start: 0, end: 4 }, 4) && !isWhole({ start: 0.5, end: 4 }, 4));
});

test("the marks heard in a part: moments within it, holds cut at its edges, none moved", async () => {
  const { marksIn } = await import("../web/sources/trim.ts");
  const marks = [
    { word: "hit", at: 0.5, strength: 1 },
    { word: "hit", at: 1.5, strength: 1 },
    { word: "note", start: 0.2, end: 1.8, strength: 1 },
    { word: "note", start: 2.5, end: 3, strength: 1 },
  ];
  const heard = marksIn(marks, { start: 1, end: 2 });
  assert.deepEqual(heard, [
    { word: "hit", at: 1.5, strength: 1 },
    { word: "note", start: 1, end: 1.8, strength: 1 },
  ]);
  assert.equal(marksIn(marks, { start: 0, end: 4 })[0], marks[0], "a mark inside is the same mark");
});

test("Clear all has something to clear when any of marks, levels, markers or a part is there", async () => {
  const { hasEdits } = await import("../web/sources/trim.ts");
  assert.equal(hasEdits({ marks: [] }), false);
  assert.equal(hasEdits({ marks: [], levels: [], markers: [], part: undefined }), false);
  assert.equal(hasEdits({ marks: [{}] }), true);
  assert.equal(hasEdits({ marks: [], levels: [{}] }), true);
  assert.equal(hasEdits({ marks: [], markers: [0.5] }), true);
  assert.equal(hasEdits({ marks: [], part: { start: 0.2, end: 1 } }), true);
});

test("a mark is in a part when any of it shows there", () => {
  const part = { start: 10, end: 20 };
  const hold = (start: number, end: number) => ({ word: "note", start, end, strength: 1 });
  const beat = (at: number) => ({ word: "hit", at, strength: 1 });
  assert.deepEqual([9.99, 10, 20, 20.01].map((at) => inPart(beat(at), part)), [false, true, true, false]);
  assert.deepEqual([hold(8, 10), hold(8, 11), hold(5, 25), hold(19, 22), hold(20, 22)].map((m) => inPart(m, part)), [false, true, true, true, false]);
});
