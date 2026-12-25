// A scene's harmony (web/sources/harmony.ts), the room its voices sound in
// (web/audio/space.ts), and what a voice plays when left alone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { CALM, checkHarmony, chordAt, tuned } from "../web/sources/harmony.ts";
import { tunedStep, ROOT } from "../web/audio/played.ts";
import { MOST_ECHO, MOST_ROOM, sendsOf } from "../web/audio/space.ts";
import { HOWS, proposed, UNBENT, voiceStep, type Ground } from "../web/sources/voice.ts";
import { partsFrom } from "../web/sources/parts.ts";
import { DEFAULT_INPUTS, HARMONY, harmonyOf, useInputs } from "../web/vocabulary.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene } from "../src/scene/index.ts";

test("a harmony's chords follow one another, each for as long as it says, round and round", () => {
  const { beats, chords } = CALM;
  assert.equal(chordAt(CALM, 0), chords[0]);
  assert.equal(chordAt(CALM, beats - 0.01), chords[0]);
  assert.equal(chordAt(CALM, beats), chords[1]);
  assert.equal(chordAt(CALM, beats * chords.length), chords[0]);
  assert.equal(chordAt(CALM, beats * (chords.length + 2.5)), chords[2]);
  assert.equal(chordAt(CALM, -1), chords.at(-1));
});

test("every note of the calm harmony is in one scale, so a note left ringing fits the next chord", () => {
  const minor = new Set([0, 2, 3, 5, 7, 8, 10]);
  for (const { root, tones } of CALM.chords) for (const tone of tones) assert.ok(minor.has((root + tone) % 12), `${root}+${tone}`);
});

test("a note goes to the nearest note of the chord, in its own octave, and one of the chord stays", () => {
  const [home, , third] = CALM.chords;
  for (const octave of [-12, 0, 12, 24]) {
    assert.equal(tuned(57 + octave, CALM.key, home!), 57 + octave);
    // A sharp: down to A, as near as C and lower.
    assert.equal(tuned(58 + octave, CALM.key, home!), 57 + octave);
    assert.equal(tuned(59 + octave, CALM.key, home!), 60 + octave);
  }
  // Between two notes it goes to one, never stays.
  assert.equal(tuned(58.4, CALM.key, home!), 57);
  // A, at home, is in C major's five too; B flat is not.
  assert.equal(tuned(57, CALM.key, third!), 57);
  assert.equal(tuned(58, CALM.key, third!), 57);
  for (const chord of CALM.chords) for (let note = 30; note < 100; note++) {
    const to = tuned(note, CALM.key, chord);
    assert.ok(Math.abs(to - note) <= 2, `${note} to ${to}`);
    assert.ok(chord.tones.includes((((to - CALM.key - chord.root) % 12) + 12) % 12));
  }
});

test("a step is made at the chord's note, its sound played that much faster or slower", () => {
  const tuning = { key: CALM.key, chord: CALM.chords[0]! };
  const kept = { semitones: 3, rate: 2 ** (3 / 12) };
  assert.equal(tunedStep(kept, tuning), kept);
  const moved = tunedStep({ semitones: 4, rate: 2 ** (4 / 12) }, tuning);
  assert.equal(moved.semitones, 3);
  assert.ok(Math.abs(moved.rate - 2 ** (3 / 12)) < 1e-9);
  assert.equal(ROOT, CALM.key);
});

test("what is not a harmony is read as none", () => {
  assert.equal(checkHarmony(undefined), undefined);
  assert.equal(checkHarmony({ key: 57, beats: 0, chords: CALM.chords }), undefined);
  assert.equal(checkHarmony({ key: 57, beats: 8, chords: [{}] }), undefined);
  assert.deepEqual(checkHarmony(JSON.parse(JSON.stringify(CALM))), CALM);
  assert.equal(checkHarmony({ key: 57, beats: 8, chords: [{ root: 0, tones: [0, "x", 7], lean: 4 }] })!.chords[0]!.lean, 1);
});

