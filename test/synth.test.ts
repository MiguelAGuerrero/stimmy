import { test } from "node:test";
import assert from "node:assert/strict";
import { BAKE_CEILING, ceilingScale, clampRecipe, dice, envelopeAt, hertz, KNOBS, knobPosition, knobValue, mutate, noteName, PRESETS, shotHold, shotLength, type Knob } from "../web/audio/synth.ts";
import { checkMarks } from "../web/sources/clip.ts";
import { midiOf, newPhrase, noteAt, phraseLength, phraseMarks, phraseNotes, placeNote, setStrength, shotMarks, stepSeconds, stretchNote, withBars, type Phrase } from "../web/sources/phrase.ts";

const words = { moment: "hit", span: "note" };
/** A seeded random, so the dice are the same each run. */
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("notes are named and tuned from A4 at 440 Hz", () => {
  assert.equal(noteName(60), "C4");
  assert.equal(noteName(69), "A4");
  assert.equal(hertz(69), 440);
  assert.ok(Math.abs(hertz(81) - 880) < 1e-9);
});

test("a knob's position and value are each other's inverse, on a log scale where it has one", () => {
  for (const knob of Object.keys(KNOBS) as Knob[]) {
    const { min, max, whole } = KNOBS[knob];
    assert.equal(knobValue(knob, 0), whole ? Math.round(min) : min, knob);
    assert.ok(Math.abs(knobValue(knob, 1) - max) < 1e-9, knob);
    if (!whole) assert.ok(Math.abs(knobPosition(knob, knobValue(knob, 0.37)) - 0.37) < 1e-9, knob);
  }
  // Brightness halfway along is the geometric middle, not the arithmetic one.
  assert.ok(Math.abs(knobValue("bright", 0.5) - Math.sqrt(150 * 12000)) < 1e-6);
});

test("every preset is within its knobs' ranges", () => {
  for (const [name, recipe] of Object.entries(PRESETS)) assert.deepEqual(clampRecipe(recipe), recipe, name);
});

test("a recipe read back is made safe: out of range clamped, missing filled, unknown wave replaced", () => {
  const safe = clampRecipe({ wave: "kazoo" as never, bright: 1e9, slide: -100, note: Number.NaN });
  assert.equal(safe.wave, "sine");
  assert.equal(safe.bright, KNOBS.bright.max);
  assert.equal(safe.slide, KNOBS.slide.min);
  assert.equal(safe.note, 69);
});

test("the envelope rises over the attack, falls towards the sustain, and fades over the release", () => {
  const r = { ...PRESETS.Pad! };
  const hold = 5;
  assert.equal(envelopeAt(r, 0, hold), 0);
  assert.ok(Math.abs(envelopeAt(r, r.attack, hold) - 1) < 1e-9);
  assert.ok(Math.abs(envelopeAt(r, r.attack + r.decay * 3, hold) - r.sustain) < 0.01);
  assert.ok(envelopeAt(r, hold + r.release / 2, hold) < envelopeAt(r, hold, hold));
  assert.equal(envelopeAt(r, hold + r.release, hold), 0);
});

test("a shot lasts its attack, decay and hold, then its release", () => {
  const r = PRESETS.Bass!;
  assert.ok(Math.abs(shotHold(r) - (r.attack + r.decay + r.hold)) < 1e-9);
  assert.ok(Math.abs(shotLength(r) - (shotHold(r) + r.release)) < 1e-9);
});

test("mutate stays near and within range, and leaves the level; the dice stay within range", () => {
  const random = seeded(7);
  const r = PRESETS.Chime!;
  const near = mutate(r, random);
  assert.equal(near.level, r.level);
  for (const knob of Object.keys(KNOBS) as Knob[]) {
    if (knob === "level") continue;
    assert.ok(Math.abs(knobPosition(knob, near[knob]) - knobPosition(knob, r[knob])) <= 0.07 + 0.02, knob);
  }
  for (let i = 0; i < 50; i++) {
    const rolled = dice(random);
    assert.deepEqual(clampRecipe(rolled), { ...rolled, note: Math.round(rolled.note) });
  }
});

