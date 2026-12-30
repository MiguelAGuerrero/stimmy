import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/one-shape-score.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, player, drumsAt, LAYOUTS, PHRASES, SCORE, BEAT, LENGTH, MOST, LARGE } = new Function(`${code}; return { world, player, drumsAt, LAYOUTS, PHRASES, SCORE, BEAT, LENGTH, MOST, LARGE };`)() as any;
type P = [number, number];
const LAYS = Object.keys(LAYOUTS);
const begin = (layout = "Triangles", flat = false) => { const w = world(); w.begin(Math.SQRT2, flat, 6, layout); return { w, s: player(w) }; };
const area = (t: P[]) => Math.abs(t.reduce((m, p, i) => { const q = t[(i + 1) % t.length]!; return m + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const run = ({ w, s }: any, seconds: number, each?: (i: number) => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { s.step(); w.step(1 / 60); each?.(i); } };
const fills = (w: any) => { const all = w.leaves(); assert.ok(all.length >= 2 && all.length <= MOST); assert.ok(Math.abs(all.reduce((m: number, l: any) => m + area(l.now), 0) - w.S.W * w.S.H) < 1e-9); };
/** A hand that taps here and there. */
const hand = (w: any) => { let h: any = null; return (i: number) => { if (i % 97 === 0) h = w.down([(i * 0.0137) % w.S.W, (i * 0.0211) % w.S.H]); if (i % 97 === 8) w.up(h); }; };

test("in either layout, through the score and a hand over it, the slots fill the sheet", () => { for (const lay of LAYS) for (const flat of [false, true]) { const it = begin(lay, flat), tap = hand(it.w); it.s.score(); run(it, LENGTH * BEAT + 1, (i) => { tap(i); fills(it.w); }); } });

test("the same score builds and drops in either layout, on the bar, with a hand over it or not", () => {
  for (const lay of LAYS) for (const flat of [false, true]) for (const with_ of [false, true]) { const it = begin(lay, flat), tap = hand(it.w), hits: number[] = []; let most = 0, after = 0; it.s.score(); const from = it.s.from; it.w.onHit = () => hits.push((it.w.S.now - from) / BEAT); run(it, LENGTH * BEAT, (i) => { if (with_) tap(i); const b = (it.w.S.now - from) / BEAT, n = it.w.leaves().length; if (b > 30 && b < 39) most = Math.max(most, n); if (Math.abs(b - 47) < 0.05) after = n; }); assert.ok(hits.some((b) => Math.abs(b - 40) < 0.2), `${lay} ${flat} ${with_}: ${hits}`); assert.ok(most >= 14, `built ${most}`); assert.ok(after < most * 0.6, `${most} to ${after}`); if (!with_) { assert.equal(hits.length, 1); assert.ok(after <= LARGE); } }
});

test("each element alone is what it is said to be", () => {
  for (const lay of LAYS) {
    const play = (name: string, s: number) => { const it = begin(lay), had = it.w.leaves().length; it.s.start(name); let most = 0; run(it, s, () => { most = Math.max(most, it.w.leaves().length); }); return { ...it, had, most, end: it.w.leaves().length }; };
    const a = play("Attack", 3); if (lay === "Triangles") assert.ok(a.end > a.had, "strong, it cuts"); else assert.equal(a.end, a.had, "no two of these first halves meet by a long side that could be cut");
    for (const soft of ["Pulse", "Riff"]) { const it = play(soft, PHRASES[soft].beats * BEAT); assert.equal(it.most, it.had, `${soft} cuts nothing`); assert.ok(it.w.S.log.length >= 3); }
    const held = begin(lay); held.s.start("Sustain"); run(held, 3 * BEAT); const l = held.w.at(held.w.S.spot); assert.ok(area(l.now) > area(l.rest) * 1.08, "takes room"); assert.ok(l.passes.some((p: any) => p.held), "stays lit");
    const b = play("Build", 14 * BEAT); assert.ok(b.end >= b.had * 1.7, `${b.had} to ${b.end}`); assert.equal(b.w.S.hits, 0, "a build does not drop by itself");
    const d = play("Drop", 24 * BEAT); assert.equal(d.w.S.hits, 1); assert.ok(d.end <= LARGE);
  }
});

test("a score is touches and no more: made by hand, they do the same", () => {
  const one = begin(); one.s.score(); const log: any[] = [], down = one.w.down, up = one.w.up; let i = 0; one.w.down = (p: P, k: number, who: string) => { const h = down(p, k, who); log.push({ i, p: [...p], k, h }); return h; }; one.w.up = (h: any) => { log.push({ i, h, up: true }); up(h); }; for (; i < 60 * 24; i++) { one.s.step(); one.w.step(1 / 60); }
  const two = begin().w, hs = new Map(); for (let j = 0; j < 60 * 24; j++) { for (const e of log.filter((e) => e.i === j)) e.up ? two.up(hs.get(e.h)) : hs.set(e.h, two.down(e.p, e.k, "score")); two.step(1 / 60); }
  assert.deepEqual(two.leaves().map((l: any) => l.rest), one.w.leaves().map((l: any) => l.rest)); assert.equal(two.S.hits, one.w.S.hits);
});

test("a path dragged is the riff", () => { const { w } = begin(), h = w.down([0.2, 0.3]); for (const p of [[0.5, 0.1], [0.8, 0.5], [0.3, 1.2]]) { for (let i = 0; i < 15; i++) w.step(1 / 60); w.move(h, p); } w.up(h); const at = w.riff(); assert.ok(at.length >= 3); assert.deepEqual(at[0][1], [0.2, 0.3]); assert.ok(at.every(([b]: [number]) => b >= 0 && b < 4 && b * 2 % 1 === 0)); });

test("the drum line is quiet before the drop and closes up through the build", () => { const { s } = begin(); s.score(); const heard: number[] = []; const it = { w: null }; void it; const w2 = begin(); w2.s.score(); const from = w2.s.from; run(w2, LENGTH * BEAT, () => { const b = Math.floor((w2.w.S.now - from) / BEAT * 4) / 4; if (b >= 0 && !(heard[b * 4]! >= 0)) heard[b * 4] = drumsAt(w2.s, from + b * BEAT).length; }); const sum = (a: number, b: number) => heard.slice(a * 4, b * 4).reduce((m, n) => m + n, 0); assert.equal(sum(38, 40), 0); assert.ok(sum(35, 38) / 3 > sum(28, 32) / 4); assert.ok(sum(40, 44) > sum(0, 4)); });

test("the rules never ask what shape is in a slot", () => { assert.ok(!/SHAPES|shape\b/.test(code.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""))); assert.ok(SCORE.every(([name]: [string]) => name in PHRASES)); });