test("a scene has a harmony only if its inputs say so", () => {
  useInputs(DEFAULT_INPUTS);
  assert.equal(harmonyOf(), undefined);
  useInputs({ ...DEFAULT_INPUTS, ...HARMONY });
  assert.deepEqual(harmonyOf(), { input: "harmony", harmony: CALM });
  useInputs(DEFAULT_INPUTS);
  assert.equal(harmonyOf(), undefined);
  const with_ = Object.entries(BUILT_IN).filter(([, { scene }]) => Object.hasOwn(scene.inputs ?? {}, "harmony")).map(([name]) => name);
  assert.deepEqual(with_, ["choir", "lotus", "ripples", "comets"]);
});

test("a voice is dry unless it says how much of it is in the room, and how much is repeated", () => {
  assert.deepEqual(sendsOf({}), { room: 0, echo: 0 });
  assert.deepEqual(sendsOf({ space: 1, echo: 1 }), { room: MOST_ROOM, echo: MOST_ECHO });
  assert.deepEqual(sendsOf({ space: 0.5, echo: 7 }), { room: MOST_ROOM / 2, echo: MOST_ECHO });
  assert.deepEqual(sendsOf({ space: Number.NaN, echo: -1 }), { room: 0, echo: 0 });
  const { space, echo } = LIBRARY.components!.voice!.properties;
  assert.equal(space!.rest, 0);
  assert.equal(echo!.rest, 0);
});

test("left alone, a voice plays a note now and then: none at first, most steps silent, no two runs of notes alike", () => {
  assert.ok(proposed("rest").some(({ how }) => how === "Muse"));
  const ground: Ground = { part: { start: 0, end: 2 }, end: 2, parts: partsFrom({ attack: 0.5, release: 0.6 }, { start: 0, end: 2 }), peak: () => 1 };
  const steps = Array.from({ length: 64 }, (_, i) => voiceStep("rest", { how: "Muse", spot: "hit" }, i, 0, UNBENT, UNBENT, ground, 0.5));
  assert.ok(steps[0]!.strength === 0 && steps[1]!.strength === 0);
  const heard = steps.filter(({ strength }) => strength > 0.015);
  assert.ok(heard.length >= 16 && heard.length <= 32, String(heard.length));
  // At 120 beats a minute, a step is one to two seconds after the last.
  for (const { gap } of steps) assert.ok(gap >= 0.99 && gap <= 2.01, String(gap));
  assert.ok(new Set(heard.map(({ semitones }) => semitones)).size >= 5);
  const run = (from: number) => heard.slice(from, from + 6).map(({ semitones }) => semitones).join();
  assert.notEqual(run(0), run(6));
  assert.equal(HOWS.Muse!.block.steps < 24, true);
});

test("the three scenes with a harmony take its lean to a hue, and Ripples drops a ring for a note played when left alone", () => {
  for (const name of ["lotus", "ripples", "comets"]) {
    const run = (lean: number) => {
      const scene = createScene(BUILT_IN[name]!.scene, LIBRARY);
      for (let i = 0; i < 120 * 12; i++) stepScene(scene, [{ input: "harmony", value: lean }], 1 / 120);
      return scene;
    };
    const [cool, warm] = [run(-1), run(1)];
    const entity = Object.keys(cool.entities)[0]!;
    const hues = (scene: typeof cool) => Object.entries(scene.entities[entity]!.state.values).filter(([key]) => key.endsWith("fill.h"));
    const moved = hues(cool).filter(([key, value]) => Math.abs(value - warm.entities[entity]!.state.values[key]!) > 10);
    assert.ok(moved.length > 0, name);
  }
  const pond = createScene(BUILT_IN.ripples!.scene, LIBRARY);
  let plinks = 0;
  const stepped = (level: number, more: readonly { input: string; value: number }[] = []) => {
    plinks += stepScene(pond, [{ input: "level of voice voice", value: level, to: ["pond"] }, ...more], 1 / 120).events.filter(({ name }) => name === "plink").length;
  };
  // Just touched: a note is the touch's own, and no drop.
  stepped(0, [{ input: "hit", value: 1 }]);
  for (let i = 0; i < 60; i++) stepped(i > 10 && i < 40 ? 0.6 : 0);
  assert.equal(plinks, 0);
  // Left alone for four seconds: each note is one.
  for (let i = 0; i < 120 * 4; i++) stepped(0);
  for (let i = 0; i < 120; i++) stepped(i > 10 && i < 40 ? 0.6 : 0);
  for (let i = 0; i < 120; i++) stepped(i > 10 && i < 40 ? 0.6 : 0);
  assert.equal(plinks, 2);
});
