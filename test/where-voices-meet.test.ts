// Where voices meet (docs/mockups/where-voices-meet.html): meetings are prepared, moving a seat moves them, and all three at a point that leads on open the next scene.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/where-voices-meet.html", import.meta.url), "utf8");
const { band, phrase, BEAT, POINTS, LEADS, alongOf } = new Function(`${page.slice(page.indexOf("// ---- the model"), page.indexOf("// ---- the picture"))}\nreturn { band, phrase, BEAT, POINTS, LEADS, alongOf };`)();
const DT = 1 / 120, CLOTH = 0, LIGHT = 1, LIQUID = 2, ALL = 3;
type Meet = { n: number; kind: number; beat: number; size: number };
function played() { const b = band(), until = (beat: number, each?: () => void) => { while (b.beat < beat) { b.step(DT); each?.(); assert.ok(b.marks.length <= 12 && b.drops.length <= 10 && b.meets.length <= 6 && b.marks.every((x: { h: number }) => Number.isFinite(x.h) && Math.abs(x.h) < 1.2)); } }; return { b, until }; }
/** One voice held somewhere for a beat and a half, then left there. */
function sat(p: ReturnType<typeof played>, voice: number, n: number) { const t = p.b.down(voice, alongOf(n), 0.6, "hand"); p.until(p.b.beat + 1.5); p.b.up(t); }

test("wherever the three sit, the light lands with each of the others at its seat, at the beat it is there", () => {
  for (const scene of [0, 1, 2]) for (const seats of [[1, 5, 8], [3, 3, 7], [9, 0, 4]]) { const on = phrase(scene, seats), lands = (v: number) => on[v].filter((x: unknown[]) => x[4]); assert.deepEqual(lands(LIGHT).map((x: number[]) => x.slice(0, 2)), [[4, seats[0]], [8, seats[2]], [12, seats[1]]]); assert.ok(lands(CLOTH).some((x: number[]) => x[0] === 3.75 && x[1] === seats[0])); assert.ok(lands(LIQUID).some((x: number[]) => x[0] === 8 && x[1] === seats[2])); assert.ok(on.flat().every((x: number[]) => x[0]! >= 0 && x[0]! < 16 && x[1]! >= 0 && x[1]! < 10)); }
});

test("each at its own point, the light meets the cloth and then the liquid, on the beat, and nothing opens", (t) => {
  const p = played(); p.until(16); const said = p.b.all.map((x: Meet) => [x.kind, Math.round(x.n), +x.beat.toFixed(1)]); t.diagnostic(JSON.stringify(said));
  assert.ok(said.some(([k, n, at]: number[]) => k === 0 && n === 1 && Math.abs(at! - 4) < 0.1)); assert.ok(said.some(([k, n, at]: number[]) => k === 1 && n === 8 && Math.abs(at! - 8) < 0.1)); assert.ok(!said.some(([k]: number[]) => k === ALL)); assert.ok(Math.max(...p.b.full) < 0.6);
});

test("moving a seat moves the meeting", () => { const p = played(); sat(p, LIQUID, 6); p.until(34); const late = p.b.all.filter((x: Meet) => x.beat > 16 && x.kind === 1); assert.ok(late.some((x: Meet) => Math.abs(x.n - 6) < 0.1 && Math.abs(x.beat - 24) < 0.1) && late.every((x: Meet) => Math.abs(x.n - 6) < 1.1), JSON.stringify(late)); });

test("all three brought to a point that leads on: they meet, it fills, and that scene opens on a bar", (t) => {
  for (const [i, to] of LEADS[0].entries()) { if (to === null) continue; const p = played(), n = POINTS[0][i]; for (const v of [0, 1, 2]) sat(p, v, n); p.until(60, () => {}); const first = p.b.m.crossed[0]; assert.equal(first?.to, to); const beat = first.at / BEAT; t.diagnostic(`point ${n} opens ${to} at beat ${beat.toFixed(1)}`); assert.ok(Math.abs(beat / 4 - Math.round(beat / 4)) < 0.02 && beat < 40); assert.ok(p.b.all.some((x: Meet) => x.kind === ALL)); }
});

test("all three at home meet as fully, and it stays", () => { const p = played(); for (const v of [0, 1, 2]) sat(p, v, 5); p.until(29); assert.ok(p.b.all.some((x: Meet) => x.kind === ALL && x.size > 0.6)); assert.equal(p.b.m.crossed.length, 0); });

test("reach and tail are what a meeting is made of: near misses are met with more, missed with less", () => {
  const count = (k: number) => { const p = played(); p.b.knobs = [[0.5, k, k], [0.5, k, k], [0.5, k, k]]; p.b.sit(CLOTH, 4); p.b.sit(LIGHT, 5); p.b.sit(LIQUID, 6); p.until(28); return p.b.all.filter((x: Meet) => x.kind === ALL).length; }; assert.ok(count(1) > count(0), `${count(1)} ${count(0)}`);
});

test("left alone it brings them together, crosses, and goes through every scene", (t) => { const p = played(); p.until(400); t.diagnostic(JSON.stringify(p.b.m.crossed.map((c: { to: number; at: number }) => [c.to, Math.round(c.at / BEAT)]))); assert.ok(p.b.m.crossed.length >= 5); assert.equal(new Set(p.b.m.crossed.map((c: { to: number }) => c.to)).size, 3); });

test("a restless hand breaks nothing", () => { let seed = 5; const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647, p = played(); for (let i = 0; i < 300; i++) { const t = p.b.down(Math.floor(lot() * 3), lot() * 2 - 1, lot() * 2 - 1, "hand"); p.until(p.b.beat + lot() * 0.8, () => p.b.shift(t, t.u + (lot() - 0.5) * 0.1, t.far)); p.b.up(t); } p.until(p.b.beat + 20); });

test("the camera has each meeting on a crossing of the thirds as it lands, the layers lined up, in every scene and size", () => {
  for (const wide of [[1, 2.16], [1.78, 1], [2.17, 1]]) { const b = band(); let seen = 0; while (b.beat < 130) { b.step(DT, wide); assert.ok(Object.values(b.cam).every(Number.isFinite)); const at = b.aim && b.beat - b.aim.due; if (b.m.to === null && b.turn === b.m.crossed.length && at !== null && at >= 0 && at < DT / BEAT && !b.ahead) { const on = b.focus.map((x: number, i: number) => (x - (i ? b.cam.y : b.cam.x)) * b.cam.z / wide[i]!); assert.ok(on.every((x: number) => Math.abs(Math.abs(x) - 1 / 3) < 0.05), `${b.beat} ${on}`); assert.ok(Math.hypot(...b.gap) < 0.06, `${b.gap}`); seen++; } } assert.ok(seen > 12, `${seen}`); }
});

test("a hand on the picture holds the camera still", () => { const p = played(); p.until(6); const t = p.b.down(LIGHT, 0, 0.5, "hand"), cam = { ...p.b.cam }; p.until(9); assert.deepEqual(p.b.cam, cam); p.b.up(t); p.until(14); assert.notDeepEqual(p.b.cam, cam); });
