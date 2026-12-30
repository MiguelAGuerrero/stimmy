// Notes and chords (docs/mockups/notes-and-chords.html): a note is a ratio to home; the score is fed and the hand carries it; two notes make a third; coming home spends what was stored away from it.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/notes-and-chords.html", import.meta.url), "utf8");
const { world, noteAt, rough, between, nearest, spotOn, CHORDS, BAR, TOP } = new Function(`${page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"))}\nreturn { world, noteAt, rough, between, nearest, spotOn, CHORDS, BAR, TOP };`)();
const DT = 1 / 60, PHONE = [1, 2.16], WIDE = [1.78, 1], DUST = 0, SMOKE = 1, CURRENT = 2, D = 0, EM = 1, G = 3, A = 4, BM = 5;
function begun(score = [D, BM, G, A], wide = PHONE) {
  const w = world(score); w.begin(wide); const run = (s: number, each?: () => void) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) { each?.(); w.step(DT); } };
  const round = (i: number, up: number, s: number, speed = 5) => { let a = 0, t = 0; const h = w.down(i, [0.25, 0]); run(s, () => { a += speed * DT; t += DT; w.move(h, [0.25 * Math.cos(a), 0.25 * Math.sin(a) + up * t / s]); }); w.up(h); };
  return { w, run, round };
}
const cycles = (score: number[]) => score.length * 2 * BAR;

test("the simpler a ratio the calmer: home, octave, fifth, third, seventh", () => { const r: number[] = [[1, 1], [3, 2], [5, 4], [15, 8]].map(rough); assert.equal(r[0], 0); assert.equal(rough([2, 1]), 0); for (let i = 1; i < r.length; i++) assert.ok(r[i]! > r[i - 1]!, String(r)); assert.deepEqual(noteAt(11), [3, 1]); });

test("a figure closes after as many turns as its ratio asks, and not before", () => { for (const [p, q] of [[1, 1], [2, 1], [3, 2], [5, 4], [15, 8]] as [number, number][]) { const off = (turns: number) => { let most = 0; for (let k = 0; k < 40; k++) { const u = k * 0.157, a = spotOn(u, 1, p / q, 0.3), b = spotOn(u + turns * 2 * Math.PI, 1, p / q, 0.3); most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1])); } return most; }; assert.ok(off(q) < 1e-6); for (let t = 1; t < q; t++) assert.ok(off(t) > 0.05, `${p}:${q} after ${t}`); } });

test("two notes make their difference, and it may make another", () => { assert.deepEqual(between([3, 2], [5, 4]), [1, 1]); assert.deepEqual(between([15, 8], [9, 8]), [3, 2]); assert.deepEqual(between([5, 3], [9, 8]), [13, 12]); assert.equal(between([1, 1], [1, 1]), null); });

test("every voice is in the chord, whichever is fed, and the chord changing moves them", () => { const { w, run, round } = begun(); for (const i of [DUST, SMOKE, CURRENT]) round(i, 0, 1); const heard = new Set<string>(); for (let b = 0; b < 8; b++) { run(BAR); const chord = CHORDS[w.score[w.S.at]][1]; for (const c of w.S.comps) assert.ok(chord.includes(c.step % 7), `${c.step} in ${chord}`); heard.add(w.S.comps.map((c: any) => c.ratio.join(":")).join(" ")); } assert.ok(heard.size >= 4); });

test("up the hand goes through the notes between, to the top and no further", () => { const { w, round } = begun(); const before = w.S.comps[DUST].step; round(DUST, 0.4, 2); assert.ok(w.S.comps[DUST].step > before); round(DUST, 9, 6); assert.ok(w.S.comps[DUST].step <= TOP); assert.ok(CHORDS.every((c: any) => c[1].includes(nearest(6, c[1]) % 7))); });

test("carried away from home it builds, and home it goes off, on the bar", (t) => { for (const wide of [PHONE, WIDE]) for (const i of [DUST, SMOKE, CURRENT]) { const { w, round } = begun(undefined, wide); round(i, 0, cycles(w.score) * 2 + 1); assert.ok(w.events.length >= 1); for (const e of w.events) { const bars = e.at / BAR; assert.ok(Math.abs(bars - Math.round(bars)) < 0.02 && Math.round(bars) % 8 === 0); } t.diagnostic(`${i} ${wide[0]} ${w.events.map((e: any) => e.at.toFixed(1))}`); } });

