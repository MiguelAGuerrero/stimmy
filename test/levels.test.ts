import { test } from "node:test";
import assert from "node:assert/strict";
import { addPoint, checkLevels, nudgeKnob, wobbleFromCrest, wobbleHandles, segmentValue, DENSE, ease, followLoudness, levelAt, levelInputs, movePoint, removePoint, removePoints, moveGroup, setCurve, setCurves, simplify, thinLanes, withLane, type LevelPoint } from "../web/sources/levels.ts";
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
  assert.deepEqual(added, [{ at: 0.5, value: 0 }, { at: 1, value: 1, curve: "smooth" }, { at: 1.5, value: 1 }], "a new point's segment is smooth");
  assert.deepEqual(addPoint(setCurve(ramp, 1, "step"), "bend", 1.5, -3, 2).at(-1), { at: 1.5, value: -1, curve: "step" }, "replaces the point at that time, keeping its curve");
  assert.deepEqual(movePoint(added, "mod", 1, 9, 0.25, 2)[1], { at: 1.49, value: 0.25, curve: "smooth" }, "a moved point keeps its curve");
  assert.deepEqual(removePoint(added, 1), ramp);
  assert.deepEqual(withLane([{ word: "mod", points: ramp }], "mod", []), []);
  assert.deepEqual(checkLevels([{ word: "mod", points: addPoint([], "mod", 5, 0.5, 2.3456) }], 2.3456), []);
});

test("each segment has a curve: linear, ease in, ease out, smooth or step", () => {
  const at = (curve: Parameters<typeof setCurve>[2], t: number) => levelAt(setCurve(ramp, 0, curve), t)!;
  assert.equal(at("linear", 0.75), 0.25);
  assert.ok(at("in", 0.75) < 0.25, "ease in starts slow");
  assert.ok(at("out", 0.75) > 0.25, "ease out starts fast");
  assert.equal(at("smooth", 1), 0.5, "smooth is half way at half time");
  assert.ok(at("smooth", 0.6) < 0.1 && at("smooth", 1.4) > 0.9);
  assert.equal(at("step", 1.49), 0, "step holds");
  assert.equal(at("step", 1.5), 1, "then jumps at the next point");
  for (const curve of ["linear", "in", "out", "smooth", "step"] as const) assert.equal(ease(curve, 1), 1);
  assert.deepEqual(checkLevels([{ word: "mod", points: setCurve(ramp, 0, "smooth") }], 2), []);
  assert.equal(checkLevels([{ word: "mod", points: [{ at: 0, value: 0, curve: "wobbly" as "linear" }] }], 2).length, 1);
});

