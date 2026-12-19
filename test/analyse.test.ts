import { test } from "node:test";
import assert from "node:assert/strict";
import { HOP, suggestMarks, volumeCurve } from "../web/sources/analyse.ts";

const WORDS = { moment: "hit", span: "note" };
import { checkMarks, clipInputs, isSpan } from "../web/sources/clip.ts";

const RATE = 8000;

/** A made-up sound: `seconds` long, its loudness at each time given by `level`. */
function sound(seconds: number, level: (t: number) => number): Float32Array {
  const samples = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < samples.length; i++) samples[i] = level(i / RATE) * Math.sin(2 * Math.PI * 220 * (i / RATE));
  return samples;
}

test("the volume curve is the RMS of each 10 ms", () => {
  const curve = volumeCurve(sound(1, () => 1), RATE);
  assert.equal(curve.length, Math.round(1 / HOP));
  // A sine of amplitude 1 has an RMS of 1/√2 (near it, over 2.2 periods).
  assert.ok(Math.abs(curve[50]! - Math.SQRT1_2) < 0.03, String(curve[50]));
  assert.deepEqual(volumeCurve(new Float32Array(0), RATE), []);
});

test("clicks become hits at their times, and silence suggests nothing", () => {
  // Three short clicks over quiet.
  const clicks = [0.3, 0.8, 1.4];
  const curve = volumeCurve(sound(2, (t) => (clicks.some((c) => t >= c && t < c + 0.03) ? 1 : 0.02)), RATE);
  const hits = suggestMarks(curve, WORDS).filter((m) => !isSpan(m));
  assert.equal(hits.length, 3);
  hits.forEach((hit, i) => assert.ok(Math.abs(("at" in hit ? hit.at : 0) - clicks[i]!) <= 0.03, JSON.stringify(hit)));
  assert.deepEqual(suggestMarks(volumeCurve(new Float32Array(RATE), RATE), WORDS), []);
});

test("a wind-up: a note over the winding, a hit where it springs", () => {
  // Rising from quiet over 1.2 s, a loud spring at 1.2 s, then a short tail.
  const curve = volumeCurve(sound(2, (t) => (t < 1.2 ? 0.2 + 0.5 * (t / 1.2) : t < 1.25 ? 1 : 0.6 * Math.exp(-(t - 1.25) * 12))), RATE);
  const marks = suggestMarks(curve, WORDS);
  const note = marks.find(isSpan);
  assert.ok(note, "a note");
  assert.ok(note.start <= 0.3 && note.end >= 1.1, JSON.stringify(note));
  assert.ok(marks.some((m) => !isSpan(m) && Math.abs(m.at - 1.2) <= 0.03), JSON.stringify(marks));
  // What the wand suggests can always be played.
  assert.deepEqual(checkMarks(marks, 2), []);
});

test("two loud stretches with no gap between them stay two notes, with a gap kept", () => {
  const curve = volumeCurve(sound(2, (t) => (t < 0.9 ? 0.8 : t < 0.92 ? 0.1 : 0.8)), RATE);
  const notes = suggestMarks(curve, WORDS).filter(isSpan);
  assert.equal(notes.length, 2);
  assert.ok(notes[1]!.start - notes[0]!.end >= 0.05 - 1e-9);
  assert.deepEqual(checkMarks(notes, 2), []);
});

test("the example wind-up: the wand finds its winding and its spring", async () => {
  const { windUpSamples, wavFile, EXAMPLE_RATE } = await import("../web/audio/example.ts");
  const samples = windUpSamples();
  const marks = suggestMarks(volumeCurve(samples, EXAMPLE_RATE), WORDS);
  assert.deepEqual(checkMarks(marks, 2), []);
  // A hit where it springs.
  assert.ok(marks.some((m) => !isSpan(m) && Math.abs(m.at - 1.2) <= 0.03), JSON.stringify(marks));
  // A WAV of the right size, with its header.
  const wav = wavFile(samples, EXAMPLE_RATE);
  assert.equal(wav.length, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF");
});

test("a sound that starts with a knock starts with a hit, just after 0", () => {
  const rate = 8000;
  const samples = new Float32Array(rate);
  for (let i = 0; i < 400; i++) samples[i] = Math.sin(i) * (1 - i / 400);
  const hits = suggestMarks(volumeCurve(samples, rate), WORDS).filter((m) => !isSpan(m));
  assert.equal(hits.length, 1);
  assert.equal((hits[0] as { at: number }).at, 0.01);
  assert.equal(clipInputs(hits, 0, 0.02).hit, 1);
});

test("a tone pulsed once a second from the start gets a hit on each pulse, the first too", () => {
  const rate = 8000;
  const samples = new Float32Array(rate * 3);
  // A 220 Hz tone on for 0.3 s of each second, swelling in over its first 20 ms.
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const into = t % 1;
    samples[i] = into < 0.3 ? Math.sin(2 * Math.PI * 220 * t) * Math.min(1, into / 0.02) : 0;
  }
  const hits = suggestMarks(volumeCurve(samples, rate), WORDS).filter((m) => !isSpan(m)) as { at: number }[];
  assert.deepEqual(hits.map((h) => Math.round(h.at)), [0, 1, 2], JSON.stringify(hits));
});
