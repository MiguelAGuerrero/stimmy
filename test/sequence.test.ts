import { test } from "node:test";
import assert from "node:assert/strict";
import { volumeCurve } from "../web/sources/analyse.ts";
import { checkMarks } from "../web/sources/clip.ts";
import { findPhases, fitPhases, moveEdge, phaseAt, regionOf } from "../web/sources/phases.ts";
import { block, checkSequence, diced, drawn, loopLength, MOST_ROWS, PRESETS, sequenceMarks, stepsOf, valueAt, withLane, type Sequence } from "../web/sources/sequence.ts";
import { windUpSamples, EXAMPLE_RATE } from "../web/audio/example.ts";

const part = { start: 0, end: 2 };
const phases = { attack: 1, release: 1.25 };
const PERIOD = 0.5;
const words = { moment: "hit", span: "note" };
const play = (sequence: Sequence, of = phases, within = part) => stepsOf(sequence, of, within, PERIOD);

test("the example's attack is found where its spring lets go", () => {
  const curve = volumeCurve(windUpSamples(), EXAMPLE_RATE);
  const end = curve.length / 100;
  const found = findPhases(curve, { start: 0, end });
  assert.ok(Math.abs(found.attack - 1.2) < 0.05, `attack at ${found.attack}`);
  assert.ok(found.release > found.attack && found.release < end);
});

test("a sound that starts with its attack has no wind-up, and one that is silent still has phases", () => {
  const decay = Array.from({ length: 100 }, (_, i) => Math.exp(-i / 10));
  const drum = findPhases(decay, { start: 0, end: 1 });
  assert.equal(drum.attack, 0);
  assert.ok(drum.release < 0.5);
  const silent = findPhases(new Array<number>(100).fill(0), { start: 0, end: 1 });
  assert.ok(silent.release > silent.attack && silent.release < 1);
  // Trimmed: the phases are found within the part that plays, in the file's seconds.
  const trimmed = findPhases([...new Array<number>(50).fill(1), ...new Array<number>(50).fill(0.01), ...decay], { start: 0.8, end: 2 });
  assert.ok(Math.abs(trimmed.attack - 1) < 0.03, `attack at ${trimmed.attack}`);
});

test("an edge stops at the other and at the sound's ends", () => {
  assert.equal(moveEdge(phases, "attack", 5, part).attack, 1.25 - 0.08);
  assert.equal(moveEdge(phases, "attack", -5, part).attack, 0);
  assert.equal(moveEdge(phases, "release", 5, part).release, 2 - 0.08);
  assert.equal(moveEdge(phases, "release", 0, part).release, 1.08);
  assert.deepEqual(fitPhases({ attack: Number.NaN, release: 9 }, part), { attack: 0, release: 1.92 });
  assert.deepEqual(regionOf("attack", phases, part), { start: 1, end: 1.25 });
  assert.equal(phaseAt(0.5, phases), "windup");
  assert.equal(phaseAt(1.25, phases), "release");
});

test("every preset, on sounds of different shapes, reads only inside its sound and makes marks a clip may hold", () => {
  const sounds = [{ phases, part }, { phases: { attack: 0, release: 0.1 }, part: { start: 0, end: 0.4 } }, { phases: { attack: 3, release: 4 }, part: { start: 2.5, end: 8 } }];
  for (const [name, preset] of Object.entries(PRESETS)) {
    for (const it of sounds) {
      const played = play(preset, it.phases, it.part);
      assert.ok(played.steps.length > 0, name);
      for (const step of played.steps) {
        assert.ok(step.from >= it.part.start - 1e-9 && step.from + step.lasts * step.rate <= it.part.end + 1e-6, `${name} reads ${step.from} to ${step.from + step.lasts * step.rate}`);
        assert.ok(step.strength > 0 && step.strength <= 1 && step.at >= 0, name);
      }
      const marks = sequenceMarks(preset, played, it.phases, words, played.end);
      assert.ok(marks.length > 0, `${name} has no marks`);
      assert.deepEqual(checkMarks(marks, played.end), [], name);
      assert.deepEqual(play(preset, it.phases, it.part), played, `${name} is the same each time`);
    }
  }
});