test("no hand, no drop; no home, no drop; never away, no drop", () => { const a = begun(); a.run(80); assert.equal(a.w.events.length, 0); assert.equal(a.w.S.phase, "rest"); const b = begun([BM, G, A, EM]); b.round(DUST, 0, 60); assert.equal(b.w.events.length, 0); assert.ok(b.w.S.tension > 0.9); const c = begun([D, D, D, D]); c.round(DUST, 0, 60); assert.equal(c.w.events.length, 0); assert.ok(c.w.S.tension < 0.05); const d = begun(); d.round(DUST, 0, 9); d.run(60); assert.equal(d.w.events.length, 0); });

test("the voices play the chord by themselves, each its own note, and nothing is made or let go of without a hand", () => { const { w, run } = begun(); run(2); const heard = new Set<string>(); for (let k = 0; k < 8; k++) { run(BAR); const chord = CHORDS[w.score[w.S.at]][1]; const own = new Set(w.S.comps.map((c: any) => c.step % 7)); assert.ok([...own].every((n: any) => chord.includes(n)) && own.size >= 2, String([...own])); assert.ok(w.S.comps.every((c: any) => c.sound > 0.2 && c.sound < 0.6), String(w.S.comps.map((c: any) => c.sound))); heard.add(String([...own])); } assert.ok(heard.size >= 4); assert.equal(w.births, 0); assert.equal(w.S.tension, 0); });

test("carried, what they play makes more, what is made makes more again, and let go it all dies away", (t) => { const { w, run } = begun(); let deep = 0, crowd = 0, a = 0; const h = w.down(DUST, [0.25, 0]); run(40, () => { a += 5 * DT; w.move(h, [0.25 * Math.cos(a), 0.25 * Math.sin(a)]); for (const b of w.S.born) deep = Math.max(deep, b.gen); crowd = Math.max(crowd, w.S.born.length); }); w.up(h); t.diagnostic(`${w.births} made, ${deep} deep, ${crowd} at once`); assert.ok(w.births > 4 && deep >= 2 && crowd <= 6); run(40); assert.equal(w.S.born.length, 0); });

test("the view is always composed: what leads on a crossing of the thirds and whole, what answers across from it", (t) => {
  for (const wide of [PHONE, WIDE]) for (const lead of [DUST, SMOKE]) { const { w, run } = begun(undefined, wide); let off = 0, cut = 0, n = 0, across = 0, a = 0, clock = 0; const h = w.down(lead, [0.25, 0]);
    run(45, () => { clock += DT; a += 4.5 * DT; w.move(h, [0.25 * Math.cos(a), 0.25 * Math.sin(a) + 0.25 * Math.sin(clock * 0.4)]); const S = w.S, on = (p: number[]) => p.map((x, j) => (x - S.cam[j]) * S.zoom); if (clock < 3 || S.since < 3.5) return; n++; const c = S.comps[lead], at = on(c.mid), other = on(S.comps[1 - lead].mid); off = Math.max(off, ...at.map((x, j) => Math.abs(Math.abs(x) - wide[j]! / 3) / wide[j]!)); if (lead === DUST) cut += Array.from(c.s.x as number[]).filter((x, i) => { const p = on([x, c.s.y[i]]); return Math.abs(p[0]!) > wide[0]! || Math.abs(p[1]!) > wide[1]!; }).length / c.s.x.length; if (at[1]! * other[1]! < 0) across++; });
    t.diagnostic(`${lead} ${wide[0]}: off by ${(off * 100).toFixed(1)}%, cut ${(cut / n * 100).toFixed(1)}%, across ${(across / n * 100).toFixed(0)}%`); assert.ok(off < 0.12); assert.ok(cut / n < 0.03); assert.ok(across / n > 0.9); }
});

test("a restless hand, and chords changed under it, break nothing", () => { let seed = 5; const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const { w, run } = begun(undefined, WIDE); for (let n = 0; n < 60; n++) { const p = [lot() - 0.5, lot() - 0.5], h = w.down(Math.floor(lot() * 3), p); run(lot(), () => { p[0]! += (lot() - 0.5) * 0.3; p[1]! += (lot() - 0.5) * 0.3; w.move(h, p); }); w.up(h); w.score[Math.floor(lot() * 4)] = Math.floor(lot() * 6); } for (const c of w.S.comps) assert.ok(c.s.x.every((x: number) => Number.isFinite(x) && Math.abs(x) < 20)); });
