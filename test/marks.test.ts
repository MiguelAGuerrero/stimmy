import { test } from "node:test";
import assert from "node:assert/strict";
import { addMoment, addSpan, drawStrengths, inOrder, moveEdge, moveMoment, recordedMarks, removeMark, setMark, SHORTEST, strengthThere, unmarked } from "../web/sources/marks.ts";

const WORDS = { moment: "hit", span: "note" };
import { checkMarks, type Mark } from "../web/sources/clip.ts";

const wind: Mark[] = [
  { word: "note", start: 0, end: 1.2, strength: 1 },
  { word: "hit", at: 1.2, strength: 1 },
];

test("a moment is added, but not onto another of its word", () => {
  assert.deepEqual(addMoment(wind, "hit", 0.5, 2)?.at(-1), { word: "hit", at: 0.5, strength: 1 });
  assert.equal(addMoment(wind, "hit", 1.2, 2), undefined);
  assert.equal(addMoment(wind, "note", 0.5, 2), undefined, "a span word is not a moment");
});

test("a span is added in the free room around where it starts", () => {
  // Dragged back over the note: it stops at the note's end.
  assert.deepEqual(addSpan(wind, "note", 1.8, 1.0, 2)?.at(-1), { word: "note", start: 1.2, end: 1.8, strength: 1 });
  // Started inside a note: refused.
  assert.equal(addSpan(wind, "note", 0.5, 1.5, 2), undefined);
  // Too short.
  assert.equal(addSpan(wind, "note", 1.5, 1.5 + SHORTEST / 2, 2), undefined);
});

test("an edge stops at its neighbour and keeps the span long enough", () => {
  const two = addSpan(wind, "note", 1.5, 1.9, 2)!;
  assert.deepEqual(moveEdge(two, 0, "end", 1.7, 2)![0], { word: "note", start: 0, end: 1.5, strength: 1 });
  assert.deepEqual(moveEdge(two, 2, "start", -1, 2)![2], { word: "note", start: 1.2, end: 1.9, strength: 1 });
  assert.deepEqual(moveEdge(two, 0, "end", -1, 2)![0], { word: "note", start: 0, end: SHORTEST, strength: 1 });
});

test("moving, typing and removing keep the marks valid", () => {
  assert.deepEqual(moveMoment(wind, 1, 1.5, 2)![1], { word: "hit", at: 1.5, strength: 1 });
  assert.deepEqual(setMark(wind, 1, { strength: 0.5 }, 2)![1], { word: "hit", at: 1.2, strength: 0.5 });
  assert.equal(setMark(wind, 0, { end: 3 }, 2), undefined, "past the sound's end");
  assert.equal(setMark(wind, 1, { strength: 2 }, 2), undefined);
  assert.deepEqual(removeMark(wind, 0), [wind[1]]);
  assert.deepEqual(inOrder([wind[1]!, wind[0]!]), [1, 0]);
});

test("a recording: short pad presses are hits, long ones notes; notes that overlap join", () => {
  const marks = recordedMarks(
    [
      { down: 0.1, up: 0.15, by: "pad" },
      { down: 0.5, up: 1.0, by: "pad" },
      { down: 0.9, up: 1.3, by: "span" },
      { down: 1.3, up: 1.3, by: "moment" },
      { down: 1.301, up: 1.4, by: "moment" },
    ],
    2,
    WORDS,
  );
  assert.deepEqual(marks, [
    { word: "note", start: 0.5, end: 1.3, strength: 1 },
    { word: "hit", at: 0.1, strength: 1 },
    { word: "hit", at: 1.3, strength: 1 },
  ]);
  assert.deepEqual(checkMarks(marks, 2), []);
});

test("at a sound's end that is not a round number, marks reach the end and stay inside", () => {
  const length = 2.3456;
  const recorded = recordedMarks([{ down: 1, up: 9, by: "span" }, { down: 9, up: 9, by: "moment" }], length, WORDS);
  assert.deepEqual(checkMarks(recorded, length), []);
  assert.equal((recorded[0] as { end: number }).end, length);
  assert.equal((addMoment([], "hit", 5, length)!.at(-1) as { at: number }).at, length);
  assert.equal((moveEdge(addSpan([], "note", 1, 2, length)!, 0, "end", 9, length)![0] as { end: number }).end, length);
});

