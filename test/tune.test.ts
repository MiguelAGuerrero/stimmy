// A voice's tune (web/sources/tune.ts), and playing it on the scene's beat
// (web/sources/voice.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTune, FIRST_TUNE, firstRow, lastNote, nextNote, noteAt, noteFor, rowsOf, tuneOf, withBeats, withNote, type Tune } from "../web/sources/tune.ts";
import { checkPlay, createPerformer, HOWS, isTuned, SLOTS, UNBENT, withTune, type Ground, type Play, type VoiceStep } from "../web/sources/voice.ts";
import { partsFrom } from "../web/sources/parts.ts";

const ground: Ground = { part: { start: 0, end: 2 }, parts: partsFrom({ attack: 0.3, release: 0.6 }, { start: 0, end: 2 }), peak: () => 0.8, end: 2, loop: { start: 2.5, long: 2 } };
const TUNE = tuneOf([[0, 1], [4, 1], [7, 0.5], [null, 0.5], [12, 1]]);
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

/** `play` for `seconds`, pumped each `every`, at a beat that `beat` tells. */
function heard(slots: Play["slots"], seconds: number, { tune = TUNE, period = 0.5, beat = (t: number) => t / period, touch, from = 0 }: { tune?: Tune; period?: number; beat?: (t: number) => number; touch?: readonly [number, number]; from?: number } = {}): VoiceStep[] {
  const performer = createPerformer({ play: () => ({ slots, bends: {}, tune }), ground: () => ground, period: () => period, own: () => UNBENT, beat });
  const steps: VoiceStep[] = [];
  performer.resting(true, from);
  let [down, up] = [false, false];
  for (let t = from; t < from + seconds; t += 0.015) {
    if (touch !== undefined && !down && t >= touch[0]) (down = true), performer.down(t, { strength: 1, across: 0, up: 0, speed: 0 });
    if (touch !== undefined && !up && t >= touch[1]) (up = true), performer.lift(t);
    steps.push(...performer.pump(t, 0.05).steps);
  }
  return steps;
}
const struck = { how: "Tune", spot: "hit" } as const;
const sung = { how: "Tune", spot: "release" } as const;

test("a tune at rest is struck note by note on the beat, round and round", () => {
  const steps = heard({ rest: struck }, 4.2);
  assert.deepEqual(steps.map(({ semitones }) => semitones), [0, 4, 7, 12, 0, 4, 7, 12, 0]);
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].forEach((at, i) => near(steps[i]!.at, at));
});

test("its notes end as they are written, let go of rather than cut", () => {
  const long = heard({ rest: struck }, 1.4)[2]!;
  near(long.lasts, 0.25 + 0.14);
  near(long.fades!, 0.14);
});

test("it joins the song where it has got to, so two that begin apart play as one", () => {
  const [a, b] = [heard({ rest: struck }, 6), heard({ rest: struck }, 3, { from: 2 + 0.7 })];
  for (const { at, semitones } of b) assert.ok(a.some((one) => Math.abs(one.at - at) < 1e-6 && one.semitones === semitones), `${semitones} at ${at}`);
});

test("sung, each step is at the note of its moment, and one begins just as a note does", () => {
  const steps = heard({ rest: sung }, 2);
  for (const [on, semitones] of [[0.5, 4], [1, 7], [1.5, 12]] as const) assert.ok(steps.some((step) => Math.abs(step.at - on) < 0.011 && step.semitones === semitones), `${semitones} at ${on}`);
  // The rest is silent.
  assert.equal(steps.filter(({ at }) => at > 1.26 && at < 1.48).length, 0);
  assert.ok(steps.every(({ loops }) => loops === true));
});

test("a touch plays the note of the moment, an early one the note to come", () => {
  const at = (t: number) => heard({ touch: { how: "Note", spot: "hit" } }, 2, { touch: [t, t + 0.05] }).map(({ semitones }) => semitones);
  assert.deepEqual(at(0.6), [4]);
  assert.deepEqual(at(0.92), [7]);
});

test("let go, it plays all of it once from the start, at the tempo", () => {
  const steps = heard({ go: struck }, 5, { touch: [0.3, 0.7] });
  const first = steps[0]!.at;
  assert.deepEqual(steps.map(({ at, semitones }) => [Math.round((at - first) * 100) / 100, semitones]), [[0, 0], [0.5, 4], [1, 7], [1.5, 12]]);
});

