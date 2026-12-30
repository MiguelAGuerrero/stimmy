// Laws of arrangement (docs/mockups/laws-of-arrangement.html): what is there is read, whatever it is made of; order stores tension, which is spent on the bar by the pattern that stored it; nothing goes off by itself.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/laws-of-arrangement.html", import.meta.url), "utf8");
const model = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, read, KINDS, BAR } = new Function(`${model}\nreturn { world, read, KINDS, BAR };`)();
const DT = 1 / 60, PHONE = [1, 2.16], WIDE = [1.78, 1], DUST = 0, SMOKE = 1, CURRENT = 2;
function begun(wide = PHONE, kinds = KINDS, first = [0, 1, 2]) {
  const w = world(kinds, first); w.begin(wide); const run = (s: number, each?: (t: number) => void) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) { each?.(i * DT); w.step(DT); } };
  const round = (i: number, speed: number, up: number, s: number) => { let a = 0; const h = w.down(i, [0.25, 0]); run(s, (t) => { a += speed * DT; w.move(h, [0.25 * Math.cos(a), 0.25 * Math.sin(a) + up * t / s]); }); w.up(h); };
  const along = (i: number, x: number, y: number, s: number) => { const h = w.down(i, [0, 0]); run(s, (t) => w.move(h, [x * t / s, y * t / s])); w.up(h); };
  const till = (act: () => void, most = 40) => { while (!w.events.length && w.S.now < most) act(); return w.events[0]; };
  return { w, run, round, along, till };
}
const onBar = (at: number) => Math.abs(at / BAR - Math.round(at / BAR)) < 0.02;

test("a turning is found in any report, about the centre it has, and a stream is not one", () => {
  const ring = (n: number, x: number, y: number, r: number, v: number, part = 1) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI * part; return [x + r * Math.cos(a), y + r * Math.sin(a), 1 / n, -v * Math.sin(a), v * Math.cos(a)]; });
  const whole = read(ring(48, 0.4, -0.3, 0.5, 1)); assert.ok(whole.closed > 0.95 && whole.turn > 0.8); assert.ok(Math.hypot(whole.centre[0] - 0.4, whole.centre[1] + 0.3) < 0.12, String(whole.centre)); assert.ok(read(ring(48, 0, 0, 0.5, -1)).turn < -0.8); assert.ok(read(ring(48, 0, 0, 0.5, 1, 0.5)).closed < 0.65);
  const stream = read(Array.from({ length: 60 }, (_, i) => [(i % 10) / 5 - 1, Math.floor(i / 10) / 3 - 0.8, 1 / 60, 1, 0])); assert.ok(stream.align > 0.9 && Math.abs(stream.turn) < 0.3); assert.equal(read([]).all, 0);
});

test("left alone nothing turns, nothing builds and nothing goes off", () => { for (const wide of [PHONE, WIDE]) { const { w, run } = begun(wide); run(90); assert.equal(w.events.length, 0); assert.ok(w.S.tension < 0.1); assert.equal(w.S.phase, "rest"); } });

test("any of them turned and gathered builds, holds its breath, and goes off on a bar", (t) => {
  for (const wide of [PHONE, WIDE]) for (const i of [DUST, SMOKE, CURRENT]) { const { w, round, run } = begun(wide), seen: string[] = []; while (!w.events.length && w.S.now < 40) { round(i, 5, 0.25, 1.5); if (seen.at(-1) !== w.S.phase) seen.push(w.S.phase); } const e = w.events[0]; assert.ok(e, `${KINDS[i].name} never went off`); t.diagnostic(`${KINDS[i].name} ${wide[0]} ${e.at.toFixed(1)} s ${seen.join(" ")}`); assert.ok(onBar(e.at)); assert.ok(seen.includes("build")); assert.notEqual(e.kind, 3); run(1); assert.equal(w.S.phase, "bloom"); }
});