test("time markers: added in order, taken away when added again, snapped to within reach", async () => {
  const { toggleMarker, snapTo } = await import("../web/sources/markers.ts");
  let markers = toggleMarker([], 1.5, 4);
  markers = toggleMarker(markers, 0.5, 4);
  markers = toggleMarker(markers, 9, 4);
  assert.deepEqual(markers, [0.5, 1.5, 4], "in order, kept within the sound");
  assert.deepEqual(toggleMarker(markers, 1.51, 4), [0.5, 4], "the one there is taken away");
  assert.equal(snapTo(markers, 1.45, 0.1), 1.5);
  assert.equal(snapTo(markers, 1.3, 0.1), 1.3, "out of reach: as it is");
  assert.equal(snapTo(markers, 0.95, 0.5), 0.5, "the nearest");
});

test("a dragged mark lands on a thousandth of a second, so it follows a finger zoomed into a short sound", () => {
  const marks: Mark[] = [{ word: "note", start: 0.1, end: 0.2, strength: 1 }, { word: "hit", at: 0.3, strength: 1 }];
  assert.equal((moveEdge(marks, 0, "end", 0.2344, 1)![0] as { end: number }).end, 0.234);
  assert.equal((moveMoment(marks, 1, 0.4567, 1)![1] as { at: number }).at, 0.457);
});

test("strengths are drawn as velocities are: each mark passed takes the line's height, others and other words are left", () => {
  const marks: Mark[] = [
    { word: "hit", at: 0.5, strength: 1 },
    { word: "hit", at: 1, strength: 1 },
    { word: "hit", at: 1.8, strength: 1 },
    { word: "note", start: 0.9, end: 1.1, strength: 1 },
  ];
  const strengths = (a: [number, number], b: [number, number], word = "hit") => drawStrengths(marks, word, { at: a[0], value: a[1] }, { at: b[0], value: b[1] }).map((m) => m.strength);
  assert.deepEqual(strengths([0, 0], [1, 1]), [0.5, 1, 1, 1]);
  assert.deepEqual(strengths([1.5, 0], [0, 0.6]), [0.4, 0.2, 1, 1], "right to left as well");
  assert.deepEqual(strengths([1, 0.3], [1, 0.3], "note"), [1, 1, 1, 0.3], "a hold takes it wherever along it the finger is");
  assert.deepEqual(strengths([0, 0.3], [0.4, 0.3]), [1, 1, 1, 1]);
});

test("a new mark is as strong as the sound is loud there", () => {
  const peaks = [0, 0, 0.5, 0.9, 0.2, 0, 0, 0, 0, 0];
  assert.equal(strengthThere(peaks, 10, 2.5), 0.5);
  assert.equal(strengthThere(peaks, 10, 1, 5), 0.9, "a hold, its loudest");
  assert.equal(strengthThere(peaks, 10, 5, 1), 0.9);
  assert.equal(strengthThere(peaks, 10, 8), 0.1, "in silence, still there");
  assert.equal(strengthThere([], 10, 8), 1);
});

test("what is found is added to what is marked, never in its place", () => {
  const tap = (at: number): Mark => ({ word: "hit", at, strength: 1 });
  const hold = (start: number, end: number): Mark => ({ word: "note", start, end, strength: 1 });
  assert.deepEqual(unmarked([tap(1), tap(2.5)], [tap(1.03), tap(2), tap(3)]), [tap(2), tap(3)], "a hit already marked is not marked twice");
  assert.deepEqual(unmarked([hold(1, 2)], [hold(1.5, 3), hold(4, 5)]), [hold(4, 5)], "nor a hold laid over another");
  assert.deepEqual(unmarked([hold(1, 2)], [tap(1)]), [tap(1)], "a hold there is no tap");
  assert.deepEqual(unmarked([], [tap(1)]), [tap(1)]);
});