test("held, it is heard at once and then on the beat", () => {
  const steps = heard({ hold: struck }, 1.6, { touch: [0.1, 1.5] });
  near(steps[0]!.at, 0.1, 0.016);
  assert.equal(steps[0]!.semitones, 0);
  near(steps[1]!.at, 0.5, 1e-6);
});

test("the beat set anew is followed, and nothing is played twice or caught up on", () => {
  const steps = heard({ rest: struck }, 4, { beat: (t) => (t < 1.1 ? t / 0.5 : 40 + (t - 1.1) / 0.5) });
  assert.ok(steps.length <= 9 && steps.length >= 7, String(steps.length));
  steps.forEach((step, i) => i > 0 && assert.ok(step.at > steps[i - 1]!.at));
});

test("what a scene has kept is read safely", () => {
  const play = checkPlay({ slots: { rest: { how: "Tune", spot: "hit" } }, bends: {}, tune: { beats: 4, scale: "Nope", notes: [{ at: 1, note: 3 }, { at: 9, note: 1 }, "no", { at: 0, note: 0, lasts: 2, strength: 4 }] } })!;
  assert.deepEqual(play.tune, { beats: 4, notes: [{ at: 0, note: 0, lasts: 2, strength: 1 }, { at: 1, note: 3, lasts: 1, strength: 0.8 }] });
  assert.equal(checkTune({ beats: 0, notes: [] }), undefined);
  assert.equal("tune" in checkPlay({ slots: {}, bends: {} })!, false);
});

test("a moment that is to play a tune has one, and a voice that plays none is left as it is", () => {
  const none: Play = { slots: { touch: { how: "Once", spot: "hit" } }, bends: {} };
  assert.equal(withTune(none), none);
  const made = withTune({ ...none, slots: { rest: struck } });
  assert.ok(isTuned(made) && made.tune === FIRST_TUNE);
  // Without one, its picture plays.
  const performer = createPerformer({ play: () => ({ slots: { rest: struck }, bends: {} }), ground: () => ground, period: () => 0.5, own: () => UNBENT });
  performer.resting(true, 0);
  assert.equal(performer.pump(0, 0.05).steps.length, 1);
  assert.deepEqual(Object.keys(HOWS).filter((how) => HOWS[how]!.tune !== undefined), ["Tune", "Note"]);
  assert.equal(SLOTS.length, 4);
});

test("notes are found by the beat, over its end and before its start", () => {
  assert.equal(nextNote(TUNE, 3.5)!.on, 4);
  assert.equal(nextNote(TUNE, 4.5)!.on, 5);
  assert.equal(lastNote(TUNE, 4.2)!.on, 4);
  assert.equal(lastNote({ ...TUNE, notes: TUNE.notes.slice(1) }, 4.2)!.on, 3);
  assert.equal(noteFor(TUNE, 0.8)!.note, 4);
  assert.equal(nextNote({ beats: 4, notes: [] }, 0), undefined);
});

test("a note put over another takes its place, and one put within it ends it there", () => {
  const over = withNote(TUNE, undefined, { at: 0.5, note: 9, lasts: 1.5, strength: 1 });
  assert.deepEqual(over.notes.map(({ at, note, lasts }) => [at, note, lasts]), [[0, 0, 0.5], [0.5, 9, 1.5], [2, 7, 0.5], [3, 12, 1]]);
  assert.equal(withNote(TUNE, 0, undefined).notes.length, 3);
  // Past the end it is as long as there is room.
  assert.equal(withNote(TUNE, 3, { at: 3.5, note: 12, lasts: 3, strength: 1 }).notes.at(-1)!.lasts, 0.5);
  assert.equal(noteAt(TUNE, 2.4, 7), 2);
  assert.equal(noteAt(TUNE, 2.6, 7), undefined);
});

test("longer, a tune goes on with itself; shorter, it ends sooner", () => {
  assert.deepEqual(withBeats(TUNE, 8).notes.map(({ at }) => at), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(withBeats(TUNE, 2).notes.map(({ at }) => at), [0, 1]);
});

test("its rows are its scale's, with every note it has, and those shown first hold it", () => {
  const rows = rowsOf({ ...TUNE, notes: [...TUNE.notes, { at: 0, note: 6, lasts: 1, strength: 1 }] });
  assert.ok(rows.includes(6) && rows.includes(-12) && rows.includes(12));
  const first = firstRow(rowsOf(TUNE), TUNE);
  const shown = rowsOf(TUNE).slice(first, first + 8);
  assert.ok(TUNE.notes.every(({ note }) => shown.includes(note)));
});
