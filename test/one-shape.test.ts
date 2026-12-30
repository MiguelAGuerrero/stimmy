import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/one-shape.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, FORMS, MOST, middle } = new Function(`${code}; return { world, FORMS, MOST, middle };`)() as any;
type P = [number, number];
const begin = (rules = {}, form = Math.SQRT2, depth = 6, flat = false) => { const w = world(); Object.assign(w.rules, rules); w.begin(form, flat, depth); return w; };
const run = (w: any, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { w.step(1 / 60); each?.(); } };
const area = ([a, b, c]: P[]) => Math.abs((b![0] - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (b![1] - a![1])) / 2;
const long = ([a, b]: P[]) => Math.hypot(a![0] - b![0], a![1] - b![1]);
const tap = (w: any, x: number, y: number, s = 0.12, each?: () => void) => { const h = w.down([x * w.S.W, y * w.S.H]); run(w, s, each); w.up(h); };
/** Taps all over it, one each `gap` seconds. */
const play = (w: any, s: number, gap = 0.5, each?: () => void) => { for (let k = 0; w.S.now < s; k++) { tap(w, (k * 0.37 + 0.1) % 1, (k * 0.61 + 0.2) % 1, 0.12, each); run(w, gap - 0.12, each); } };
const ALL = Object.values(FORMS) as number[];

test("whatever is played, the pieces fill the sheet, with nothing over and nothing between", () => {
  for (const form of ALL) for (const flat of [false, true]) {
    const w = begin({ cut: 0.8, room: 1, close: 0.7 }, form, 6, flat);
    play(w, 30, 0.4, () => { const all = w.leaves(); assert.ok(all.length >= 2 && all.length <= MOST, `${all.length}`); assert.ok(Math.abs(all.reduce((m: number, l: any) => m + area(l.now), 0) - w.S.W * w.S.H) < 1e-9, 'fills'); assert.ok(all.every((l: any) => area(l.now) > 1e-4)); });
    for (let k = 0; k < 300; k++) { const p = [((k * 0.618) % 1) * w.S.W, ((k * 0.414) % 1) * w.S.H]; assert.ok(w.at(p), "every place is in a piece"); }
  }
});

test("at rest every piece, at every size, is the one shape", () => {
  for (const form of ALL) { const w = begin({ cut: 1 }, form); play(w, 20); for (const l of w.leaves()) { const [a, b, c] = l.rest, legs = [long([a, c]), long([b, c])].sort((p, q) => p - q); assert.ok(Math.abs(legs[1]! / legs[0]! - form) < 1e-6, `${legs}`); assert.ok(Math.abs(Math.hypot(...legs) - long([a, b])) < 1e-9, "a right angle"); }
    run(w, 6); for (const l of w.leaves()) l.now.forEach((p: P, i: number) => assert.ok(Math.hypot(p[0] - l.rest[i][0], p[1] - l.rest[i][1]) < 0.01, "back at rest")); }
});

test("at 1 to the root of 2 the first cut lands where the thirds cross", () => { const w = begin({}, Math.SQRT2, 1), [, , f] = w.S.roots.find((r: any) => r.kids).kids[0].rest; for (const [x, W] of [[f[0], w.S.W], [f[1], w.S.H]]) assert.ok(Math.min(Math.abs(x / W - 1 / 3), Math.abs(x / W - 2 / 3)) < 1e-9); });

test("each rule by its own side: the long side cuts, a short side takes room, the cut closes", () => {
  // Two halves share their long side: one touched, the other is cut, and the one touched is not.
  const w = begin({ cut: 0.7, room: 0, close: 0 }, Math.SQRT2, 0); tap(w, 0.2, 0.2); run(w, 3); assert.equal(w.S.roots[0].kids, null); assert.ok(w.S.roots[1].kids); assert.equal(w.S.cuts, 1);
  const none = begin({ cut: 0, room: 0, close: 0 }, Math.SQRT2, 0); tap(none, 0.2, 0.2); run(none, 3); assert.equal(none.S.cuts, 0);
  const push = begin({ cut: 0, room: 1, close: 0 }); let most = 0; const lean = (l: any): void => { if (l.kids) { most = Math.max(most, Math.abs(l.lean)); l.kids.forEach(lean); } }; tap(push, 0.2, 0.2); run(push, 2, () => push.S.roots.forEach(lean)); assert.ok(most > 0.06, `${most}`); assert.equal(push.S.cuts + push.S.closed, 0);
  const calm = begin({ cut: 0, room: 0, close: 1 }), had = calm.leaves().length; play(calm, 25, 1); assert.ok(calm.leaves().length < had, `${had} to ${calm.leaves().length}`);
});

test("played in one place it has detail there, and rest away from it", () => {
  for (const at of [[0.25, 0.2], [0.8, 0.75]] as P[]) { const w = begin({}, Math.SQRT2, 0); for (let k = 0; k < 40; k++) { tap(w, at[0] + (k % 3) * 0.05, at[1] + (k % 2) * 0.05, k % 4 ? 0.12 : 1.4); run(w, 0.5); } const size = (l: any) => Math.sqrt(area(l.rest)), by = w.leaves().map((l: any) => { const p = middle(l.rest).p; return [Math.hypot(p[0] - at[0] * w.S.W, p[1] - at[1] * w.S.H), size(l)]; }).sort((a: P, b: P) => a[0] - b[0]), half = Math.floor(by.length / 2), mean = (x: P[]) => x.reduce((m, q) => m + q[1], 0) / x.length; console.log("pieces", by.length, "near", mean(by.slice(0, half)).toFixed(2), "far", mean(by.slice(half)).toFixed(2)); assert.ok(by.length > 5); assert.ok(mean(by.slice(0, half)) < mean(by.slice(half))); }
});

test("held, a piece is cut on each beat, finer under the finger", () => { const w = begin({ room: 0, close: 0 }, Math.SQRT2, 0), p = [0.3, 0.3], h = w.down(p), sizes = [long(w.at(p).rest)]; for (let k = 0; k < 4; k++) { run(w, 0.625); sizes.push(long(w.at(p).rest)); } w.up(h); assert.ok(sizes[4]! < sizes[0]! * 0.45, `${sizes}`); assert.ok(sizes.every((s, i) => !i || s <= sizes[i - 1]!)); });

test("left alone it stays as it was left", () => { const w = begin(); play(w, 10); run(w, 5); const was = JSON.stringify(w.leaves().map((l: any) => l.rest)); run(w, 30); assert.equal(JSON.stringify(w.leaves().map((l: any) => l.rest)), was); assert.equal(w.S.due.length, 0); });

test("cuts and closings both go on as it is played, and a hit is now and then", () => {
  for (const form of ALL) for (const gap of [0.3, 0.6, 1.2]) { const w = begin({}, form); let [least, most] = [99, 0]; play(w, 90, gap, () => { const n = w.leaves().length; least = Math.min(least, n); most = Math.max(most, n); }); console.log(form.toFixed(2), "gap", gap, "cuts", w.S.cuts, "closed", w.S.closed, "hits/min", (w.S.hits / 1.5).toFixed(1), "pieces", least, "to", most); assert.ok(w.S.cuts > 5 && w.S.closed > 5); assert.ok(w.S.hits / 1.5 <= 8, `${w.S.hits}`); }
});
