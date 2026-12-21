import { test } from "node:test";
import assert from "node:assert/strict";
import { CHORUS_DELAY, CHORUS_SWAY, REVERB_GAP, reverbImpulse, DRY, effectsTail, foldTail, delaySeconds, LONGEST_TAIL, channelsToKeep, panGains, unisonPan, driveAt, driveGain, BAKE_CEILING, ceilingScale, clampRecipe, dice, envelopeSlideTime, slideCurve, slideShape, envelopeAt, hertz, KNOBS, knobPosition, knobValue, LAYER, LAYER_KNOBS, layerHold, longestRelease, MAX_LAYERS, MAX_VOICES, mutate, noteName, PRESETS, shotHold, shotLength, unisonCents, unisonPhase, type Knob } from "../web/audio/synth.ts";
import { checkMarks } from "../web/sources/clip.ts";
import { wavFile } from "../web/audio/example.ts";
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

test("every preset is within its knobs' ranges, with one to three layers", () => {
  for (const [name, recipe] of Object.entries(PRESETS)) {
    assert.deepEqual(clampRecipe(recipe), recipe, name);
    assert.ok(recipe.layers.length >= 1 && recipe.layers.length <= MAX_LAYERS, name);
  }
});

test("a recipe read back is made safe: out of range clamped, missing filled, unknown wave replaced, extra layers dropped", () => {
  const safe = clampRecipe({ note: Number.NaN, layers: [{ wave: "kazoo", bright: 1e9, slide: -100, voices: 40 }, {}, {}, {}] });
  assert.equal(safe.note, 69);
  assert.equal(safe.layers.length, MAX_LAYERS);
  assert.equal(safe.layers[0]!.wave, "sine");
  assert.equal(safe.layers[0]!.bright, KNOBS.bright.max);
  assert.equal(safe.layers[0]!.slide, KNOBS.slide.min);
  assert.equal(safe.layers[0]!.voices, MAX_VOICES);
  assert.equal(clampRecipe({ layers: [{ filter: "comb" }] }).layers[0]!.filter, "lowpass");
  assert.equal(clampRecipe({ layers: [{ filter: "bandpass", sweep: 9 }] }).layers[0]!.sweep, KNOBS.sweep.max);
  assert.deepEqual(clampRecipe({ layers: [] }).layers, [LAYER]);
  assert.deepEqual(clampRecipe(null), { note: 69, layers: [LAYER], fx: DRY });
});

test("a recipe kept before layers comes back as one layer, at its note, sounding as it did", () => {
  const old = { wave: "square", note: 45, slide: 0, wobble: 0, rate: 6, bright: 800, edge: 4, attack: 0.005, decay: 0.25, sustain: 0.4, hold: 0.1, release: 0.1, level: 0.4 };
  const { note, layers } = clampRecipe(old);
  assert.equal(note, 45);
  assert.equal(layers.length, 1);
  assert.deepEqual(layers[0], { ...LAYER, slideTime: old.attack + old.decay, ...Object.fromEntries(Object.entries(old).filter(([k]) => k !== "note")) });
  // Its slide over its attack and decay, evenly, as it was then.
  assert.ok(Math.abs(layers[0]!.slideTime - (old.attack + old.decay)) < 1e-9);
  assert.equal(layers[0]!.snap, 0);
  assert.equal(layers[0]!.drive, 0);
  assert.equal(layers[0]!.width, 0);
  // No effects: a sound kept before had none.
  assert.deepEqual(clampRecipe(old).fx, DRY);
  // A low-pass that stays put, as every voice had then.
  assert.equal(layers[0]!.filter, "lowpass");
  assert.equal(layers[0]!.sweep, 0);
  // Alone and in tune: one copy at the note itself.
  assert.equal(layers[0]!.offset, 0);
  assert.equal(layers[0]!.fine, 0);
  assert.equal(layers[0]!.voices, 1);
});