test("a shot is marked a beat at its start, and a hold while it is held", () => {
  assert.deepEqual(shotMarks(PRESETS.Pop!, words), [{ word: "hit", at: 0, strength: 1 }]);
  const pad = shotMarks(PRESETS.Pad!, words);
  assert.equal(pad.length, 2);
  assert.deepEqual(checkMarks(pad, shotLength(PRESETS.Pad!)), []);
});

test("rows are the scale's notes from the key and octave up, wrapping into the next octave", () => {
  const phrase = newPhrase();
  assert.equal(midiOf(phrase, 0), 60);
  assert.deepEqual([1, 2, 3, 4, 5].map((row) => midiOf(phrase, row)), [62, 64, 67, 69, 72]);
  assert.equal(midiOf({ ...phrase, key: 2, octave: 3, scale: "Minor" }, 2), 48 + 2 + 3);
});

test("a phrase's notes sound on sixteenths of the tempo, held for their length, at their strength", () => {
  const phrase: Phrase = { ...newPhrase(), notes: [{ step: 4, row: 0, length: 2, strength: 0.5 }] };
  const [note] = phraseNotes(phrase, 0.5);
  assert.equal(stepSeconds(0.5), 0.125);
  assert.equal(note!.at, 0.5);
  assert.ok(Math.abs(note!.hold - 0.25 * 0.92) < 1e-9);
  assert.equal(note!.strength, 0.5);
  assert.equal(note!.frequency, 261.6255653005986);
});

test("a phrase's marks: a beat per start at the strongest note there, holds for long notes merged where they overlap", () => {
  const phrase: Phrase = {
    ...newPhrase(),
    notes: [
      { step: 0, row: 0, length: 1, strength: 0.4 },
      { step: 0, row: 2, length: 4, strength: 0.9 },
      { step: 2, row: 4, length: 4, strength: 0.6 },
      { step: 8, row: 1, length: 2, strength: 0.7 },
    ],
  };
  const marks = phraseMarks(phrase, 0.5, words);
  assert.deepEqual(marks.filter((m) => m.word === "hit"), [
    { word: "hit", at: 0, strength: 0.9 },
    { word: "hit", at: 0.25, strength: 0.6 },
    { word: "hit", at: 1, strength: 0.7 },
  ]);
  assert.deepEqual(marks.filter((m) => m.word === "note"), [
    { word: "note", start: 0, end: 0.75, strength: 0.9 },
    { word: "note", start: 1, end: 1.25, strength: 0.7 },
  ]);
  assert.deepEqual(checkMarks(marks, phraseLength(phrase, 0.5)), []);
  // Looped, it is cut on the bar, and its marks still fit.
  assert.deepEqual(checkMarks(phraseMarks(phrase, 0.5, words, phraseLength(phrase, 0.5, true)), phraseLength(phrase, 0.5, true)), []);
});

test("the grid: place a note in a free cell, stretch it up to the next on its row, set a column's strength", () => {
  let notes = placeNote([], 3, 2);
  assert.equal(notes.length, 1);
  assert.equal(placeNote(notes, 3, 2), notes);
  notes = placeNote(notes, 7, 2);
  notes = stretchNote(notes, noteAt(notes, 3, 2)!, 12, 16);
  assert.equal(noteAt(notes, 3, 2)!.length, 4);
  notes = stretchNote(notes, noteAt(notes, 3, 2)!, 1, 16);
  assert.equal(noteAt(notes, 3, 2)!.length, 1);
  notes = setStrength(notes, 7, 1.4);
  assert.equal(noteAt(notes, 7, 2)!.strength, 1);
  assert.equal(noteAt(notes, 3, 2)!.strength, 0.8);
});

test("fewer bars drop the notes past the end and cut those running over it", () => {
  const phrase: Phrase = { ...newPhrase(), bars: 2, notes: [{ step: 14, row: 0, length: 4, strength: 1 }, { step: 20, row: 1, length: 1, strength: 1 }] };
  assert.deepEqual(withBars(phrase, 1).notes, [{ step: 14, row: 0, length: 2, strength: 1 }]);
});

test("a bake is turned down as a whole only if it would pass the ceiling", () => {
  assert.equal(ceilingScale(new Float32Array([0.1, -0.5, 0.3])), 1);
  assert.ok(Math.abs(ceilingScale(new Float32Array([0.2, -1.8, 0.9])) - BAKE_CEILING / 1.8) < 1e-6);
});
