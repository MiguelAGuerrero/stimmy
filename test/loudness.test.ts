import { test } from "node:test";
import assert from "node:assert/strict";
import { amplitude, fitGain, headroomOf, kWeighting, LEAST, loudnessOf, meetingOf, middleOf, MOST, peakOf, SILENT, spreadOf, suggest } from "../web/sources/loudness.ts";

const sine = (hz: number, peak: number, seconds: number, rate: number, silentAfter = 0) => {
  const out = new Float32Array(Math.round((seconds + silentAfter) * rate));
  for (let i = 0; i < Math.round(seconds * rate); i++) out[i] = peak * Math.sin((2 * Math.PI * hz * i) / rate);
  return out;
};
const near = (actual: number, expected: number, within: number) => assert.ok(Math.abs(actual - expected) <= within, `${actual} is not within ${within} of ${expected}`);

test("the K-weighting at 48 kHz is the standard's", () => {
  const [shelf, highPass] = kWeighting(48000);
  near(shelf.b0, 1.53512485958697, 1e-9);
  near(shelf.b1, -2.69169618940638, 1e-9);
  near(shelf.b2, 1.19839281085285, 1e-9);
  near(shelf.a1, -1.69065929318241, 1e-9);
  near(shelf.a2, 0.73248077421585, 1e-9);
  near(highPass.a1, -1.99004745483398, 1e-9);
  near(highPass.a2, 0.99007225036621, 1e-9);
});

test("a 1 kHz sine at −23 dBFS in stereo is −23 LUFS (EBU Tech 3341, case 1), at 48 and 44.1 kHz", () => {
  for (const rate of [48000, 44100]) {
    const channel = sine(1000, amplitude(-23), 20, rate);
    near(loudnessOf([channel, channel], rate), -23, 0.1);
    // One channel is half the energy: 3 dB quieter.
    near(loudnessOf([channel], rate), -26, 0.1);
  }
});

test("silence is left out: a sound with quiet after it is about as loud as without", () => {
  const rate = 44100;
  // Only the few blocks across the tone's end count, part full: the ten silent seconds do not.
  near(loudnessOf([sine(440, 0.5, 2, rate, 10)], rate), loudnessOf([sine(440, 0.5, 2, rate)], rate), 0.5);
  assert.equal(loudnessOf([new Float32Array(rate)], rate), SILENT);
  assert.equal(loudnessOf([], rate), SILENT);
});

test("a click shorter than a block is measured too", () => {
  const rate = 44100;
  assert.ok(Number.isFinite(loudnessOf([sine(1000, 0.8, 0.05, rate)], rate)));
});

test("loudness follows level: half the amplitude is 6 dB quieter", () => {
  const rate = 44100;
  near(loudnessOf([sine(500, 0.8, 2, rate)], rate) - loudnessOf([sine(500, 0.4, 2, rate)], rate), 6.02, 0.05);
});

test("the peak is the loudest sample of any channel", () => {
  assert.equal(peakOf([Float32Array.from([0.1, -0.2]), Float32Array.from([0.05, -0.7])]), Float32Array.from([0.7])[0]);
});

test("the middle is the median of the sounds with something to hear", () => {
  assert.equal(middleOf([{ loudness: -30, peak: 1 }, { loudness: -10, peak: 1 }, { loudness: -20, peak: 1 }]), -20);
  assert.equal(middleOf([{ loudness: -30, peak: 1 }, { loudness: -20, peak: 1 }, { loudness: SILENT, peak: 0 }]), -25);
  assert.equal(middleOf([{ loudness: SILENT, peak: 0 }]), undefined);
});

test("each sound is moved toward the level, up 12 dB at most, on half-dB steps", () => {
  const measures = [{ loudness: -14.2, peak: 0.5 }, { loudness: -40, peak: 0.01 }, { loudness: -22, peak: 0.1 }];
  const [loud, quiet, middle] = suggest(measures, -22);
  assert.deepEqual(loud, { gain: -8, held: false });
  // As far as a gain goes: 6 dB short of the middle still, but not held by its peak.
  assert.deepEqual(quiet, { gain: MOST, held: false });
  assert.deepEqual(middle, { gain: 0, held: false });
});

test("a gain never lifts a peak past −1 dBFS: the sound says its peak held it", () => {
  // A peak of 0.5 is −6 dB: 5 dB of room under the ceiling.
  assert.equal(headroomOf(0.5), 5);
  assert.deepEqual(suggest([{ loudness: -30, peak: 0.5 }], -20), [{ gain: 5, held: true }]);
  assert.equal(fitGain(9, 0.5), 5);
  assert.equal(fitGain(-20, 0.5), -20);
  assert.equal(fitGain(-30, 0.5), LEAST);
  // A file that already clips may only come down.
  assert.ok(headroomOf(1.2) < 0);
  // A sound with nothing to hear is left as it is.
  assert.deepEqual(suggest([{ loudness: SILENT, peak: 0 }], -20), [{ gain: 0, held: false }]);
});

test("the spread is the distance from the quietest to the loudest", () => {
  assert.equal(spreadOf([-30, -12, -20, SILENT]), 18);
  assert.equal(spreadOf([-20]), 0);
});

test("the set meets where every sound can reach: sound effects made as loud as they go", () => {
  // A click and a knock, each peaking at −0.1 dB, quiet to the ear; a pad and a whoosh, also peaking there, loud.
  const peak = amplitude(-0.1);
  const set = [{ loudness: -18.6, peak }, { loudness: -16.1, peak }, { loudness: -4.2, peak }, { loudness: -4.1, peak }];
  // The middle (−10.15) is out of the click's reach: it can only come down 1 dB, to −19.6. They meet there.
  assert.equal(meetingOf(set), -19.6);
  const after = suggest(set, meetingOf(set)!).map((s, i) => set[i]!.loudness + s.gain);
  assert.ok(spreadOf(after) <= 2.5, `spread ${spreadOf(after)}`);
  // With room to lift, the set meets at its middle.
  assert.equal(meetingOf([{ loudness: -30, peak: 0.05 }, { loudness: -20, peak: 0.1 }, { loudness: -10, peak: 0.5 }]), -20);
  // One sound that cannot be lifted at all never takes the set more than 12 dB under the middle.
  assert.equal(meetingOf([{ loudness: -40, peak: 1 }, { loudness: -10, peak: 0.5 }, { loudness: -10, peak: 0.5 }]), -22);
  assert.equal(meetingOf([{ loudness: SILENT, peak: 0 }]), undefined);
});
