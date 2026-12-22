import assert from "node:assert/strict";
import { test } from "node:test";
import { checkMarks, clipInputs, isSpan, type Mark, type SpanMark } from "../web/sources/clip.ts";
import { apart, denser, everyText, fillable, fillFrom, fillMarks, fillsOf, flipped, keeping, laidOver, newFill, roomOf, stepsOf, trimFills, whatIsLeft, wholeOf, withFill, type Fill } from "../web/sources/fill.ts";
import { drawStrengths } from "../web/sources/marks.ts";
import { trimMarks } from "../web/sources/trim.ts";

const taps: Fill = newFill(1, "hit", 1, 3, 0.5);
const holds: Fill = newFill(2, "note", 0, 4, 0.5);
const builds: Fill = newFill(3, "mod", 0, 4, 0.5);
const lengths = (marks: readonly Mark[]) => marks.map((m) => +((m as SpanMark).end - (m as SpanMark).start).toFixed(3));
const near = (a: number, b: number, by = 0.003) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test("a fill makes ordinary marks, as strong as its curve where they come", () => {
  const marks = fillMarks(taps);
  assert.deepEqual(marks.map((m) => (m as { at: number }).at), [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75]);
  assert.equal(marks[0]!.strength, 0.25);
  near(marks[4]!.strength, 0.625, 0.01);
  assert.ok(marks.every((m) => m.fill === 1));
  assert.deepEqual(checkMarks(marks, 4), []);
  assert.equal(clipInputs(marks, 1.4, 1.6).hit, marks[2]!.strength);
});

test("stretched, a fill keeps its spacing or its count", () => {
  assert.equal(stepsOf({ ...taps, end: 3.5 }).length, 10);
  const counted = keeping(taps, "count");
  assert.equal(stepsOf(counted).length, 8);
  assert.equal(stepsOf({ ...counted, end: 5 }).length, 8);
  near(stepsOf({ ...counted, end: 5 })[1]![0], 1.5);
  // Back to spacing, it is the spacing it had come to.
  near(keeping({ ...counted, end: 5 }, "spacing").every, 0.5);
});

test("spacing on a curve quickens or slows, and fills its stretch", () => {
  const gaps = (spacing: Fill["spacing"]) => stepsOf({ ...holds, keep: "count", count: 8, spacing }).map(([a, b]) => b - a);
  const quick = gaps("in");
  assert.ok(quick.every((g, i) => i === 0 || g < quick[i - 1]!));
  const slow = gaps("out");
  assert.ok(slow.every((g, i) => i === 0 || g > slow[i - 1]!));
  near(quick.reduce((a, b) => a + b), 4);
});

test("on hits, the sound says when and how many", () => {
  const fill: Fill = { ...taps, spacing: "hits", hits: [0.5, 1, 1.4, 2.9, 3, 3.4] };
  assert.deepEqual(stepsOf(fill).map(([a]) => a), [1, 1.4, 2.9]);
  assert.equal(withFill([], { ...fill, hits: [] }, 4), undefined);
});

test("continuous events are one size, fitted to their gaps, or sized by a curve, and never overlap", () => {
  const eased: Fill = { ...holds, keep: "count", count: 8, spacing: "in", share: 1 };
  const same = lengths(fillMarks({ ...eased, size: "same" }));
  assert.ok(Math.max(...same) - Math.min(...same) <= 0.003, String(same));
  const fitted = lengths(fillMarks(eased));
  assert.ok(fitted.every((l, i) => i === 0 || l < fitted[i - 1]!));
  const curved = lengths(fillMarks({ ...holds, size: "curve" }));
  assert.ok(curved.at(-1)! > curved[0]! * 2);
  for (const size of ["same", "gap", "curve"] as const) for (const spacing of ["linear", "in", "out", "smooth"] as const) for (const word of ["note", "mod"]) {
    assert.deepEqual(checkMarks(fillMarks({ ...eased, word, size, spacing, count: 200 }), 4), []);
  }
});

test("an even fill cut short by its end does not make its one size smaller", () => {
  const cut = lengths(fillMarks({ ...holds, end: 1.1, size: "same", share: 1 }));
  assert.deepEqual(cut, [0.25, 0.25, 0.25, 0.25, 0.1]);
});

test("a build-up rises by its own shape to the curve's height", () => {
  const marks = fillMarks(builds) as SpanMark[];
  assert.ok(marks.every((m) => m.strength === 1 && m.rise![0]!.value === 0 && m.rise![0]!.curve === "in"));
  assert.ok(marks.at(-1)!.rise![1]!.value > marks[0]!.rise![1]!.value);
});

