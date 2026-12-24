import { test } from "node:test";
import assert from "node:assert/strict";
import { volumeCurve } from "../web/sources/analyse.ts";
import { checkMarks } from "../web/sources/clip.ts";
import { KNOBS, moveOf, MOVES, surprised, withMove } from "../web/sources/moves.ts";
import { fitParts, named, newPart, partAt, partName, partsFrom, roomFor, slidTo, withEnd, WHOLE, type SoundPart } from "../web/sources/parts.ts";
import { findPhases, fitPhases } from "../web/sources/phases.ts";
import { block, checkRecipe, checkSequence, drawn, loopLength, MOST_ROWS, PRESETS, sequenceMarks, slotsOf, stepsOf, valueAt, withLane, withSlots, type Sequence } from "../web/sources/sequence.ts";
import { windUpSamples, EXAMPLE_RATE } from "../web/audio/example.ts";

const part = { start: 0, end: 2 };
const phases = { attack: 1, release: 1.25 };
const parts = partsFrom(phases, part);
const PERIOD = 0.5;
const words = { moment: "hit", span: "note" };
const play = (sequence: Sequence, of: readonly SoundPart[] = parts, within = part) => stepsOf(sequence, of, within, PERIOD);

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

test("phases stay inside the sound, and make a part each, but for one that is not there", () => {
  assert.deepEqual(fitPhases({ attack: Number.NaN, release: 9 }, part), { attack: 0, release: 1.92 });
  assert.deepEqual(parts.map(({ role, start, end }) => [role, start, end]), [["windup", 0, 1], ["attack", 1, 1.25], ["release", 1.25, 2]]);
  assert.deepEqual(partsFrom({ attack: 0, release: 0.2 }, part).map(({ role }) => role), ["attack", "release"]);
});

test("a part stops at its other end and at the sound's ends, and slides whole", () => {
  const hit = (all: readonly SoundPart[]) => all.find(({ id }) => id === "attack")!;
  assert.equal(hit(withEnd(parts, "attack", "start", 5, part)).start, 1.21);
  assert.equal(hit(withEnd(parts, "attack", "start", -5, part)).start, 0);
  assert.equal(hit(withEnd(parts, "attack", "end", 5, part)).end, 2);
  assert.deepEqual([hit(slidTo(parts, "attack", 9, part)).start, hit(slidTo(parts, "attack", 9, part)).end], [1.75, 2]);
  // The shortest is the one touched, where one is inside another.
  const inside = [...parts, newPart(parts, 0.6, 0.4, part)];
  assert.equal(partAt(inside, 0.5)!.id, "p1");
  assert.equal(partName(inside, inside[3]!), "Hit 1");
  assert.equal(partName(inside, parts[1]!), "Hit 2");
  assert.deepEqual(roomFor([parts[1]!], part), { start: 0, end: 1 });
  assert.deepEqual(roomFor(parts, part), { start: 0.8, end: 1.2 });
  // Read back: what is outside, unreadable or twice there is left out.
  assert.deepEqual(fitParts([...parts, parts[0], { id: "x", role: "kazoo", start: 0, end: 1 }, { id: "y", role: "attack", start: 5, end: 6 }, null], part), parts);
  assert.deepEqual(fitParts("no", part), []);
});

/** A spliced sample: its tail first, two hits, its build-up last. */
const SPLICED: readonly SoundPart[] = [
  { id: "t", role: "release", start: 0, end: 0.5 }, { id: "h1", role: "attack", start: 0.6, end: 0.7 }, { id: "h2", role: "attack", start: 0.8, end: 1 }, { id: "b", role: "windup", start: 1, end: 2 },
];

test("parts play by what they are, not by where they are, and those of a kind in turn", () => {
  const played = play(PRESETS["In order"]!, SPLICED);
  assert.deepEqual(played.steps.map(({ at, from, lasts }) => [at, from, +lasts.toFixed(6)]), [[0, 1, 1], [1, 0.6, 0.1], [1.1, 0, 0.5]]);
  assert.deepEqual(sequenceMarks(PRESETS["In order"]!, played, SPLICED, words, 2), [
    { word: "hit", at: 1, strength: 1 }, { word: "hit", at: 1.1, strength: 1 }, { word: "note", start: 0, end: 1, strength: 1 },
  ]);
  assert.deepEqual(play(PRESETS.Remix!, SPLICED).sources[0]!.map((it) => it!.id), ["b", "h1", "h2", "h1", "t", "t"]);
  // One chosen for a block is its own; once deleted, the next of its kind again.
  const chosen = { rows: [[{ ...block("attack"), part: "h2" }, { ...block("attack"), part: "gone" }, { ...block("attack"), part: WHOLE }]] };
  assert.deepEqual(play(chosen, SPLICED).sources[0]!.map((it) => it!.id), ["h2", "h1", WHOLE]);
});