test("As it is plays the sound as it is: three steps joined into one, a hold as it winds up and a tap at its attack", () => {
  const sequence = PRESETS["As it is"]!;
  const played = play(sequence);
  assert.deepEqual(played.steps.map(({ at, from, rate, joins, joined }) => ({ at, from, rate, joins, joined })), [
    { at: 0, from: 0, rate: 1, joins: false, joined: true },
    { at: 1, from: 1, rate: 1, joins: true, joined: true },
    { at: 1.25, from: 1.25, rate: 1, joins: true, joined: false },
  ]);
  assert.deepEqual(sequenceMarks(sequence, played, phases, words, 2), [
    { word: "hit", at: 1, strength: 1 },
    { word: "note", start: 0, end: 1, strength: 1 },
  ]);
});

test("a riser's steps come faster, higher and stronger, over the beats it is given", () => {
  const played = play(PRESETS.Riser!);
  const rise = played.steps.filter((step) => step.block === 0);
  assert.equal(rise.length, 20);
  assert.equal(played.blocks[0]!.end, 4 * PERIOD);
  for (let i = 2; i < rise.length; i++) {
    assert.ok(rise[i]!.at - rise[i - 1]!.at < rise[i - 1]!.at - rise[i - 2]!.at);
    assert.ok(rise[i]!.semitones >= rise[i - 1]!.semitones && rise[i]!.strength > rise[i - 1]!.strength);
  }
});

test("a rest in a pattern is no step and no mark, and rows play together", () => {
  const played = play(PRESETS.Euclid!);
  const hits = played.steps.filter((step) => step.row === 0 && step.block === 0).map((step) => step.index);
  assert.deepEqual(hits, [0, 3, 6, 8, 11, 14]);
  assert.ok(played.steps.some((step) => step.row === 1 && step.at < 1));
});

test("grains are a held tone: one hold, not a tap each", () => {
  const marks = sequenceMarks(PRESETS.Freeze!, play(PRESETS.Freeze!), phases, words, 4);
  assert.equal(marks.filter((mark) => "at" in mark).length, 2);
  assert.deepEqual(marks.filter((mark) => "start" in mark).map((mark) => ("start" in mark ? mark.start : 0)), [0.25]);
  // No words for them in the scene: no marks.
  assert.deepEqual(sequenceMarks(PRESETS.Freeze!, play(PRESETS.Freeze!), phases, { moment: "", span: "" }, 4), []);
});

test("what varies a lane scales strength and moves pitch, and chance keeps to a scale", () => {
  const b = block("attack", 4, 1, { strength: { varies: "pattern", cells: [1, 0.5], from: 0.8, to: 0.8 }, pitch: { varies: "pattern", cells: [0, 7] } });
  assert.deepEqual([0, 1, 2].map((i) => valueAt(b, "strength", i)), [0.8, 0.4, 0.8]);
  assert.deepEqual([0, 1].map((i) => valueAt(b, "pitch", i)), [0, 7]);
  const thrown = withLane(b, "pitch", { varies: "chance", depth: 1 });
  for (let i = 0; i < 4; i++) assert.ok([0, 3, 5, 7, 10].includes(((valueAt(thrown, "pitch", i) % 12) + 12) % 12));
});

test("a loop lasts whole beats", () => {
  assert.equal(loopLength(play({ rows: [[block("attack", 4, 3)]] }), PERIOD), 1.5);
  assert.equal(loopLength(play(PRESETS["As it is"]!), 0.6), 2.4);
});

test("a thrown block plays, and a sequence read back is made safe", () => {
  let seed = 1;
  const random = () => drawn(seed++);
  for (let i = 0; i < 40; i++) {
    const b = diced(block(i % 2 ? "release" : "windup", i % 3 ? 16 : 1), random);
    assert.ok(play({ rows: [[b]] }).steps.length > 0);
    assert.deepEqual(checkSequence({ rows: [[b]] }), { rows: [[b]] });
  }
  for (const preset of Object.values(PRESETS)) assert.deepEqual(checkSequence(JSON.parse(JSON.stringify(preset))), preset);
  const safe = checkSequence({ rows: [[{ phase: "tail", steps: 1e9, lanes: { pitch: { from: Number.NaN, to: 99, varies: "kazoo", cells: [] } } }], [], 3, [{}], [{}], [{}]] });
  assert.ok(safe.rows.length >= 1 && safe.rows.length <= MOST_ROWS);
  assert.equal(safe.rows[0]![0]!.phase, "all");
  assert.equal(safe.rows[0]![0]!.lanes.pitch.to, 24);
  assert.deepEqual(checkSequence(undefined), PRESETS.Remix);
});