test("a mark cut into steps carries its curve, and left whole again has it", () => {
  const mark: SpanMark = { word: "mod", start: 0, end: 2, strength: 1, rise: [{ at: 0, value: 0, curve: "smooth" }, { at: 1, value: 0.9 }] };
  const fill = fillFrom(1, mark, 0.5);
  assert.ok(fillMarks(fill).length > 1);
  assert.deepEqual(wholeOf(fill), mark);
});

test("a tap placed by hand keeps its time; a fill stops at its neighbours", () => {
  const hand: Mark = { word: "hit", at: 1.5, strength: 0.3 };
  const marks = withFill([hand], taps, 4)!;
  assert.deepEqual(marks.filter((m) => !isSpan(m) && m.at === 1.5), [hand]);
  assert.equal(marks.length, 8);
  // Made again, not twice.
  assert.equal(withFill(marks, { ...taps, end: 2 }, 4)!.filter((m) => m.fill === 1).length, 3);
  const others = [{ ...holds, id: 9, start: 3, end: 4 }, { ...builds, id: 8, start: 0, end: 0.5 }, { ...holds, id: 7, start: 0, end: 0.4 }];
  assert.deepEqual(roomOf(others, { ...holds, start: 1, end: 2 }, 5), { lo: 0.4, hi: 3 });
  assert.equal(withFill([{ word: "note", start: 0, end: 0.5, strength: 1 }], holds, 4), undefined);
});

test("laid over events of its kind, a fill takes their place, and no others'", () => {
  const under: Mark[] = [{ word: "hit", at: 0.9, strength: 1 }, { word: "hit", at: 1.3, strength: 1 }, { word: "note", start: 0.5, end: 1.5, strength: 1 }, { word: "hit", at: 1.4, strength: 1, fill: 7 }];
  assert.deepEqual(laidOver(under, taps), [under[0], under[2], under[3]]);
  assert.deepEqual(laidOver(under, { ...holds, start: 1, end: 2 }), [under[0], under[1], under[3]]);
  assert.equal(laidOver(under, { ...holds, start: 1.5, end: 2 }).length, 4);
});

test("strengths drawn by hand leave a fill's alone", () => {
  const marks = withFill([{ word: "hit", at: 0.5, strength: 1 }], taps, 4)!;
  const drawn = drawStrengths(marks, "hit", { at: 0, value: 0.1 }, { at: 4, value: 0.1 });
  assert.equal(drawn[0]!.strength, 0.1);
  assert.deepEqual(drawn.slice(1), marks.slice(1));
});

test("a fill lives as long as its events, and is broken apart when it loses some", () => {
  const marks = withFill([], taps, 4)!;
  assert.equal(fillsOf({ marks, fills: [taps] }).length, 1);
  assert.equal(fillsOf({ marks: [], fills: [taps] }).length, 0);
  assert.ok(whatIsLeft(marks, marks.slice(2)).every((m) => m.fill === undefined));
  assert.ok(whatIsLeft(marks, marks).every((m) => m.fill === 1));
  assert.ok(apart(marks, () => true).every((m) => !("fill" in m)));
});

test("cut with its sound, a fill moves with it; one cut through is broken apart", () => {
  const other: Fill = { ...taps, id: 4, start: 3.2, end: 4 };
  const marks = withFill(withFill([], taps, 4)!, other, 4)!;
  const cut = trimFills([taps, other], trimMarks(marks, 0.5, 3), 0.5, 3);
  assert.deepEqual(cut.fills.map((f) => [f.id, f.start, f.end]), [[1, 0.5, 2.5]]);
  assert.equal(cut.marks.filter((m) => m.fill === 1).length, 8);
  assert.ok(cut.marks.some((m) => m.fill === undefined));
  assert.deepEqual(checkMarks(cut.marks, 3), []);
});

test("more and fewer step through the beat's divisions; a flipped curve falls as it rose", () => {
  assert.equal(everyText(taps.every, 0.5), "½ beat");
  assert.equal(everyText(denser(taps, 1, 0.5).every, 0.5), "⅓ beat");
  assert.equal(everyText(denser(taps, -1, 0.5).every, 0.5), "¾ beat");
  const points = [{ at: 0, value: 0, curve: "in" as const }, { at: 0.25, value: 0.5, curve: "step" as const }, { at: 1, value: 1 }];
  assert.deepEqual(flipped(points), [{ at: 0, value: 1, curve: "step" }, { at: 0.75, value: 0.5, curve: "out" }, { at: 1, value: 0 }]);
  assert.deepEqual(flipped(flipped(points)), points);
  assert.deepEqual(["hit", "note", "mod", "drag", "bend"].filter(fillable), ["hit", "note", "mod"]);
});

test("a long, dense fill stays within what can be made", () => {
  assert.ok(fillMarks({ ...taps, start: 0, end: 60, every: 0.02 }).length <= 200);
});
