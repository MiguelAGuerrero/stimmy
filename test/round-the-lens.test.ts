// Round the lens (docs/mockups/round-the-lens.html): the scene answers a circle round the lens whatever made it, on the bar, and never before there is one.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/round-the-lens.html", import.meta.url), "utf8");
const { world, borders, BAR, BEAT, MANY } = new Function(`${page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"))}\nreturn { world, borders, BAR, BEAT, MANY };`)();
const DT = 1 / 90, DUST = 0, GROUND = 1, LENS = 2, PHONE = [1, 2.16], WIDE = [1.78, 1];
function begun(wide = PHONE) { const w = world(); w.begin(wide); const run = (s: number, each?: (t: number) => void) => { const n = Math.round(s / DT); for (let i = 0; i < n; i++) { each?.(i * DT); w.step(DT); } }; let a = -2;
  /** A finger going round the focal point, drawing in or out as it goes. */
  const circle = (voice: number, from: number, to: number, speed: number, s: number) => { const at = (t: number) => { const r = from + (to - from) * Math.min(1, t / s * 1.3); return [w.focus[0] + r * Math.cos(a), w.focus[1] + r * Math.sin(a)]; }; const h = w.down(voice, at(0)); run(s, (t) => { a += speed * DT; w.move(h, at(t)); }); w.up(h); };
  const until = (what: () => boolean, most: number) => { const end = w.now + most; while (!what() && w.now < end) w.step(DT); return what(); }; return { w, run, circle, until }; }
const onBar = (at: number) => Math.abs(at / BAR - Math.round(at / BAR)) < 0.02;

test("a circle is a circle, whatever it is made of and however much", () => { const ring = (n: number, r: number, part = 1) => Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI * part), r * Math.sin(i / n * 2 * Math.PI * part), 1]); assert.ok(borders(ring(48, 0.3), [0, 0], 0.3, 0.1, 1) > 0.95); assert.ok(borders(ring(48, 0.3, 0.5), [0, 0], 0.3, 0.1, 1) < 0.6); assert.ok(borders(ring(48, 0.6), [0, 0], 0.3, 0.1, 1) < 0.05); });

test("left alone nothing is arranged, nothing goes off, and the drop is waited for", () => { for (const wide of [PHONE, WIDE]) { const { w, run } = begun(wide), parts = new Set<string>(); run(90, () => parts.add(w.part.name)); assert.equal(w.events.length, 0); assert.ok(w.build < 0.1); assert.deepEqual([...parts], ["verse", "build", "breath"]); } });

test("dust drawn round and in: more the nearer, kept as long as wanted off the rim, then off on a bar", (t) => {
  for (const wide of [PHONE, WIDE]) { const { w, run, circle, until } = begun(wide); circle(DUST, 0.9, 0.85, 4, 3); const far = w.build; circle(DUST, 0.85, 0.56, 5, 3); const near = w.build; run(10); assert.ok(far < near && near > 0.15 && near < 0.95, `${far} ${near}`); assert.equal(w.events.length, 0); circle(DUST, 0.56, 0.34, 5, 2.5); assert.ok(until(() => w.events.length > 0, 2 * BAR)); const e = w.events[0]; t.diagnostic(`${far.toFixed(2)} ${near.toFixed(2)} ${e.much.toFixed(2)}`); assert.equal(e.kind, 1); assert.ok(onBar(e.at)); assert.equal(w.scene, 1); assert.equal(w.part.name, "chorus"); }
});

test("opened again in the held breath, it does not go off", () => { const { w, run, circle, until } = begun(); circle(DUST, 0.8, 0.34, 5, 4); assert.ok(until(() => w.armed !== null, 4)); w.size(0.12); w.dust.r = 0.9; run(2 * BAR); assert.equal(w.events.length, 0); assert.equal(w.part.name, "build"); });

test("in the second scene the circle is there already, and the lens brought to it is what closes it", () => { const { w, run, circle, until } = begun(); circle(DUST, 0.8, 0.34, 5, 4); until(() => w.scene === 1, 6); const place = [...w.focus], e = w.events[0]; assert.ok(Math.hypot(place[0] - e.x, place[1] - e.y) < 0.05); run(4); assert.ok(w.dust.round === 1 && Math.hypot(w.lens.at[0] - place[0], w.lens.at[1] - place[1]) > 0.8); const h = w.down(LENS, w.lens.at), a = [...h.p]; run(1, (t) => w.move(h, [a[0]! + (place[0] - a[0]!) * t * 0.92, a[1]! + (place[1] - a[1]!) * t * 0.92])); w.up(h); run(1); assert.ok(Math.hypot(w.lens.at[0] - place[0], w.lens.at[1] - place[1]) < 0.03); w.size(0.42); assert.ok(until(() => w.events.length > 1, 3 * BAR)); assert.equal(w.scene, 2); });

test("the ground wound to the rim does it as the dust does, and draws the dust round with it", () => { const { w, circle, until } = begun(); const before = w.dust.round; circle(GROUND, 0.7, 0.55, 6, 5); assert.ok(w.dust.round > before + 0.1); circle(GROUND, 0.55, 0.34, 6, 2); assert.ok(until(() => w.events.length > 0, 2 * BAR)); assert.equal(w.events[0].kind, 1); });

test("put in the lens's middle, the dust falls in, to the other scene", () => { const { w, run, until } = begun(); const h = w.down(DUST, [-0.3, -0.7]); run(6, (t) => w.move(h, [-0.3 + (w.focus[0] + 0.3) * Math.min(1, t / 1.5), -0.7 + (w.focus[1] + 0.7) * Math.min(1, t / 1.5)])); assert.ok(until(() => w.events.length > 0, 2 * BAR), `${w.core} ${w.dust.loose}`); assert.equal(w.events[0].kind, 2); assert.equal(w.scene, 2); });

test("let go, what turns keeps to the beat", () => { const { w, run, circle } = begun(); circle(DUST, 0.9, 0.9, 5, 3); run(3); const beats = 2 * Math.PI / Math.abs(w.dust.speed) / BEAT; assert.ok(Math.abs(beats - 2) < 0.05, `${beats}`); });

test("a restless hand breaks nothing", () => { let seed = 5; const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const { w, run } = begun(WIDE); for (let i = 0; i < 150; i++) { const p = [lot() * 3.5 - 1.75, lot() * 2 - 1], h = w.down(Math.floor(lot() * 3), p); run(lot() * 0.7, () => { p[0]! += (lot() - 0.5) * 0.2; p[1]! += (lot() - 0.5) * 0.2; w.move(h, p); }); w.up(h); if (lot() < 0.1) w.size(lot()); } assert.equal(w.motes.length, MANY); assert.ok(w.motes.every((m: { x: number; y: number }) => Number.isFinite(m.x) && Math.hypot(m.x, m.y) < 20)); });