test("a dense lane is simplified to a few points with curves, close to what it was", () => {
  // A smooth rise drawn as 100 points, then flat.
  const dense: LevelPoint[] = Array.from({ length: 101 }, (_, i) => {
    const f = Math.min(1, i / 50);
    return { at: i / 50, value: Math.round(f * f * (3 - 2 * f) * 100) / 100 };
  });
  const few = simplify(dense, "mod");
  assert.ok(few.length <= 4, `${few.length} points`);
  assert.equal(few[0]!.curve, "smooth");
  for (const p of dense) assert.ok(Math.abs(levelAt(few, p.at)! - p.value) <= 0.06 + 1e-9, `${p.at}`);
  assert.deepEqual(checkLevels([{ word: "mod", points: few }], 2), []);
  // Only dense lanes are thinned; a lane already few is left as it is.
  const lanes = [{ word: "mod", points: ramp }];
  assert.equal(thinLanes(lanes), lanes);
  assert.ok(thinLanes([{ word: "mod", points: dense }])[0]!.points.length <= DENSE);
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
  assert.ok(Math.abs(levelAt(points, 1.5)! - 0.25) < 0.07);
  assert.ok(points.length <= 8, `thinned to ${points.length} points`);
  assert.ok(followLoudness(volumeCurve(samples, rate), 2, "few").length <= points.length);
  assert.ok(followLoudness(volumeCurve(samples, rate), 2, "many").length >= points.length);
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

test("several points move, are removed and take a curve together", () => {
  const points = [{ at: 0, value: 0 }, { at: 1, value: 0.2 }, { at: 1.5, value: 0.4 }, { at: 3, value: 0.9 }];
  const moved = moveGroup(points, "mod", [1, 2], 0.5, 0.1, 4);
  assert.deepEqual(moved.map((p) => [p.at, p.value]), [[0, 0], [1.5, 0.3], [2, 0.5], [3, 0.9]]);
  const held = moveGroup(points, "mod", [1, 2], 9, 9, 4);
  assert.equal(held[2]!.at, 2.99, "stops short of the point left behind");
  assert.equal(held[1]!.at, 2.49, "and they keep their spacing");
  assert.equal(held[1]!.value, 1, "each value within the range");
  assert.equal(moveGroup(points, "mod", [0], -5, 0, 4)[0]!.at, 0, "not before the start");
  assert.deepEqual(checkLevels([{ word: "mod", points: held }], 4), []);
  assert.deepEqual(removePoints(points, [1, 2]), [points[0], points[3]]);
  assert.deepEqual(setCurves(points, [0, 2], "step").map((p) => p.curve), ["step", undefined, "step", undefined]);
});

test("a wobble swings about the smooth line from one point to the next, dies away, and lands on the next", async () => {
  const { segmentValue, levelAt, setWobble, checkLevels, WOBBLE, setCurve, simplify } = await import("../web/sources/levels.ts");
  const a = { at: 0, value: 0.8, curve: "wobble" as const, wobble: { cycles: 4, depth: 0.2, damping: 0 } };
  const b = { at: 1, value: 0.2 };
  assert.equal(segmentValue(a, b, 0), 0.8, "starts on its point");
  assert.ok(Math.abs(segmentValue(a, b, 1) - 0.2) < 1e-9, "lands on the next");
  // A quarter of the first swing: above the centre line by about the depth.
  const centre = 0.8 + (0.2 - 0.8) * (0.0625 * 0.0625 * (3 - 2 * 0.0625));
  assert.ok(Math.abs(segmentValue(a, b, 0.0625) - centre - 0.2) < 0.01);
  // Damped, a later swing is smaller than an early one.
  const damped = { ...a, wobble: { cycles: 4, depth: 0.2, damping: 3 } };
  const swing = (p: typeof a, f: number) => Math.abs(segmentValue(p, b, f) - (0.8 - 0.6 * f * f * (3 - 2 * f)));
  assert.ok(swing(damped, 0.8125) < swing(damped, 0.0625) / 4);
  // levelAt plays it; knobs are kept within their ranges; checked; the follower never guesses one.
  assert.equal(levelAt([a, b], 0.5), segmentValue(a, b, 0.5));
  const turned = setWobble([a, b], 0, { depth: 9 });
  assert.equal(turned[0]!.wobble!.depth, 0.5);
  assert.equal(setCurve([{ at: 0, value: 0 }, b], 0, "wobble")[0]!.wobble ?? WOBBLE, WOBBLE);
  assert.deepEqual(checkLevels([{ word: "mod", points: [{ ...a, wobble: { cycles: 99, depth: 0.1, damping: 1 } }, b] }], 2).length, 1);
  const dense = Array.from({ length: 50 }, (_, i) => ({ at: i / 50, value: Math.abs(Math.sin(i / 3)) }));
  assert.ok(simplify(dense, "mod").every((p) => p.curve !== "wobble"));
});

test("a wobble swinging past the range is kept inside it as it plays", async () => {
  const { levelInputs } = await import("../web/sources/levels.ts");
  const lane = { word: "mod", points: [{ at: 0, value: 0.98, curve: "wobble" as const, wobble: { cycles: 2, depth: 0.5, damping: 0 } }, { at: 1, value: 0.98 }] };
  for (let t = 0; t <= 1; t += 0.01) {
    const v = levelInputs([lane], t)["mod"]!;
    assert.ok(v >= 0 && v <= 1);
  }
});

test("a wobble's handles: its crest and tail sit on its curve and envelope, and dragging them gives the knobs", () => {
  const b: LevelPoint = { at: 2, value: 0 };
  const w = { cycles: 4, depth: 0.15, damping: 2 };
  const a: LevelPoint = { at: 0, value: 0.7, curve: "wobble", wobble: w };
  const { crest } = wobbleHandles(a, b);
  // The crest is a quarter swing in, on the curve itself.
  assert.equal(crest.f, 1 / 16);
  assert.ok(Math.abs(segmentValue(a, b, crest.f) - crest.value) < 1e-9);
  // Left where it is, it gives the same knobs.
  assert.deepEqual(wobbleFromCrest(a, b, w, 0, crest.value), { cycles: 4, depth: 0.15 });
  // Two steps toward the start: a cycle more. Higher: deeper.
  const moved = wobbleFromCrest(a, b, w, 2, crest.value + 0.05);
  assert.equal(moved.cycles, 5);
  assert.ok(moved.depth > 0.15);
  // Each stays in its knob's range.
  assert.deepEqual(wobbleFromCrest(a, b, w, -40, -5), { cycles: 0.5, depth: 0 });
  assert.equal(nudgeKnob("damping", 2, 6), 2.6);
  assert.equal(nudgeKnob("damping", 2, 200), 8);
  assert.equal(nudgeKnob("damping", 2, -200), 0);
});
