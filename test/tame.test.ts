import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDip, checkDip, DEEPEST, dipAt, findDip, partsOf, TAME, trimDip } from "../web/sources/tame.ts";
import { loudnessOf, peakOf } from "../web/sources/loudness.ts";

const rate = 8000;
/** Rain: a quiet hiss for `seconds`, with a clap `clapDb` louder from `at` for `long` seconds. */
const rain = (seconds: number, at: number, long: number, gain = 10) => {
  const out = new Float32Array(seconds * rate);
  let s = 7;
  for (let i = 0; i < out.length; i++) {
    s = (s * 16807) % 2147483647;
    const t = i / rate;
    out[i] = (s / 2147483647 - 0.5) * 0.05 * (t >= at && t < at + long ? gain : 1);
  }
  return out;
};

test("a part far louder than the rest is found and brought down, ramped, and nothing else", () => {
  const sound = rain(6, 3, 0.8);
  const dip = findDip([sound], rate);
  const parts = partsOf(dip);
  assert.equal(parts.length, 1);
  const [part] = parts;
  // It covers the clap, with its ramps a little either side.
  assert.ok(part!.start < 3 && part!.start > 2.4, `starts at ${part!.start}`);
  assert.ok(part!.end > 3.8 && part!.end < 4.5, `ends at ${part!.end}`);
  // 20 dB over the body, 6 dB let through, 75% of the remaining 14 dB taken off.
  assert.ok(part!.deepest < -9 && part!.deepest > -12, `down ${part!.deepest}`);
  // The rain either side is untouched.
  assert.equal(dipAt(dip, 1), 0);
  assert.equal(dipAt(dip, 5.5), 0);
  // Applied: the peak and the loudness come down, and the rain stays as it was.
  const [tamed] = applyDip([sound], rate, dip);
  assert.ok(peakOf([tamed!]) < peakOf([sound]) * 0.5);
  assert.ok(loudnessOf([tamed!], rate) < loudnessOf([sound], rate) - 3);
  assert.equal(tamed![rate], sound[rate]);
});

test("the settings: more let through finds less, less taken off dips less", () => {
  const sound = rain(6, 3, 0.8);
  const deepest = (above: number, amount: number) => Math.min(0, ...findDip([sound], rate, { above, amount }).map((p) => p.db));
  assert.ok(deepest(12, 0.75) > deepest(6, 0.75));
  assert.ok(deepest(6, 0.3) > deepest(6, 0.75));
  assert.deepEqual(findDip([sound], rate, { above: 6, amount: 0 }), []);
});

test("an even sound, a short one and silence have nothing to tame", () => {
  assert.deepEqual(findDip([rain(4, 0, 0, 1)], rate), []);
  assert.deepEqual(findDip([rain(1, 0.3, 0.2)].map((c) => c.subarray(0, rate / 2)), rate), []);
  assert.deepEqual(findDip([new Float32Array(rate * 3)], rate), []);
});

test("a sound's own attack and decay is its character, never a loud part", () => {
  // A chime ringing out over 3 s: loud at first, quieter after, by nature.
  const chime = new Float32Array(3 * rate).map((_, i) => 0.5 * Math.exp((-1.5 * i) / rate) * Math.sin((2 * Math.PI * 554 * i) / rate));
  assert.deepEqual(findDip([chime], rate), []);
  // Three knocks, each as loud as the first: the sound is its knocks.
  const knocks = new Float32Array(Math.round(1.5 * rate)).map((_, i) => [0.05, 0.5, 0.95].reduce((sum, k) => sum + (i / rate > k ? 0.9 * Math.exp(-(i / rate - k) * 40) * Math.sin(i * 1.3) : 0), 0));
  assert.deepEqual(findDip([knocks], rate), []);
  // Rain that starts with its clap: the clap is its start.
  assert.deepEqual(findDip([rain(6, 0, 0.8)], rate), []);
});

test("a dip never goes deeper than DEEPEST", () => {
  const dip = findDip([rain(6, 3, 0.8, 300)], rate, { above: 3, amount: 1 });
  assert.ok(dip.every((p) => p.db >= DEEPEST));
});

test("a dip is found in the file's seconds, from where its part starts", () => {
  const dip = findDip([rain(6, 3, 0.8)], rate, TAME, 10);
  assert.ok(partsOf(dip)[0]!.start > 12);
});

test("trimming keeps the dip inside, cuts it at an edge, and shifts it to start at 0", () => {
  const dip = [{ at: 2, db: 0 }, { at: 3, db: -8 }, { at: 4, db: -8 }, { at: 5, db: 0 }];
  assert.deepEqual(trimDip(dip, 3.5, 3), [{ at: 0, db: -8 }, { at: 0.5, db: -8 }, { at: 1.5, db: 0 }]);
  assert.deepEqual(trimDip(dip, 0, 2.5), [{ at: 2, db: 0 }, { at: 2.5, db: -4 }]);
  assert.deepEqual(trimDip(dip, 6, 2), []);
});

test("a dip read back is made safe", () => {
  assert.equal(checkDip("x"), undefined);
  assert.equal(checkDip([{ at: 1, db: 0 }]), undefined);
  assert.deepEqual(checkDip([{ at: 2, db: -40 }, { at: 1, db: 0 }, { at: NaN, db: -1 }, { at: 3, db: 5 }]), [{ at: 1, db: 0 }, { at: 2, db: DEEPEST }, { at: 3, db: 0 }]);
});
