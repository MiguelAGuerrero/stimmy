import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMarks, clipInputs, type Mark } from "../web/sources/clip.ts";

// The owner's wind-up: a note over the winding, a hit where it springs.
const windUp: Mark[] = [
  { word: "note", start: 0, end: 1.2, strength: 0.8 },
  { word: "hit", at: 1.2, strength: 1 },
];

/** Play `marks` in frames of `dt` seconds up to `length`: each frame's values, by word. */
function play(marks: readonly Mark[], dt: number, length: number) {
  const frames: { to: number; values: Record<string, number> }[] = [];
  let from = -Infinity;
  for (let to = 0; to <= length + 1e-9; to = +(to + dt).toFixed(9)) {
    frames.push({ to, values: clipInputs(marks, from, to) });
    from = to;
  }
  return frames;
}

test("a note is held through its span, then released; a hit is given once at its time", () => {
  const frames = play(windUp, 0.1, 2);
  assert.equal(frames.find((f) => f.to === 0)!.values.note, 0.8);
  assert.equal(frames.find((f) => f.to === 1.1)!.values.note, 0.8);
  assert.equal(frames.find((f) => f.to === 1.2)!.values.note, 0);
  assert.equal(frames.filter((f) => f.values.hit === 1).length, 1);
  assert.equal(frames.find((f) => f.values.hit === 1)!.to, 1.2);
});

test("no moment is missed or given twice, however long the frames", () => {
  const beats: Mark[] = [0.25, 0.5, 0.75].map((at) => ({ word: "hit", at, strength: 1 }));
  for (const dt of [1 / 120, 1 / 60, 0.1, 0.3]) {
    const given = play(beats, dt, 1).filter((f) => f.values.hit === 1).length;
    // A frame long enough to hold two beats gives one hit for both.
    assert.ok(given >= 1 && given <= 3, `${dt}: ${given}`);
    if (dt < 0.25) assert.equal(given, 3, String(dt));
  }
});

test("two notes that touch are two: the first's release is seen", () => {
  const twice: Mark[] = [
    { word: "note", start: 0, end: 1, strength: 1 },
    { word: "note", start: 1, end: 2, strength: 1 },
  ];
  const frames = play(twice, 1 / 60, 2.1);
  const values = frames.map((f) => f.values.note);
  const falls = values.filter((v, i) => i > 0 && values[i - 1]! > 0 && v === 0).length;
  assert.equal(falls, 2);
});

test("starting at a moment's time gives it; a word not marked is not given", () => {
  assert.equal(clipInputs([{ word: "hit", at: 0, strength: 0.5 }], -Infinity, 0).hit, 0.5);
  assert.equal(clipInputs(windUp, -Infinity, 0).mod, undefined);
});

test("marks are checked: words, shapes, times, strengths and overlaps", () => {
  assert.deepEqual(checkMarks(windUp, 2), []);
  assert.deepEqual(checkMarks([{ word: "wobble", at: 1, strength: 1 }], 2), ["wobble is not a word of the vocabulary"]);
  assert.deepEqual(checkMarks([{ word: "note", at: 1, strength: 1 }], 2), ["note is a span, not a moment"]);
  assert.deepEqual(checkMarks([{ word: "hit", at: 3, strength: 1 }], 2), ["hit at 3–3 s is outside the clip"]);
  assert.deepEqual(checkMarks([{ word: "hit", at: 1, strength: 2 }], 2), ["hit's strength must be from 0 to 1"]);
  assert.deepEqual(
    checkMarks([{ word: "note", start: 0, end: 1.2, strength: 1 }, { word: "note", start: 1, end: 2, strength: 1 }], 2),
    ["two notes overlap at 1 s"],
  );
  assert.deepEqual(checkMarks([{ word: "hit", at: 1, strength: 1 }, { word: "hit", at: 1, strength: 0.5 }], 2), ["two hits at 1 s"]);
  // A hit inside a note is fine: they are different words.
  assert.deepEqual(checkMarks([{ word: "note", start: 0, end: 2, strength: 1 }, { word: "hit", at: 1, strength: 1 }], 2), []);
});

test("following a sound: a restart gives one frame of 0, then plays from the start", async () => {
  const { followClip } = await import("../web/sources/clip.ts");
  const marks = [
    { word: "note", start: 0, end: 1.2, strength: 1 },
    { word: "hit", at: 0, strength: 1 },
  ];
  const follow = followClip();
  const first = {};
  assert.deepEqual(follow(marks, first, 0.01), { note: 1, hit: 1 });
  assert.deepEqual(follow(marks, first, 0.5), { note: 1, hit: 0 });
  const again = {};
  assert.deepEqual(follow(marks, again, 0.01), { note: 0, hit: 0 });
  assert.deepEqual(follow(marks, again, 0.03), { note: 1, hit: 1 });
  assert.equal(follow(marks, undefined, 0), undefined);
  // Started again after stopping: no zero frame is needed, nothing was held.
  assert.deepEqual(follow(marks, {}, 0.01), { note: 1, hit: 1 });
});

test("following a sound played from partway: earlier beats are not given, one at the start is", async () => {
  const { followClip } = await import("../web/sources/clip.ts");
  const marks = [
    { word: "hit", at: 2, strength: 1 },
    { word: "hit", at: 3, strength: 1 },
    { word: "hit", at: 4, strength: 1 },
  ];
  assert.deepEqual(followClip()(marks, {}, 3.5, 3.5), { hit: 0 });
  assert.deepEqual(followClip()(marks, {}, 4.01, 4), { hit: 1 });
});

test("following a sound: a beat already heard, dragged ahead of the playhead, is not given again", async () => {
  const { followClip } = await import("../web/sources/clip.ts");
  const follow = followClip();
  const play = {};
  const marks: Mark[] = [{ word: "hit", at: 0.5, strength: 1 }];
  assert.deepEqual(follow(marks, play, 0.4), { hit: 0 });
  assert.deepEqual(follow(marks, play, 0.6), { hit: 1 });
  // Moved ahead, as a drag does: a new array, the same place.
  const moved: Mark[] = [{ word: "hit", at: 0.8, strength: 1 }];
  assert.deepEqual(follow(moved, play, 0.9), { hit: 0 });
  // A beat added ahead is given, and the heard one is still known after the add.
  const added: Mark[] = [...moved, { word: "hit", at: 1, strength: 1 }];
  assert.deepEqual(follow(added, play, 1.05), { hit: 1 });
  // After a beat before it is removed, the later one (now first) is still known as heard.
  const removed: Mark[] = [added[1]!];
  assert.deepEqual(follow(removed, play, 1.1), { hit: 0 });
  // A new play gives it again, after its one frame of letting go.
  const again = {};
  assert.deepEqual(follow(removed, again, 1, 1), { hit: 0 });
  assert.deepEqual(follow(removed, again, 1.05, 1), { hit: 1 });
});
