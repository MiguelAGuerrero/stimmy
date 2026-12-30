import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/one-grain.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, K } = new Function(`${code}; return { world, K };`)() as any;
const SETS = [[0, 0, 0, 0], [3, 3, 3, 3], [4, 4, 4, 4], [0, 3, 0, 4], [5, 5, 5, 5]];
const run = (w: any, s: number, each?: () => void) => { for (let i = 0; i < s * 60; i++) { w.step(1 / 60); each?.(); } };
const begin = (set: number[]) => { const w = world(); w.begin(set, [1, 2.16]); return w; };
/** Carry the second shape onto the fourth, by a hand. */
const cross = (w: any, dx = -0.12, dy = -0.22, each?: () => void) => { const [, a, , b] = w.S.chains, h = w.down([a.x, a.y]), [x, y] = [a.x, a.y]; assert.ok(h.c, "a hand on a shape has hold of it"); for (let k = 1; k <= 60; k++) { w.move(h, [x + (b.x + dx - x) * k / 60, y + (b.y + dy - y) * k / 60]); w.step(1 / 60); each?.(); } run(w, 0.5, each); w.up(h); };
const fast = (w: any) => { let n = 0; for (let i = 0; i < w.S.n; i++) if (w.S.next[i] < 0 && w.S.prev[i] < 0 && Math.hypot(w.S.vx[i], w.S.vy[i]) > 0.9) n++; return n; };
const heat = (w: any) => { let e = 0; for (let i = 0; i < w.S.n; i++) e += w.S.h[i] + K * (w.S.vx[i] ** 2 + w.S.vy[i] ** 2); return e; };
const sizes = (w: any) => { w.chains(); return w.S.chains.map((c: any) => c.all.length).sort((a: number, b: number) => b - a); };

test("left alone, nothing happens", () => { for (const set of SETS) { const w = begin(set), was = sizes(w).join(); run(w, 8); assert.equal(sizes(w).join(), was); assert.equal(w.S.broke + w.S.joined, 0); } });

test("shapes made to cross give light, and light gives new things held together, whatever the shapes", () => {
  for (const set of SETS) { const w = begin(set); let most = 0; const n = w.S.n, had = sizes(w).length; cross(w, undefined, undefined, () => { most = Math.max(most, fast(w)); }); assert.ok(most > 2, `${set}: light, ${most}`); run(w, 6); assert.ok(sizes(w).filter((k: number) => k > 3).length > had, `${set}: ${sizes(w)}`); assert.equal(w.S.n, n, "no grain is made or lost"); }
});

test("shapes apart give no light", () => { const w = begin(SETS[0]!), [, a] = w.S.chains, h = w.down([a.x, a.y]); let most = 0; for (let k = 1; k <= 60; k++) { w.move(h, [a.x + 0.0004 * k, a.y]); w.step(1 / 60); most = Math.max(most, fast(w)); } assert.equal(most, 0); });

test("light is paid for: with no hand on it, what there is of heat and speed goes down, and it ends", () => {
  for (const set of SETS) { const w = begin(set); cross(w); run(w, 1); const was = heat(w); run(w, 5); const then = heat(w); assert.ok(then < was, `${set}: ${was} ${then}`); run(w, 20); assert.ok(heat(w) < was * 0.12, `${set}: ${heat(w)} of ${was}`); const n = w.S.broke; run(w, 5); assert.equal(w.S.broke, n); }
});

test("a hand on nothing draws what is loose together, and it takes hold", () => { const w = begin(SETS[0]!), at = [0.3, 0.1], h = w.down(at); assert.equal(h.c, null); run(w, 4); w.up(h); w.chains(); const near = w.S.chains.filter((c: any) => Math.hypot(c.x - at[0]!, c.y - at[1]!) < 0.25 && c.all.length > 8); assert.ok(near.length > 0); });

test("the same touch does the same; another place, another thing", () => { const go = (dx: number) => { const w = begin(SETS[3]!); cross(w, dx); run(w, 5); return sizes(w).join(); }; assert.equal(go(-0.12), go(-0.12)); assert.notEqual(go(-0.12), go(0.1)); });

test("it holds for minutes of play, with everything on the scene", () => { const w = begin(SETS[3]!), t = Date.now(); for (let k = 0; k < 8; k++) { w.chains(); const c = w.S.chains.reduce((a: any, b: any) => (b.all.length > a.all.length ? b : a)), h = w.down([c.x, c.y]); for (let i = 1; i <= 40; i++) { w.move(h, [c.x + Math.sin(k * 2) * i * 0.012, c.y + Math.cos(k * 2) * i * 0.02]); w.step(1 / 60); } w.up(h); run(w, 3); } for (let i = 0; i < w.S.n; i++) { assert.ok(Math.abs(w.S.x[i]) <= 1.3 && Math.abs(w.S.y[i]) <= 2.5 && Number.isFinite(w.S.h[i])); const b = w.S.next[i]; if (b >= 0) assert.equal(w.S.prev[b], i); } console.log("ms a frame", (Date.now() - t) / (8 * 220)); });
