import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMarks, clipInputs, followClip, isSpan, type Mark, type SpanMark } from "../web/sources/clip.ts";
import { levelInputs, type LevelLane } from "../web/sources/levels.ts";
import { addSpan, moveEdge, setMark } from "../web/sources/marks.ts";
import { asBuildUps, RISE, riseLane, withRise } from "../web/sources/rise.ts";
import { marksIn, trimMarks } from "../web/sources/trim.ts";
import { eventOf } from "../web/vocabulary.ts";

const build: SpanMark = { word: "mod", start: 1, end: 3, strength: 1, rise: [{ at: 0, value: 0 }, { at: 1, value: 1 }] };
const at = (marks: readonly Mark[], t: number) => clipInputs(marks, t - 0.01, t).mod ?? 0;

test("a tap is discrete; a hold and a build-up are continuous, each with its own attributes", () => {
  assert.deepEqual(eventOf("hit"), { kind: "discrete", attributes: ["strength"] });
  assert.deepEqual(eventOf("note"), { kind: "continuous", attributes: ["strength"] });
  assert.deepEqual(eventOf("mod"), { kind: "continuous", attributes: ["rise"] });
  assert.equal(eventOf("expression"), undefined, "a level over the whole sound is no event");
});

test("a build-up rises from its start and drops at its end", () => {
  assert.deepEqual([0.5, 1, 2, 2.5, 3, 3.5].map((t) => at([build], t)), [0, 0, 0.5, 0.75, 0, 0]);
});

test("a build-up made, stretched or typed keeps its rise, and a hold has none", () => {
  const made = addSpan([], "mod", 1, 2, 4)!;
  assert.deepEqual(made, [{ word: "mod", start: 1, end: 2, strength: 1, rise: RISE }]);
  assert.deepEqual((moveEdge(made, 0, "end", 3, 4)![0] as SpanMark).rise, RISE);
  assert.deepEqual((setMark(made, 0, { start: 0.5 }, 4)![0] as SpanMark).rise, RISE);
  assert.equal("rise" in addSpan([], "note", 1, 2, 4)![0]!, false);
  assert.equal(checkMarks([{ word: "mod", start: 0, end: 1, strength: 1 }], 2).length, 1);
  assert.equal(checkMarks([{ ...build, word: "note" }], 4).length, 1);
});

test("its rise is edited in the sound's seconds, and the same mark gives the same points", () => {
  const lane = riseLane(build);
  assert.deepEqual(lane.map((p) => p.at), [1, 3]);
  assert.equal(riseLane(build), lane);
  const moved = [{ at: 1, value: 0.2 }, { at: 2, value: 1 }];
  const next = withRise(build, moved);
  assert.deepEqual(next.rise!.map((p) => p.at), [0, 0.5]);
  assert.equal(riseLane(next), moved);
  assert.deepEqual(withRise(build, [{ at: 0, value: 1 }]).rise, [{ at: 0, value: 1 }], "kept within it");
});

test("drawn curves become build-ups that give what they gave", () => {
  const lanes: LevelLane[][] = [
    [{ word: "mod", points: [{ at: 0.5, value: 0, curve: "in" }, { at: 2, value: 1, curve: "smooth" }, { at: 3, value: 0 }] }],
    [{ word: "mod", points: [{ at: 1, value: 0.4, curve: "wobble" }, { at: 2, value: 0.8 }] }],
    [{ word: "mod", points: [{ at: 1, value: 0.6 }] }],
    [{ word: "mod", points: [{ at: 1, value: 0 }, { at: 2, value: 0 }] }],
  ];
  for (const levels of lanes) {
    const made = asBuildUps({ marks: [], levels: [...levels, { word: "expression", points: [{ at: 0, value: 1 }] }], length: 4 })!;
    assert.deepEqual(checkMarks(made.marks, 4), []);
    assert.deepEqual(made.levels.map((l) => l.word), ["expression"]);
    for (let t = 0; t < 4; t += 0.05) assert.ok(Math.abs(at(made.marks, t) - levelInputs(levels, t).mod!) < 1e-9, `${t}`);
  }
  assert.equal(asBuildUps({ marks: [build], levels: [], length: 4 }), undefined, "nothing drawn, nothing changed");
});

test("trimmed, a build-up goes on from where the part cuts it", () => {
  assert.equal(at(marksIn([build], { start: 2, end: 4 }), 2.5), 0.75, "heard as drawn");
  const cut = trimMarks([build], 2, 2);
  assert.deepEqual(checkMarks(cut, 2), []);
  assert.ok(cut.every(isSpan));
  assert.ok(Math.abs(at(cut, 0.5) - 0.75) < 1e-9, "and cut for good");
});

test("a second play from the start is seen to let go", () => {
  const follow = followClip();
  follow([build], {}, 2.9);
  assert.deepEqual(follow([build], {}, 0), { mod: 0 });
});
