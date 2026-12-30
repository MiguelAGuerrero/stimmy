// Voices on one line (docs/mockups/voices-on-one-line.html): the score plays through by a hand's own moves, and a hand takes one voice and no other.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/voices-on-one-line.html", import.meta.url), "utf8");
const { band, place, read, line, BEAT, SCORE, NOTES, alongOf, noteOf } = new Function(`${page.slice(page.indexOf("// ---- the model"), page.indexOf("// ---- the picture"))}\nreturn { band, place, read, line, BEAT, SCORE, NOTES, alongOf, noteOf };`)();
const DT = 1 / 120, CLOTH = 0, LIGHT = 1, LIQUID = 2;
type Touch = { voice: number; by: string; at: number; u: number; far: number };
/** A band played until a beat, with every touch there was. */
function played() {
  const b = band(), all: Touch[] = [], down = b.down; b.down = (...a: unknown[]) => { const t = down(...a); all.push(t); return t; };
  const until = (beat: number, each?: () => void) => { while (b.beat < beat) { b.step(DT); each?.(); for (const x of b.marks) assert.ok(Number.isFinite(x.h) && Math.abs(x.h) < 1.2 && Math.abs(x.u) <= 1); assert.ok(b.marks.length <= 12 && b.drops.length <= 10); } };
  return { b, all, until };
}

test("a place read back from the sheet is the place it was, whatever the line's shape", () => {
  for (const v of [[1, 0], [0.6, 0.2], [0.2, -0.1], [0, 0], [0, 1], [-0.5, 0.6]]) { const m = line(); m.v = v; m.angle = Math.atan2(v[1]!, v[0]!); const a = m.arc(); for (const s of [-1, -0.3, 0, 0.8]) for (const h of [-0.2, 0, 0.5]) { const [s2, h2] = read(a, place(a, s, h)); assert.ok(Math.abs(s2 - s) < 1e-3 && Math.abs(h2 - h) < 1e-3, `${v} ${s} ${h} read as ${s2} ${h2}`); } }
});

test("every note in the score is one a hand can play", () => { for (const part of SCORE) for (const v of [0, 1, 2]) for (const [at, n, long, far] of part[v]) { assert.ok(at >= 0 && at < 32 && long > 0 && Math.abs(far) <= 1 && Math.abs(far) > 0.1 && n >= 0 && n < NOTES[v].length, `${part.name} ${v} ${at} ${n} ${far}`); assert.equal(noteOf(v, alongOf(v, n)), n); } });

test("left alone it plays the whole score, each part once, changing context on its bar", (t) => {
  const p = played(); p.until(97); assert.deepEqual(p.b.m.crossed.map((c: { to: number; at: number }) => [c.to, Math.round(c.at / BEAT)]), [[1, 32], [2, 64], [0, 96]]);
  for (const v of [CLOTH, LIGHT, LIQUID]) { const want = SCORE.reduce((n: number, s: Record<number, unknown[]>) => n + s[v]!.length, 0), got = p.all.filter((x) => x.voice === v && x.by === "score" && x.at < 95.9).length; assert.equal(got, want, `voice ${v}`); }
  t.diagnostic(`${p.b.bursts.length} leaps of the light in the score`);
});

test("a hand takes its own voice, and the score's others go on", () => {
  const p = played(); p.until(3.5); const t = p.b.down(LIGHT, 0.2, 0.7, "hand"); p.until(12, () => p.b.shift(t, 0.2 + 0.3 * Math.sin(p.b.beat), 0.7)); p.b.up(t);
  const during = p.all.filter((x) => x.by === "score" && x.at > 3.5 && x.at < 13.9); assert.ok(!during.some((x) => x.voice === LIGHT)); assert.ok(during.some((x) => x.voice === CLOTH) && during.some((x) => x.voice === LIQUID));
  p.until(28); assert.ok(p.all.some((x) => x.by === "score" && x.voice === LIGHT && x.at > 14));
});

test("what is kept comes round every four bars, and goes on through a change of context", () => {
  const p = played(); p.b.keep = true; p.until(4); const t = p.b.down(LIGHT, -0.4, 0.8, "hand"); p.until(6, () => p.b.shift(t, -0.4 + (p.b.beat - 4) * 0.2, 0.8)); p.b.up(t); p.until(70);
  assert.deepEqual(p.all.filter((x) => x.by === "kept").map((x) => Math.round(x.at)), [20, 36, 52, 68]); assert.ok(p.b.m.crossed.length >= 2); assert.ok(!p.all.some((x) => x.by === "score" && x.voice === LIGHT && x.at > 6));
});

test("drops gathered in one place make the light leap on the next beat; spread out, they do not", () => {
  const tapped = (where: (i: number) => number) => { const p = played(); for (let i = 0; i < 14; i++) { p.b.up(p.b.down(LIQUID, where(i), 0.5, "hand")); p.until(p.b.beat + 0.3); } p.until(p.b.beat + 1); return p; };
  const near = tapped(() => 0.3); assert.equal(near.b.bursts.length, 1); assert.ok(near.b.bursts[0].at % 1 < 0.05); assert.equal(near.all.filter((x) => x.by === "rule").length, 3);
  assert.equal(tapped((i) => ((i * 5) % 14) / 7 - 0.93).b.bursts.length, 0);
});

test("harder is higher: how far a hand goes is how far each voice goes", () => { for (const v of [CLOTH, LIGHT]) { const tops = [0.3, 0.6, 1].map((far) => { const p = played(); const t = p.b.down(v, 0, far, "hand"); p.until(2); const h = p.b.marks.find((x: { t: unknown }) => x.t === t).h; p.b.up(t); return h; }); assert.ok(tops[0]! < tops[1]! && tops[1]! < tops[2]! && Math.abs(tops[2]! - 1) < 0.1); } });
