import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMarks, clipInputs, type Mark, type SpanMark } from "../web/sources/clip.ts";
import { addSpan, moveEdge } from "../web/sources/marks.ts";
import { ACROSS, addPathPoint, dragAt, drawnPath, movePathPoint, placeAt, removePathPoint, type PathPoint } from "../web/sources/path.ts";
import { marksIn, trimMarks } from "../web/sources/trim.ts";
import { plainly } from "../web/scenes/mine.ts";
import { SCENE } from "../web/scene.ts";
import { DEFAULT_INPUTS, eventOf, givenBy, soundWords } from "../web/vocabulary.ts";

const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const drag: SpanMark = { word: "drag", start: 1, end: 3, strength: 1, path: ACROSS };
const at = (marks: readonly Mark[], t: number) => clipInputs(marks, t - 0.01, t);

test("a drag is a continuous event with a path, giving where it is and how fast", () => {
  assert.deepEqual(eventOf("drag"), { kind: "continuous", attributes: ["path"] });
  assert.deepEqual(givenBy("drag"), ["drag", "dragAcross", "dragUp", "dragSpeed"]);
  assert.ok(soundWords().includes("drag") && !soundWords().includes("dragUp"), "marked as one, not four");
  const made = addSpan([], "drag", 1, 3, 4)!;
  assert.deepEqual(made, [drag]);
  assert.deepEqual((moveEdge(made, 0, "end", 2, 4)![0] as SpanMark).path, ACROSS, "it stretches with its edges");
});

test("played, it goes across from -1 to 1, evenly, and lets go", () => {
  near(at([drag], 1).dragAcross!, -1);
  near(at([drag], 2).dragAcross!, 0);
  near(at([drag], 2.5).dragAcross!, 0.5);
  assert.equal(at([drag], 2).drag, 1);
  // Two radii in two seconds, of four a second at full.
  for (const t of [1, 2, 2.9]) near(at([drag], t).dragSpeed!, 0.25);
  assert.deepEqual(at([drag], 3), { drag: 0, dragAcross: 0, dragUp: 0, dragSpeed: 0 });
  assert.equal(dragAt({ ...drag, end: 1.1 }, 1.05).speed, 1, "never more than full");
});

test("a path goes through its points and never off the shape", () => {
  const path: PathPoint[] = [{ at: 0, x: -1, y: -1 }, { at: 0.2, x: 1, y: 1 }, { at: 0.5, x: 1, y: -1 }, { at: 1, x: 0, y: 0 }];
  for (const p of path) assert.deepEqual(placeAt(path, p.at), { x: p.x, y: p.y });
  for (let f = 0; f <= 1; f += 0.01) assert.ok(Math.abs(placeAt(path, f).x) <= 1 && Math.abs(placeAt(path, f).y) <= 1);
});

test("points are moved between their neighbours, added on the path and taken away", () => {
  const { path, index } = addPathPoint(ACROSS);
  assert.deepEqual([path[index], index], [{ at: 0.5, x: 0, y: 0 }, 1]);
  assert.deepEqual(movePathPoint(path, 1, { at: 2, y: 3 })[1], { at: 0.98, x: 0, y: 1 });
  assert.equal(movePathPoint(path, 0, { at: 0.4, x: 0.5 })[0]!.at, 0, "the ends are the drag's own");
  assert.deepEqual(removePathPoint(path, 0).map((p) => p.at), [0, 1]);
  assert.equal(removePathPoint(ACROSS, 0), ACROSS, "two are left");
});

test("drawn with a finger, a few points keep to where it was at every moment", () => {
  // Round a circle, slowly then fast.
  const samples = Array.from({ length: 90 }, (_, i) => ({ at: 500 + i * 16, x: 0.8 * Math.cos((i / 89) ** 2 * 6), y: 0.8 * Math.sin((i / 89) ** 2 * 6) }));
  const path = drawnPath(samples)!;
  assert.ok(path.length < 16, `${path.length} points`);
  for (const [i, s] of samples.entries()) assert.ok(Math.hypot(placeAt(path, i / 89).x - s.x, placeAt(path, i / 89).y - s.y) < 0.08);
  assert.equal(drawnPath(samples.slice(0, 1)), undefined);
});

test("marks are checked: a drag needs a path on the shape, and nothing else has one", () => {
  assert.deepEqual(checkMarks([drag], 4), []);
  assert.equal(checkMarks([{ word: "drag", start: 0, end: 1, strength: 1 }], 4).length, 1);
  assert.equal(checkMarks([{ ...drag, word: "note" }], 4).length, 1);
  assert.equal(checkMarks([{ ...drag, path: [{ at: 0, x: -2, y: 0 }, { at: 1, x: 0, y: 0 }] }], 4).length, 1);
});

test("trimmed, a drag goes on from where the part cuts it", () => {
  near(at(marksIn([drag], { start: 2, end: 4 }), 2.5).dragAcross!, 0.5);
  const cut = trimMarks([drag], 2, 2);
  assert.deepEqual(checkMarks(cut, 2), []);
  near(at(cut, 0.5).dragAcross!, 0.5);
});

test("a scene kept before there were drags hears them", () => {
  const { drag: _1, dragAcross: _2, dragUp: _3, dragSpeed: _4, ...before } = DEFAULT_INPUTS;
  const read = plainly({ ...SCENE, inputs: before });
  assert.deepEqual(read.inputs, DEFAULT_INPUTS);
  assert.deepEqual(plainly(read), read);
});
