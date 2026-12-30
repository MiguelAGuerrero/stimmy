import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/rules-that-produce.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, into, MATERIALS, ALL } = new Function(`${code}; return { world, into, MATERIALS, ALL };`)() as any;
MATERIALS.push({ name: "A cross the rules never saw", body: () => [[0, 0, 0.3], [0.7, 0, 0.3], [-0.7, 0, 0.3], [0, 0.7, 0.3], [0, -0.7, 0.3]] });
const SETS = [[0, 0, 0], [1, 1, 1], [2, 2, 2], [0, 1, 2], [3, 3, 3]];

const run = (w: any, s: number) => { for (let i = 0; i < s * 60; i++) w.step(1 / 60); };
/** Press the thing nearest a place for a while, drawn aside by `turn`. */
const press = (w: any, x: number, y: number, long: number, turn?: number, far = 0.3) => {
  const t = w.near([x, y]), h = w.down([t.x, t.y]);
  if (turn !== undefined) w.move(h, [t.x + Math.cos(t.a + turn) * far, t.y + Math.sin(t.a + turn) * far]);
  run(w, long); w.up(h);
};
const play = (set: number[], turn = 0.4) => { const w = world(); w.begin(set); press(w, -0.1, 0.1, 2, turn); run(w, 3); press(w, 0.5, -0.2, 2, -0.9); run(w, 3); press(w, -0.3, -0.4, 2); run(w, 12); return w; };
const cells = (w: any) => new Set<string>(w.S.all.map((t: any) => `${Math.round(t.x / 0.08)},${Math.round(t.y / 0.08)},${Math.round(Math.log2(t.r) * 2)}`));
const alike = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };

test("nothing is made without a hand", () => { for (const set of SETS) { const w = world(); w.begin(set); run(w, 30); assert.equal(w.S.all.length, 3); } });

test("the same rules make more of every material, one they never saw included", () => {
  for (const set of SETS) { const w = play(set); assert.ok(w.S.all.length > 25, `${set}: ${w.S.all.length}`); assert.ok(w.S.by[1] > w.S.by[0], `${set}: most comes of meeting, ${w.S.by}`); assert.ok(Math.max(...w.S.all.map((t: any) => t.gen)) > 3, `${set}: what is made makes more`); }
});

test("it is paid for: left alone, it ends", () => {
  for (const set of SETS) { const w = play(set); run(w, 30); const n = w.S.ids; run(w, 30); const more = w.S.ids; assert.ok(w.S.all.every((t: any) => t.e < 0.1), `${set}`); const by = [...w.S.by]; run(w, 20); assert.deepEqual(w.S.by, by); assert.ok(more >= n); }
});

test("played the same it is the same; one drag changed, it goes elsewhere", () => {
  for (const set of SETS) { assert.equal(alike(cells(play(set)), cells(play(set))), 1); const a = alike(cells(play(set, 0.4)), cells(play(set, -0.8))); assert.ok(a < 0.75, `${set}: ${a}`); }
});

test("it does not come round again, and it stays within what can be drawn", () => {
  const w = world(); w.begin(SETS[3]!); const seen: Set<string>[] = [];
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 4; i++) { const t = w.S.all[(k * 7 + i * 13) % w.S.all.length]; press(w, t.x, t.y, 2, (i - 1.5) * 0.6); run(w, 2); } seen.push(cells(w)); assert.ok(w.S.all.length <= ALL + 12); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(alike(seen[i]!, seen[j]!) < 0.95, `${i} ${j}`);
});

test("what is made has room: it stands on nothing but what holds it", () => {
  for (const set of SETS) { const all = play(set).S.all.filter((t: any) => !t.within); let on = 0; for (const [i, t] of all.entries()) if (all.some((u: any, j: number) => j < i && into(t, u) > 0.2)) on++; assert.ok(on / all.length < 0.12, `${set}: ${on} of ${all.length}`); }
});

test("each rule can be taken away, and what is left still works", () => {
  for (let k = 0; k < 4; k++) { const w = play(SETS[0]!), had = [...w.S.by], n = w.S.ids; w.on[k] = false; for (let i = 0; i < 4; i++) { const t = w.S.all[(i * 5) % w.S.all.length]; press(w, t.x, t.y, 2.5, 0.5); run(w, 3); } assert.equal(w.S.by[k], had[k]); assert.ok(w.S.ids > n + 5, `${k}`); }
});

test("the view keeps all of it in the frame", () => {
  for (const wide of [[1, 2.16], [1.78, 1]] as [number, number][]) { const w = play(SETS[0]!); w.S.wide = wide; run(w, 14); const { low, high } = w.middle(); for (const j of [0, 1] as const) { assert.ok((high[j] - w.S.cam[j]) * w.S.zoom < wide[j]); assert.ok((low[j] - w.S.cam[j]) * w.S.zoom > -wide[j]); } }
});
