// Bent by each other (docs/mockups/bent-by-each-other.html): whether listening gives what the three apart do not.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/bent-by-each-other.html", import.meta.url), "utf8");
const { band } = new Function(`${page.slice(page.indexOf("// ---- the model"), page.indexOf("// ---- the picture"))}\nreturn { band };`)();
const DT = 1 / 60;

/** Moments the picture comes clear, how evenly they come, the time spent in tune and the chords, over four minutes left alone. */
function left(seed: number, listen: boolean) {
  const b = band(seed * 977, listen), at: number[] = [], chords: string[] = [];
  let was = 1, before = 1, tuned = 0, same = 0, last = "";
  for (let i = 0; i < 240 / DT; i++) {
    b.step(DT);
    const knot = b.knot(), chord = b.chord();
    assert.ok(Number.isFinite(knot) && b.voices.every((v: { x: number }) => v.x >= -0.7 && v.x <= 2.6));
    if (was < 0.16 && was < before && was <= knot) at.push(b.now);
    before = was; was = knot;
    same = chord === last ? same + 1 : 0; last = chord;
    if (!chord.includes("·")) { tuned++; if (same * DT > 3 && chords.at(-1) !== chord) chords.push(chord); }
  }
  const gaps = at.slice(1).map((t, i) => t - at[i]!);
  const even = gaps.slice(1).filter((g, i) => Math.abs(g - gaps[i]!) < 0.15 * g).length / Math.max(1, gaps.length - 1);
  return { clear: at.length / 4, even, tuned: tuned / (240 / DT), chords };
}
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const seeds = Array.from({ length: 12 }, (_, i) => i + 1), apart = seeds.map((s) => left(s, false)), heard = seeds.map((s) => left(s, true));

test("listening, the picture comes clear at least five times as often as apart, and evenly", (t) => {
  t.diagnostic(`clear a minute: ${mean(heard.map((r) => r.clear)).toFixed(1)} listening, ${mean(apart.map((r) => r.clear)).toFixed(1)} apart; evenly ${mean(heard.map((r) => r.even)).toFixed(2)}, ${mean(apart.map((r) => r.even)).toFixed(2)}; in tune ${mean(heard.map((r) => r.tuned)).toFixed(2)}, ${mean(apart.map((r) => r.tuned)).toFixed(2)}; chords ${heard.map((r) => r.chords.length).join(" ")}`);
  assert.ok(mean(heard.map((r) => r.clear)) > 5 * mean(apart.map((r) => r.clear)));
  assert.ok(mean(heard.map((r) => r.even)) > 0.6 && mean(apart.map((r) => r.even)) < 0.3);
});

test("no rest lasts: one chord follows another, and not the same ones each time", () => {
  assert.ok(mean(heard.map((r) => r.chords.length)) >= 2);
  assert.ok(new Set(heard.map((r) => r.chords.join(" | "))).size >= 6);
});

test("pulled out of tune by a hand and let go, they find a chord again", () => {
  const took = seeds.map((seed) => {
    const b = band(seed * 31, true), v = b.voices[seed % 3];
    for (let i = 0; i < 20 / DT; i++) b.step(DT);
    v.held = true; const from = v.x;
    for (let i = 0; i < 2 / DT; i++) { v.x = from + 0.37 * Math.min(1, i * DT); b.step(DT); }
    v.held = false; let t = 0;
    while (b.chord().includes("·") && t < 60) { b.step(DT); t += DT; }
    return t;
  }).sort((a, b) => a - b);
  assert.ok(took[6]! < 12, `took ${took.map((t) => t.toFixed(1)).join(" ")}`);
});