test("a component the laws have never met is under them", () => {
  // A rope that closes into a loop as it is turned: no code of its own in the page.
  const rope = { name: "Rope", make: () => ({ a: 0, w: 0, r: 0.8, k: 0 }), put() {}, step(s: any, dt: number, c: any) { s.w += (c.will.turn - s.w) * dt * 2; s.a += s.w * dt; s.r += (c.radius - s.r) * dt * 2; s.k = Math.max(0, Math.min(1, s.k + (Math.abs(s.w) > 0.5 ? dt / 3 : -dt / 6))); }, thrown(s: any) { s.k = 0; }, report(s: any, out: number[][]) { for (let i = 0; i < 24; i++) { const a = s.a + i / 24 * 2 * Math.PI * s.k; out.push([s.r * Math.cos(a), s.r * Math.sin(a), 1 / 24, -s.r * Math.sin(a) * s.w, s.r * Math.cos(a) * s.w]); } } };
  const { w, round, till, run } = begun(PHONE, [rope], [0]); run(20); assert.equal(w.events.length, 0); const e = till(() => round(0, 5, 0.25, 3), 60); assert.ok(e && onBar(e.at)); assert.equal(e.lead, "Rope");
  for (const name of ["Dust", "Smoke", "Current", "Light", "Rope"]) assert.ok(!model.slice(model.indexOf("function world(")).includes(`"${name}"`));
});

test("the pattern that fills it is the one that spends it", () => { const s = begun(); const sweep = s.till(() => { s.along(DUST, 0.9, 0, 1.2); s.along(SMOKE, 0.9, 0, 1.2); }); assert.equal(sweep?.kind, 3); assert.ok(sweep.dir[0] > 0.8); const g = begun(); for (let k = 0; k < 3; k++) g.along(DUST, 0, 0.6, 1.5); g.run(12); assert.equal(g.w.events[0]?.kind, 2); });

test("two against each other hold it down", () => { const { w, round } = begun(); round(DUST, 5, 0.2, 5); round(SMOKE, -5, 0.2, 5); assert.ok(w.S.against > 0.4); assert.ok(w.S.tension < 0.75); assert.equal(w.events.length, 0); });

test("let go short of it, it is kept a while and never goes off by itself", () => { const { w, round, run } = begun(); round(DUST, 5, 0, 7); assert.ok(w.S.tension > 0.35); run(60); assert.equal(w.events.length, 0); });

test("a drop played for is not followed by one that was not", () => { for (const i of [DUST, SMOKE, CURRENT]) { const { w, round, run, till } = begun(); till(() => round(i, 5, 0.25, 3)); run(60); assert.equal(w.events.length, 1, KINDS[i].name); } });

test("the copy that runs ahead leaves the scene as it was", () => { const a = begun(), b = begun(); a.round(DUST, 5, 0.3, 6); b.round(DUST, 5, 0.3, 6); assert.equal(a.w.S.tension, b.w.S.tension); b.w.S.peek = 0; b.w.step(DT); a.w.S.peek = 1e9; a.w.step(DT); assert.deepEqual(Array.from(a.w.S.comps[0].s.x), Array.from(b.w.S.comps[0].s.x)); });

test("the focal point and what balances it stay on the picture, and a restless hand breaks nothing", () => { for (const wide of [PHONE, WIDE]) { let seed = 5; const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const { w, run } = begun(wide); for (let n = 0; n < 60; n++) { const p = [lot() - 0.5, lot() - 0.5], h = w.down(Math.floor(lot() * 4), p); run(lot(), () => { p[0]! += (lot() - 0.5) * 0.3; p[1]! += (lot() - 0.5) * 0.3; w.move(h, p); }); w.up(h); assert.ok(w.S.place.every((x: number, j: number) => Math.abs(x) <= wide[j]! / 3 + 1e-6)); } for (const c of w.S.comps) if (c.s.x) assert.ok(c.s.x.every((x: number) => Number.isFinite(x) && Math.abs(x) < 20)); } });