test("unison spreads its copies evenly about the note, out of phase", () => {
  assert.deepEqual(unisonCents(1, 40), [0]);
  assert.deepEqual(unisonCents(3, 40), [-20, 0, 20]);
  const seven = unisonCents(7, 30);
  assert.equal(seven.length, 7);
  assert.ok(Math.abs(seven.reduce((sum, c) => sum + c, 0)) < 1e-9);
  assert.equal(unisonPhase(0), 0);
  const phases = Array.from({ length: 7 }, (_, i) => unisonPhase(i));
  assert.equal(new Set(phases.map((p) => p.toFixed(3))).size, 7);
  assert.ok(phases.every((p) => p >= 0 && p < 1));
});

test("the envelope rises over the attack, falls towards the sustain, and fades over the release", () => {
  const l = PRESETS.Pad!.layers[0]!;
  const hold = 5;
  assert.equal(envelopeAt(l, 0, hold), 0);
  assert.ok(Math.abs(envelopeAt(l, l.attack, hold) - 1) < 1e-9);
  assert.ok(Math.abs(envelopeAt(l, l.attack + l.decay * 3, hold) - l.sustain) < 0.01);
  assert.ok(envelopeAt(l, hold + l.release / 2, hold) < envelopeAt(l, hold, hold));
  assert.equal(envelopeAt(l, hold + l.release, hold), 0);
});

test("a shot lasts its attack, decay and hold, then its release; layered, until its longest layer has faded", () => {
  const r = PRESETS.Bass!;
  const l = r.layers[0]!;
  assert.ok(Math.abs(shotHold(r) - (l.attack + l.decay + l.hold)) < 1e-9);
  assert.ok(Math.abs(shotLength(r) - (shotHold(r) + l.release)) < 1e-9);
  // A kick's click is short and its body long: the shot lasts as long as the body.
  const kick = PRESETS.Kick!;
  const [body, click] = kick.layers;
  assert.ok(layerHold(click!) < layerHold(body!));
  assert.ok(Math.abs(shotLength(kick) - (layerHold(body!) + body!.release)) < 1e-9);
  assert.equal(longestRelease(kick), Math.max(body!.release, click!.release));
});

test("mutate stays near and within range, and leaves the levels; the dice stay within range", () => {
  const random = seeded(7);
  const r = PRESETS.Supersaw!;
  const near = mutate(r, random);
  assert.equal(near.layers.length, r.layers.length);
  assert.ok(Math.abs(knobPosition("note", near.note) - knobPosition("note", r.note)) <= 0.07 + 0.02);
  near.layers.forEach((layer, i) => {
    const was = r.layers[i]!;
    assert.equal(layer.level, was.level);
    assert.equal(layer.wave, was.wave);
    assert.equal(layer.filter, was.filter);
    for (const knob of LAYER_KNOBS) assert.ok(Math.abs(knobPosition(knob, layer[knob]) - knobPosition(knob, was[knob])) <= 0.07 + 0.09, knob);
  });
  const counts = new Set<number>();
  for (let i = 0; i < 100; i++) {
    const rolled = dice(random);
    counts.add(rolled.layers.length);
    assert.deepEqual(clampRecipe(rolled), rolled);
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3]);
});

