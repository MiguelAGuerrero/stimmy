// Ways through (docs/mockups/ways-through.html): what shape leads where, and that nothing crosses by accident.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/ways-through.html", import.meta.url), "utf8");
const { line, BAR } = new Function(`${page.slice(page.indexOf("// ---- the model"), page.indexOf("// ---- the picture"))}\nreturn { line, BAR };`)();
const DT = 1 / 120, SHAPES = [[1, 0], [0, 0], [0, 1]] as const;

/** A line, and a clock that steps it. */
function played(options = {}) {
  const m = line(options); let clock = 0;
  const go = (seconds: number, each?: () => void) => { for (let i = 0; i < seconds / DT; i++) { clock += DT; m.step(DT, Math.floor(clock / BAR)); each?.(); assert.ok(m.v.every(Number.isFinite) && Math.hypot(...m.v) < 1.35 && Number.isFinite(m.angle)); } };
  return { m, go, clock: () => clock };
}
/** Pull the line to a shape over a second and keep it there. */
function pull(p: ReturnType<typeof played>, to: readonly [number, number] | readonly number[], keep: number) {
  p.m.take(); const from = [...p.m.pull];
  for (let i = 1; i <= 30; i++) { p.m.move(from[0] + (to[0]! - from[0]) * i / 30, from[1] + (to[1]! - from[1]) * i / 30); p.go(1 / 30); }
  p.go(keep);
}

test("from every scene, each of the other two shapes leads to its own scene, on a bar", () => {
  for (const start of [0, 1, 2]) for (const end of [0, 1, 2]) {
    if (start === end) continue;
    const p = played();
    if (start !== 0) { pull(p, SHAPES[start]!, BAR * 1.2); p.m.drop(); p.go(BAR * 1.5); assert.equal(p.m.scene, start); }
    pull(p, SHAPES[end]!, BAR * 1.2); p.m.drop();
    const last = p.m.crossed.at(-1); assert.deepEqual([last.from, last.to], [start, end]);
    const off = last.at % BAR; assert.ok(Math.min(off, BAR - off) < 0.02, `on the bar, off by ${off}`);
    p.go(BAR * 1.5); assert.equal(p.m.to, null); assert.ok(p.m.degree < 0.05);
  }
});

test("a shape passed through, or not quite reached, goes nowhere, and lets go by as much as it was pulled", () => {
  const p = played(); p.m.take(); for (let i = 0; i <= 40; i++) { p.m.move(1 - i / 20, 0); p.go(0.01); } p.m.drop(); p.go(BAR * 2); assert.equal(p.m.crossed.length, 0); // Straight through the ring, end for end.
  const sizes = [0.8, 0.6, 0.4].map((x) => { const q = played(); pull(q, [x, 0], 1); q.m.drop(); const size = q.m.let.size; q.go(BAR * 2); assert.equal(q.m.crossed.length, 0); assert.ok(q.m.degree < 0.05); return size; });
  assert.ok(sizes[0]! < sizes[1]! && sizes[1]! < sizes[2]!);
});

test("the scene ahead shows more the nearer the line is to its shape, and the line never jumps as it crosses", () => {
  const p = played(), fronts: number[] = []; p.m.take(); for (const x of [0.9, 0.7, 0.5, 0.3]) { p.m.move(x, 0); p.go(0.8); fronts.push(p.m.front); }
  assert.ok(fronts.every((f, i) => !i || f > fronts[i - 1]!), fronts.join(" "));
  p.m.move(0, 0); let was = [...p.m.v]; p.go(BAR * 2.5, () => { assert.ok(Math.hypot(p.m.v[0] - was[0]!, p.m.v[1] - was[1]!) < 0.06); was = [...p.m.v]; }); assert.equal(p.m.crossed.length, 1);
});

test("held on after it has crossed, it stays", () => { const p = played(); pull(p, [0, 0], BAR * 6); assert.equal(p.m.crossed.length, 1); });

test("left alone it finds its own way, to each scene in turn", () => { const p = played(); p.go(240); assert.ok(p.m.crossed.length >= 5 && new Set(p.m.crossed.map((c: { to: number }) => c.to)).size === 3, JSON.stringify(p.m.crossed)); });

test("a restless hand breaks nothing", () => {
  let seed = 7; const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647, p = played();
  for (let i = 0; i < 400; i++) { if (lot() < 0.3) p.m.take(); if (lot() < 0.2) p.m.drop(); p.m.move(lot() * 4 - 2, lot() * 4 - 2); p.go(lot() * 0.5); }
  p.m.drop(); p.go(BAR * 3); assert.ok(p.m.degree < 0.06 && p.m.to === null);
});