test("a template's slots are filled with any part, and stay filled in another template", () => {
  const slots = { attack: "t", windup: WHOLE };
  const read = (name: string) => play(withSlots(PRESETS[name]!, slots), SPLICED).sources[0]!.map((it) => it!.id);
  assert.deepEqual(read("Remix"), [WHOLE, "t", "t", "t", "t", "t"]);
  assert.deepEqual(read("Stutter"), ["t", "t", "t"]);
  assert.deepEqual(slotsOf(PRESETS.Remix!), ["windup", "attack", "release"]);
  assert.deepEqual(slotsOf(PRESETS.Shuffle!), ["release", "all"]);
  // One piece's own comes first; a slot whose part was deleted takes those of its kind again.
  assert.equal(play({ rows: [[{ ...block("attack"), part: "h2" }]], slots }, SPLICED).sources[0]![0]!.id, "h2");
  assert.equal(play({ rows: [[block("attack")]], slots: { attack: "gone" } }, SPLICED).sources[0]![0]!.id, "h1");
  assert.deepEqual(checkSequence({ ...PRESETS.Riser, slots: { attack: "t", kazoo: "x", release: 3 } }), { ...PRESETS.Riser, slots: { attack: "t" } });
  for (const preset of Object.values(PRESETS)) {
    const it = withSlots(preset, slots);
    const played = play(it, SPLICED);
    assert.deepEqual(checkMarks(sequenceMarks(it, played, SPLICED, words, played.end), played.end), []);
  }
});

test("without a kind of part, steps play another and a plain piece is left out; with no parts, it is all a hit", () => {
  const drum = SPLICED.slice(1, 2);
  assert.deepEqual(play(PRESETS.Riser!, drum).sources[0]!.map((it) => it?.id), ["h1", "h1", undefined]);
  assert.equal(play(PRESETS.Riser!, drum).blocks[2]!.start, play(PRESETS.Riser!, drum).blocks[2]!.end);
  for (const [name, preset] of Object.entries(PRESETS)) assert.ok(play(preset, []).steps.length > 0, name);
  assert.equal(play(PRESETS["In order"]!, []).end, 2);
});

test("a sequence kept with phases opens with parts that play the same", () => {
  const old = { from: "s", phases, sequence: JSON.parse(JSON.stringify(PRESETS.Remix)) };
  const read = checkRecipe(old, part);
  assert.deepEqual(read.parts, parts);
  assert.deepEqual(play(read.sequence, read.parts), play(PRESETS.Remix!));
  assert.deepEqual(checkRecipe({ from: "s", sequence: PRESETS.Riser!, parts: [] }, part).parts, []);
});

test("every preset's pieces are named for what they do, and every move plays, by itself and thrown", () => {
  const names = (name: string) => PRESETS[name]!.rows.map((row) => row.map(moveOf));
  assert.deepEqual(names("Remix"), [["Rise", "Repeat", "Repeat", "Plain", "Melody", "Fade"]]);
  assert.deepEqual(["Bounce", "Shuffle", "Swell", "Rhythm", "Stutter"].map((name) => names(name)[0]![0]), ["Bounce", "Shuffle", "Swell", "Rhythm", "Repeat"]);
  assert.deepEqual(["Freeze", "Pulse", "Melody"].map((name) => names(name)[0]![1]), ["Freeze", "Pulse", "Melody"]);
  let seed = 1;
  const random = () => drawn(seed++);
  for (const [name, { knobs }] of Object.entries(MOVES)) {
    const b = withMove({ ...block("release"), part: "release" }, name);
    assert.equal(moveOf({ ...b, move: undefined } as unknown as typeof b), name);
    assert.equal(b.part, "release");
    assert.ok(play({ rows: [[b]] }).steps.length > 0, name);
    // Each control says what was set by it.
    for (const id of knobs) {
      const { list, min, max, get, set } = KNOBS[id];
      for (const value of list ?? [min, max]) assert.ok(Math.abs(get(set(b, value)) - value) < 1e-6, `${name} ${id}`);
    }
  }
  for (let i = 0; i < 40; i++) {
    const thrown = surprised(withMove(block("attack"), Object.keys(MOVES)[i % 11]!), random);
    assert.ok(play({ rows: [[thrown]] }).steps.length > 0, thrown.move);
    assert.deepEqual(checkSequence({ rows: [[thrown]] }), { rows: [[thrown]] });
  }
});

