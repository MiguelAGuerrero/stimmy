import { test } from "node:test";
import assert from "node:assert/strict";
import { addPoint, checkLevels, drawStroke, followLoudness, levelAt, levelInputs, movePoint, removePoint, withLane } from "../web/sources/levels.ts";
import { volumeCurve } from "../web/sources/analyse.ts";

const ramp = [
  { at: 0.5, value: 0 },
  { at: 1.5, value: 1 },
];

test("a lane's value: held before its first point and after its last, a straight line between", () => {
  assert.equal(levelAt([], 1), undefined);
  assert.equal(levelAt(ramp, 0), 0);
  assert.equal(levelAt(ramp, 1), 0.5);
  assert.equal(levelAt(ramp, 9), 1);
  assert.deepEqual(levelInputs([{ word: "mod", points: ramp }, { word: "bend", points: [] }], 1.25), { mod: 0.75 });
});

test("lanes are checked: their word's shape and range, times inside the clip and in order", () => {
  assert.deepEqual(checkLevels([{ word: "mod", points: ramp }, { word: "bend", points: [{ at: 1, value: -1 }] }], 2), []);
  assert.equal(checkLevels([{ word: "note", points: ramp }], 2).length, 1);
  assert.equal(checkLevels([{ word: "mod", points: [{ at: 1, value: -0.5 }] }], 2).length, 1, "mod is 0 to 1");
  assert.equal(checkLevels([{ word: "mod", points: [{ at: 3, value: 0.5 }] }], 2).length, 1);
  assert.equal(checkLevels([{ word: "mod", points: [...ramp].reverse() }], 2).length, 1);
});

test("points are added, moved between their neighbours, and removed, within the word's range", () => {
  const added = addPoint(ramp, "mod", 1, 2, 2);
  assert.deepEqual(added, [{ at: 0.5, value: 0 }, { at: 1, value: 1 }, { at: 1.5, value: 1 }]);
  assert.deepEqual(addPoint(ramp, "bend", 1.5, -3, 2).at(-1), { at: 1.5, value: -1 }, "replaces the point at that time");
  assert.deepEqual(movePoint(added, "mod", 1, 9, 0.25, 2)[1], { at: 1.49, value: 0.25 });
  assert.deepEqual(removePoint(added, 1), ramp);
  assert.deepEqual(withLane([{ word: "mod", points: ramp }], "mod", []), []);
  assert.deepEqual(checkLevels([{ word: "mod", points: addPoint([], "mod", 5, 0.5, 2.3456) }], 2.3456), []);
});

test("a stroke replaces the points over the time it covers", () => {
  const before = [{ at: 0, value: 0.2 }, { at: 1, value: 0.2 }, { at: 2, value: 0.2 }];
  const stroke = Array.from({ length: 21 }, (_, i) => ({ at: 0.5 + i * 0.05, value: 0.9 }));
  const drawn = drawStroke(before, "mod", stroke, 2);
  assert.equal(drawn[0]!.at, 0);
  assert.equal(drawn.at(-1)!.at, 2);
  assert.ok(!drawn.some((p) => p.at === 1 && p.value === 0.2), "the point under the stroke is gone");
  assert.deepEqual(checkLevels([{ word: "mod", points: drawn }], 2), []);
  assert.equal(levelAt(drawn, 1), 0.9);
});

test("the follower: points that rise and fall with the sound's volume, thinned", () => {
  const rate = 8000;
  const samples = new Float32Array(rate * 2);
  // Silent, then loud for half a second, then quiet.
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    samples[i] = Math.sin(i * 0.3) * (t >= 0.5 && t < 1 ? 0.8 : t >= 1 ? 0.2 : 0);
  }
  const points = followLoudness(volumeCurve(samples, rate), samples.length / rate);
  assert.deepEqual(checkLevels([{ word: "expression", points }], 2), []);
  assert.equal(points[0]!.at, 0);
  assert.ok(levelAt(points, 0.2)! < 0.05);
  assert.ok(levelAt(points, 0.75)! > 0.9);
  assert.ok(Math.abs(levelAt(points, 1.5)! - 0.25) < 0.05);
  assert.ok(points.length < 20, `thinned to ${points.length} points`);
});

test("the follower ends on the sound's own end, even when its length is not a round number", () => {
  for (const length of [2.345, 1.003, 3.3333]) {
    const curve = Array.from({ length: Math.ceil(length / 0.01) }, (_, i) => 0.2 + 0.1 * Math.sin(i / 7));
    const points = followLoudness(curve, length);
    assert.equal(points[0]!.at, 0);
    assert.ok(points.at(-1)!.at <= length, `${points.at(-1)!.at} > ${length}`);
    assert.deepEqual(checkLevels([{ word: "expression", points }], length), []);
  }
});

test("the follower copes with a very long curve", () => {
  const curve = Array.from({ length: 200_000 }, (_, i) => (i % 100) / 100);
  assert.ok(followLoudness(curve, 2000).length > 1);
});

test("a one-hop curve starts at 0", () => {
  const points = followLoudness([0.5], 0.01);
  assert.equal(points[0]!.at, 0);
});