test("a shot is marked a beat at its start, and a hold while a layer is held", () => {
  assert.deepEqual(shotMarks(PRESETS.Pop!, words), [{ word: "hit", at: 0, strength: 1 }]);
  const pad = shotMarks(PRESETS.Pad!, words);
  assert.equal(pad.length, 2);
  assert.deepEqual(checkMarks(pad, shotLength(PRESETS.Pad!)), []);
  assert.equal(shotMarks(PRESETS.Kick!, words).length, 1);
  assert.deepEqual(checkMarks(shotMarks(PRESETS["Wide pad"]!, words), shotLength(PRESETS["Wide pad"]!)), []);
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
  assert.ok(Math.abs(note!.hold! - 0.25 * 0.92) < 1e-9);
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

test("the dice pick every filter now and then, and sometimes a sweep", () => {
  const random = seeded(11);
  const rolled = Array.from({ length: 200 }, () => dice(random).layers).flat();
  assert.deepEqual([...new Set(rolled.map((l) => l.filter))].sort(), ["bandpass", "highpass", "lowpass"]);
  assert.ok(rolled.some((l) => l.sweep !== 0) && rolled.some((l) => l.sweep === 0));
});

test("a slide's shape: even with no snap, early with one, from start to end either way", () => {
  for (const snap of [0, 0.5, 1]) {
    assert.equal(slideShape(0, snap), 0);
    assert.ok(Math.abs(slideShape(1, snap) - 1) < 1e-12);
    for (let i = 1; i <= 20; i++) assert.ok(slideShape(i / 20, snap) >= slideShape((i - 1) / 20, snap));
  }
  assert.equal(slideShape(0.25, 0), 0.25);
  assert.ok(slideShape(0.25, 1) > 0.8);
  // A snapped curve runs from the start pitch to the slide's end.
  const curve = slideCurve(220, -12, 0.7);
  assert.ok(Math.abs(curve[0]! - 220) < 1e-3);
  assert.ok(Math.abs(curve.at(-1)! - 110) < 1e-3);
});

test("a preset's slide lasts its attack and decay unless it says otherwise; the 808 drops fast under a long decay", () => {
  const pop = PRESETS.Pop!.layers[0]!;
  assert.ok(Math.abs(pop.slideTime - envelopeSlideTime(pop)) < 1e-12);
  const body = PRESETS["808"]!.layers[0]!;
  assert.ok(body.slideTime < 0.1 && body.decay > 1);
  assert.ok(body.snap > 0);
});

test("drive rounds a loud wave off and lifts a quiet one, keeping its sign and staying within full scale", () => {
  assert.equal(driveGain(0), 1);
  assert.equal(driveGain(1), 10);
  for (const drive of [0.1, 0.5, 1]) {
    assert.equal(driveAt(0, drive), 0);
    assert.ok(Math.abs(driveAt(-0.4, drive) + driveAt(0.4, drive)) < 1e-12);
    assert.ok(Math.abs(driveAt(1, drive)) <= 1);
    // A quiet wave comes out louder than it went in: the tail fills.
    assert.ok(driveAt(0.05, drive) > 0.05);
    // A loud one is squeezed: twice the input is much less than twice the output.
    assert.ok(driveAt(0.8, drive) < 2 * driveAt(0.4, drive));
  }
});

test("width spreads unison copies evenly from left to right, the middle copy full on both sides", () => {
  assert.equal(unisonPan(0, 1, 1), 0);
  assert.deepEqual([0, 1, 2].map((i) => unisonPan(i, 3, 0)), [-0, 0, 0]);
  assert.deepEqual([0, 1, 2].map((i) => unisonPan(i, 3, 1)), [-1, 0, 1]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => unisonPan(i, 5, 0.5)), [-0.5, -0.25, 0, 0.25, 0.5]);
  assert.deepEqual(panGains(0), [1, 1]);
  assert.deepEqual(panGains(-1), [1, 0]);
  assert.deepEqual(panGains(0.5), [0.5, 1]);
});

test("a bake keeps one channel when its sides are the same, both when they differ", () => {
  const a = new Float32Array([0.1, -0.2, 0.3]);
  assert.equal(channelsToKeep([a, new Float32Array(a)]).length, 1);
  assert.equal(channelsToKeep([a, new Float32Array([0.1, -0.2, 0.31])]).length, 2);
  assert.ok(Math.abs(ceilingScale([new Float32Array([0.5]), new Float32Array([-1.8])]) - BAKE_CEILING / 1.8) < 1e-6);
});

test("a WAV of two channels interleaves them and says so in its header", () => {
  const wav = wavFile([new Float32Array([1, 0]), new Float32Array([-1, 0.5])], 8000);
  const view = new DataView(wav.buffer);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(28, true), 8000 * 4);
  assert.equal(view.getUint16(32, true), 4);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true)), [32767, -32767, 0, 16384]);
  // One channel is as it was.
  assert.equal(new DataView(wavFile(new Float32Array(3), 8000).buffer).getUint16(22, true), 1);
});

