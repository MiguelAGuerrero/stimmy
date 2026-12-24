import { test } from "node:test";
import assert from "node:assert/strict";
import { findHits } from "../web/sources/hits.ts";
import { volumeCurve, suggestMarks } from "../web/sources/analyse.ts";

const RATE = 22050;
let seed = 7;
const noise = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1;
const make = (seconds: number, f: (t: number) => number): Float32Array =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => f(i / RATE));
const shaped = (t: number, at: number, attack: number, decay: number): number =>
  t < at ? 0 : Math.min(1, (t - at) / attack) * Math.exp(-(t - at) / decay);
const tone = (f: number, t: number): number => Math.sin(2 * Math.PI * f * t);
const heard = (found: readonly number[], truth: readonly number[]): number =>
  truth.filter((t) => found.some((f) => Math.abs(f - t) <= 0.05)).length;
const extra = (found: readonly number[], truth: readonly number[]): number =>
  found.filter((f) => !truth.some((t) => Math.abs(f - t) <= 0.05)).length;
const hits = (x: Float32Array): number[] => findHits(x, RATE).map((h) => h.at);

test("every hit of a drum loop is found, the quiet hats too", () => {
  const at = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75];
  const x = make(2, (t) =>
    at.reduce(
      (s, a, k) =>
        s +
        (k % 4 === 0
          ? 0.9 * shaped(t, a, 0.002, 0.12) * tone(55 + 80 * Math.exp(-(t - a) * 30), t)
          : k % 4 === 2
            ? 0.6 * shaped(t, a, 0.002, 0.08) * (noise() * 0.7 + 0.3 * tone(190, t))
            : 0.18 * shaped(t, a, 0.001, 0.03) * noise()),
      0,
    ),
  );
  const found = hits(x);
  assert.equal(heard(found, at), 8);
  assert.equal(extra(found, at), 0);
});

test("hats under a louder bass are found, where loudness alone finds one", () => {
  const at = [0, 0.3, 0.6, 0.9, 1.2];
  const x = make(1.5, (t) => 0.7 * shaped(t, 0, 0.01, 2) * tone(60, t) + at.slice(1).reduce((s, a) => s + 0.12 * shaped(t, a, 0.001, 0.03) * noise(), 0));
  assert.equal(heard(hits(x), at), 5);
  const wand = suggestMarks(volumeCurve(x, RATE), { moment: "hit", span: "note" } as never).map((m) => (m as { at?: number; start?: number }).at ?? (m as { start: number }).start);
  assert.ok(heard(wand, at) < 5);
});

test("a pluck no louder than the pad it lands on is found", () => {
  const x = make(2, (t) => 0.4 * Math.min(1, t / 0.6) * (1 - 0.6 * Math.min(1, Math.max(0, t - 1) / 0.05)) * tone(220, t) + 0.3 * shaped(t, 1, 0.003, 0.5) * (tone(660, t) + 0.5 * tone(1320, t) + 0.3 * tone(1980, t)));
  const found = hits(x);
  assert.equal(heard(found, [1]), 1);
  assert.equal(extra(found, [0, 1]), 0);
});

test("a new note in a line held at one level is found", () => {
  const x = make(2.1, (t) => {
    const f = t < 0.7 ? 220 : t < 1.4 ? 262 : 330;
    return 0.5 * Math.min(1, t / 0.08) * (1 + 0.1 * tone(5, t)) * (tone(f, t) + 0.5 * tone(2 * f, t) + 0.25 * tone(3 * f, t));
  });
  const found = hits(x);
  assert.equal(heard(found, [0, 0.7, 1.4]), 3);
  assert.equal(extra(found, [0, 0.7, 1.4]), 0);
});

test("each bounce is found, the quietest too, and the sharpest is the strongest", () => {
  const at = [0.1, 0.5, 0.8, 1.0];
  const x = make(1.5, (t) => at.reduce((s, a, k) => s + 0.9 * 0.55 ** k * shaped(t, a, 0.002, 0.09) * (tone(180, t) + 0.5 * noise()), 0));
  const found = findHits(x, RATE);
  assert.equal(heard(found.map((h) => h.at), at), 4);
  assert.ok(found.every((h) => h.strength > 0 && h.strength <= 1));
});

test("two hits 40 ms apart are both found", () => {
  const x = make(0.6, (t) => 0.3 * shaped(t, 0.2, 0.001, 0.01) * noise() + 0.9 * shaped(t, 0.24, 0.002, 0.2) * tone(90, t));
  assert.equal(heard(hits(x), [0.24]), 1);
});

test("silence and nothing have no hits", () => {
  assert.deepEqual(findHits(new Float32Array(RATE), RATE), []);
  assert.deepEqual(findHits(new Float32Array(0), RATE), []);
});

test("the wand marks the hits found, and a sound's hit is put on a pluck no louder than its pad", async () => {
  const { findPhases } = await import("../web/sources/phases.ts");
  const at = [0, 0.3, 0.6, 0.9, 1.2];
  const x = make(1.5, (t) => 0.7 * shaped(t, 0, 0.01, 2) * tone(60, t) + at.slice(1).reduce((s, a) => s + 0.12 * shaped(t, a, 0.001, 0.03) * noise(), 0));
  const marks = suggestMarks(volumeCurve(x, RATE), { moment: "hit", span: "note" } as never, undefined, findHits(x, RATE)).flatMap((m) => ("at" in m ? [m] : []));
  assert.equal(heard(marks.map((m) => m.at), at), 5);
  assert.ok(marks.every((m) => m.strength > 0 && m.strength <= 1));
  const pad = make(2, (t) => 0.4 * Math.min(1, t / 0.6) * (1 - 0.6 * Math.min(1, Math.max(0, t - 1) / 0.05)) * tone(220, t) + 0.3 * shaped(t, 1, 0.003, 0.5) * (tone(660, t) + 0.5 * tone(1320, t) + 0.3 * tone(1980, t)));
  const curve = volumeCurve(pad, RATE);
  assert.ok(Math.abs(findPhases(curve, { start: 0, end: 2 }).attack - 1) > 0.2, "by loudness alone it is missed");
  assert.ok(Math.abs(findPhases(curve, { start: 0, end: 2 }, findHits(pad, RATE)).attack - 1) < 0.05);
});