test("every preset, on sounds of different shapes, reads only inside its sound and makes marks a clip may hold", () => {
  const sounds = [{ phases, part }, { phases: { attack: 0, release: 0.1 }, part: { start: 0, end: 0.4 } }, { phases: { attack: 3, release: 4 }, part: { start: 2.5, end: 8 } }];
  for (const [name, preset] of Object.entries(PRESETS)) {
    for (const it of sounds) {
      const played = play(preset, partsFrom(it.phases, it.part), it.part);
      assert.ok(played.steps.length > 0, name);
      for (const step of played.steps) {
        assert.ok(step.from >= it.part.start - 1e-9 && step.from + step.lasts * step.rate <= it.part.end + 1e-6, `${name} reads ${step.from} to ${step.from + step.lasts * step.rate}`);
        assert.ok(step.strength > 0 && step.strength <= 1 && step.at >= 0, name);
      }
      const marks = sequenceMarks(preset, played, partsFrom(it.phases, it.part), words, played.end);
      assert.ok(marks.length > 0, `${name} has no marks`);
      assert.deepEqual(checkMarks(marks, played.end), [], name);
      assert.deepEqual(play(preset, partsFrom(it.phases, it.part), it.part), played, `${name} is the same each time`);
    }
  }
});

test("In order plays the sound as it is: three steps joined into one, a hold as it winds up and a tap at its attack", () => {
  const sequence = PRESETS["In order"]!;
  const played = play(sequence);
  assert.deepEqual(played.steps.map(({ at, from, rate, joins, joined }) => ({ at, from, rate, joins, joined })), [
    { at: 0, from: 0, rate: 1, joins: false, joined: true },
    { at: 1, from: 1, rate: 1, joins: true, joined: true },
    { at: 1.25, from: 1.25, rate: 1, joins: true, joined: false },
  ]);
  assert.deepEqual(sequenceMarks(sequence, played, parts, words, 2), [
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
  const played = play(PRESETS.Rhythm!);
  const hits = played.steps.filter((step) => step.row === 0 && step.block === 0).map((step) => step.index);
  assert.deepEqual(hits, [0, 3, 6, 8, 11, 14]);
  assert.ok(played.steps.some((step) => step.row === 1 && step.at < 1));
});

test("grains are a held tone: one hold, not a tap each", () => {
  const marks = sequenceMarks(PRESETS.Freeze!, play(PRESETS.Freeze!), parts, words, 4);
  assert.equal(marks.filter((mark) => "at" in mark).length, 2);
  assert.deepEqual(marks.filter((mark) => "start" in mark).map((mark) => ("start" in mark ? mark.start : 0)), [0.25]);
  // No words for them in the scene: no marks.
  assert.deepEqual(sequenceMarks(PRESETS.Freeze!, play(PRESETS.Freeze!), parts, { moment: "", span: "" }, 4), []);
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
  assert.equal(loopLength(play(PRESETS["In order"]!), 0.6), 2.4);
});

test("a sequence read back is made safe", () => {
  for (const preset of Object.values(PRESETS)) assert.deepEqual(checkSequence(JSON.parse(JSON.stringify(preset))), preset);
  const safe = checkSequence({ rows: [[{ phase: "tail", steps: 1e9, lanes: { pitch: { from: Number.NaN, to: 99, varies: "kazoo", cells: [] } } }], [], 3, [{}], [{}], [{}]] });
  assert.ok(safe.rows.length >= 1 && safe.rows.length <= MOST_ROWS);
  assert.equal(safe.rows[0]![0]!.phase, "all");
  assert.equal(safe.rows[0]![0]!.lanes.pitch.to, 24);
  assert.deepEqual(checkSequence(undefined), PRESETS["In order"]);
});

test("a region is no kind of part, may have any name, and is kept with both", () => {
  const within = { start: 0, end: 2 };
  const parts: SoundPart[] = [{ id: "attack", role: "attack", start: 0, end: 0.2 }];
  const one = newPart(parts, 1.4, 0.6, within, "region");
  assert.deepEqual([one.role, one.start, one.end], ["region", 0.6, 1.4]);
  const two = { ...one, id: "p2", start: 1.5, end: 1.9 };
  assert.deepEqual([partName([...parts, one], one), partName([...parts, one, two], two)], ["Region", "Region 2"]);
  const breath = named(two, "  my   breath ");
  assert.equal(partName([...parts, one, breath], breath), "my breath");
  // One with a name of its own is not counted among those of its kind.
  assert.equal(partName([...parts, one, breath], one), "Region");
  assert.deepEqual(fitParts([...parts, one, breath], within), [...parts, one, breath]);
  assert.deepEqual(named(breath, " "), two);
});