test("the delay's echoes are beats of the tempo apart, and ring until a thousandth of their start", () => {
  const fx = { ...DRY, delayMix: 0.5, delayTime: 2, delayFeedback: 0.5 };
  assert.equal(delaySeconds(fx, 0.5), 0.375);
  // 0.5, 0.25, ... below 0.001 after 1 + log(0.002)/log(0.5) ≈ 9.97 echoes: 10 of them.
  assert.ok(Math.abs(effectsTail(fx, 0.5) - (10 * 0.375 + 0.05)) < 1e-9);
  assert.equal(effectsTail(DRY, 0.5), 0);
  assert.ok(Math.abs(effectsTail({ ...fx, delayFeedback: 0 }, 0.5) - (0.375 + 0.05)) < 1e-9);
  assert.equal(effectsTail({ ...fx, delayFeedback: 0.9, delayTime: 5 }, 1), LONGEST_TAIL);
});

test("a loop's tail is folded onto its start, round and round", () => {
  const [folded] = foldTail([new Float32Array([1, 2, 3, 10, 20, 30, 100])], 3);
  assert.deepEqual([...folded!], [111, 22, 33]);
});

test("effects read back are made safe, and a preset's survive", () => {
  const { fx } = clampRecipe({ layers: [{}], fx: { delayMix: 3, delayTime: 2.6, delayFeedback: 2 } });
  assert.deepEqual(fx, { ...DRY, delayMix: 1, delayTime: 3, delayFeedback: 0.9 });
  assert.equal(PRESETS.Stab!.fx.delayMix, 0.3);
  assert.deepEqual(mutate(PRESETS.Stab!, seeded(3)).fx, PRESETS.Stab!.fx);
});

test("the room rings for its size, wide, darkening, the same every time, with the energy of a click", () => {
  const rate = 8000;
  const [left, right] = reverbImpulse(1, rate);
  assert.equal(left.length, Math.round(REVERB_GAP * rate) + rate);
  assert.equal(left[0], 0);
  const energy = (d: Float32Array, from: number, to: number) => d.subarray(from, to).reduce((sum, v) => sum + v * v, 0);
  assert.ok(Math.abs(energy(left, 0, left.length) - 1) < 1e-4);
  // Falls about 60 dB over its size: the last tenth holds a sliver of the first's energy.
  assert.ok(energy(left, left.length - 800, left.length) < 1e-4 * energy(left, 120, 920));
  // Two sides, not one.
  let same = 0;
  for (let i = 0; i < left.length; i++) same += left[i]! * right[i]!;
  assert.ok(Math.abs(same) < 0.2);
  assert.deepEqual(reverbImpulse(1, rate)[0], left);
  // Darker late than early: less change from one sample to the next, for its loudness.
  const roughness = (d: Float32Array, from: number, to: number) => {
    let change = 0;
    for (let i = from + 1; i < to; i++) change += (d[i]! - d[i - 1]!) ** 2;
    return change / energy(d, from, to);
  };
  assert.ok(roughness(left, 7000, 8000) < roughness(left, 200, 1200));
});

test("the tail holds the echoes and then the room", () => {
  const fx = { ...DRY, reverbMix: 0.3, reverbSize: 2 };
  assert.ok(Math.abs(effectsTail(fx, 0.5) - (REVERB_GAP + 2 + 0.05)) < 1e-9);
  const both = { ...fx, delayMix: 0.5, delayTime: 3, delayFeedback: 0 };
  assert.ok(Math.abs(effectsTail(both, 0.5) - (0.5 + REVERB_GAP + 2 + 0.05)) < 1e-9);
});

test("a chorus adds its lag to the tail, and is read back off from a sound kept before", () => {
  const fx = { ...DRY, chorusMix: 0.5 };
  assert.ok(Math.abs(effectsTail(fx, 0.5) - (CHORUS_DELAY + CHORUS_SWAY + 0.05)) < 1e-9);
  assert.equal(clampRecipe({ layers: [{}], fx: { delayMix: 0.2 } }).fx.chorusMix, 0);
  assert.ok(PRESETS.Keys!.fx.chorusMix > 0 && PRESETS["Wide pad"]!.fx.chorusMix > 0);
});
