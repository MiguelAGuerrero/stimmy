import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/contours.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, level, off, BEAT, SPEED, THINGS, LIVES } = new Function(`${code}; return { world, level, off, BEAT, SPEED, THINGS, LIVES };`)() as any;
const begin = (rules = {}) => { const w = world(); Object.assign(w.rules, rules); w.begin([1, 2.16]); w.heard = []; w.onNote = (i: number, n: any) => w.heard.push({ i, t: w.S.now, k: n.k, how: n.how }); return w; };
const run = (w: any, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) w.step(1 / 60); };
const away = (w: any, but: number[]) => w.S.all.forEach((b: any, i: number) => { if (i < THINGS && !but.includes(i)) b.away = true; });

test("a note is seen further off as it was: its attack, hold and release", () => {
  const w = begin(); away(w, [0]); const h = w.down([w.S.all[1].x, w.S.all[1].y]); assert.ok(w.S.all[h.i].hand, "an empty place sounds too"); run(w, 1); assert.ok(level(h.n, h.n.t + 0.9) > 0.6 * h.n.k); w.up(h); run(w, 0.6); const b = w.S.all[h.i], at = (ago: number) => b.hist[(w.S.i - Math.round(ago * 60) + 2800) % 280]; assert.ok(at(0.02) < 0.05 && at(0.9) > 0.5 && at(1.62) < 0.1, `${[at(0.02), at(0.9), at(1.62)]}`);
});

test("what stands further off is reached later, by its distance and nothing else, and answers weaker", () => {
  for (const beats of [1, 1.5, 2]) { const w = begin({ copy: 0 }); away(w, [0, 4]); const [a, , , , b] = w.S.all; a.x = 0; a.y = -1; b.x = 0; b.y = a.y + a.r + b.r + SPEED * BEAT * beats; run(w, 3 * BEAT); const own = w.heard.find((e: any) => e.i === 0), its = w.heard.find((e: any) => e.i === 4); assert.ok(its, `${beats}`); const late = (its.t - own.t) / BEAT - beats; assert.ok(late > 0 && late < 0.55, `${beats}: ${late}`); assert.ok(its.k < own.k); }
});

test("a chain ends: struck once with no beat to feed it, it is quiet within four bars", () => { const w = begin({ answer: 1, copy: 1, turn: 1 }); w.S.tick = 1e9; w.S.lead = 0; const h = w.down([0, 0]); run(w, 0.1); w.up(h); for (let i = 0; i < 60 * 10; i++) { w.S.tick = Math.floor((w.S.now + 1 / 60) / BEAT + 1e-6); w.step(1 / 60); } const n = w.heard.length; assert.ok(n > 3); for (let i = 0; i < 60 * 5; i++) { w.S.tick = Math.floor((w.S.now + 1 / 60) / BEAT + 1e-6); w.step(1 / 60); } assert.equal(w.heard.length, n); });

test("left alone it keeps time, and nothing is copied and nothing goes off", () => { const w = begin(); run(w, 40); assert.equal(w.S.hits, 0); assert.equal(w.S.copied ?? 0, 0); });

test("three arriving together is a hit, set up on purpose; two is not", () => {
  const go = (third: boolean) => { const w = begin({ answer: 0, copy: 0, turn: 0 }); away(w, [0]); w.S.lead = 0; const a = w.S.all[0]; a.x = 0; a.y = 0; w.S.tick = 0; const d = 0.75, p = [w.down([d, 0]), w.down([-d, 0])]; const c = w.S.all[1]; if (third) { c.away = false; c.kind = 0; c.r = 0.05; c.x = 0; c.y = d + 0.03; w.S.lead = 1; w.S.tick = -1; } run(w, 0.08); p.forEach((h: any) => w.up(h)); run(w, 1.5); return w.S; };
  const two = go(false), three = go(true); assert.equal(two.hits, 0); assert.equal(three.hits, 1); assert.equal(three.lead, 0, "what was hit has the beat"); assert.equal(three.hit.by.length, 3);
});

test("each rule does its own thing, and nothing when it is set to none", () => {
  const play = (rules: any) => { const w = begin(rules); const was = w.S.all.map((b: any) => b.a); for (let k = 0; k < 24; k++) { const h = w.down([Math.sin(k) * 0.6, Math.cos(k * 2)]); run(w, 0.12); w.up(h); run(w, 0.5); } return { w, turned: w.S.all.slice(0, THINGS).reduce((m: number, b: any, i: number) => m + Math.abs(b.a - was[i]), 0) }; };
  assert.ok(!play({ answer: 0 }).w.heard.some((e: any) => e.how === "answer" || e.how === "ring")); assert.equal(play({ turn: 0 }).turned, 0); assert.ok(play({ turn: 0.5 }).turned > 0.5); assert.equal(play({ copy: 0 }).w.S.copied ?? 0, 0); const c = play({ copy: 1 }); assert.ok(c.w.S.copied > 0, "copied"); assert.ok(c.w.heard.some((e: any) => e.i >= THINGS), "a copy is struck and answers as the rest do"); run(c.w, LIVES + 2); assert.ok(c.w.S.all.slice(THINGS).every((b: any) => b.away), "and is gone after four bars");
});

test("the same setting up gives the same, and hits are neither constant nor never", () => {
  const go = (gap: number) => { const w = begin(); for (let k = 0; w.S.now < 60; k++) { const h = w.down([Math.sin(k * 1.7) * 0.6, Math.cos(k * 2.3)]); run(w, 0.12); w.up(h); run(w, gap); } return w; };
  const a = go(0.9), b = go(0.9); assert.deepEqual(a.heard, b.heard); assert.notDeepEqual(a.heard, go(0.7).heard); console.log("hits in a minute", [0.4, 0.7, 0.9, 1.4].map((g) => go(g).S.hits).join()); const many = [0.4, 0.7, 0.9, 1.4].map((g) => go(g).S.hits); assert.ok(Math.max(...many) <= 9 && many.some((n) => n > 0), `${many}`);
});

test("every outline can be stood outside of and in", () => { for (const kind of [0, 2, 3]) { const b = { x: 0.2, y: -0.1, a: 0.4, r: 0.2, kind }; assert.ok(off(b, 0.2, -0.1) < 0); assert.ok(off(b, 1.2, -0.1) > 0.7); } });
