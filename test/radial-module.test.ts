import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/radial-module.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { host, PARTS, CHOICES, WAYS, LAYOUTS, BEAT, LENGTH } = new Function(`${code}; return { host, PARTS, CHOICES, WAYS, LAYOUTS, BEAT, LENGTH };`)() as any;
type P = [number, number];
const begin = (choice: string, way: string, layout = "Triangles") => { const H = host(); H.way = way; H.layout = layout; H.chosen = new Set(PARTS.filter(CHOICES[choice]).map((p: any) => p.id)); H.apply(); return H; };
const run = (H: any, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { H.step(1 / 60); each?.(); } };
const area = (t: P[]) => Math.abs(t.reduce((m, p, i) => { const q = t[(i + 1) % t.length]!; return m + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const EACH = Object.keys(CHOICES).flatMap((c) => Object.keys(WAYS).flatMap((w) => Object.keys(LAYOUTS).map((l) => [c, w, l] as [string, string, string])));

test("the chosen parts stay filled, each by its own pieces, and no other is given any", () => { for (const [c, way, layout] of EACH) { const H = begin(c, way, layout); H.play(); let n = 0; run(H, LENGTH * BEAT, () => { if (n++ % 20) return; for (const { w } of H.units) for (const part of w.S.parts) { const own = w.leaves().filter((l: any) => l.part === part); if (part.mute) assert.equal(own.length, 0); else assert.ok(Math.abs(own.reduce((m: number, l: any) => m + area(l.now), 0) - part.rect[2] * part.rect[3]) < 1e-9, `${c} ${way} ${part.id}`); } }); } });

test("the score drops on its bar however the parts are chosen and joined", () => { const bad: string[] = []; for (const [c, way, layout] of EACH) { const H = begin(c, way, layout); H.play(); const from = H.units[0].score.from, at: number[] = []; H.onDrop = () => at.push((H.now - from) / BEAT); run(H, LENGTH * BEAT); if (!at.some((b) => Math.abs(b - 40) < 0.4)) bad.push(`${c} ${way} ${layout}`); } /* Every other part of halves, joined: none has a chosen part at two of its sides, so nothing can meet in it. */ assert.deepEqual(bad, ["Alternate Joined Halves"]); });

test("together, a touch in one part is the same touch in all; in turn, once round in a bar", () => {
  const H = begin("Petals", "Together"), h = H.down("petals 3", 0.5, 0.4); run(H, 0.1); assert.ok(H.units.every((u: any) => u.w.S.log.length === 1)); H.up(h); run(H, 2); const all = H.units.map((u: any) => JSON.stringify(u.w.leaves().map((l: any) => [l.rest, l.tone]))); assert.equal(new Set(all).size, 1);
  const T = begin("Petals", "In turn"), k = T.down("petals 3", 0.5, 0.4); run(T, 4 * BEAT); T.up(k); const when = T.units.map((u: any) => u.w.S.log[0].t); assert.equal(Math.min(...when), when[3]); assert.ok(Math.abs(when[2] - when[3] - 11 / 12 * 4 * BEAT) < 0.05); assert.ok(when[4] > when[3] && when[4] < when[5]);
});

test("joined, a contour goes from part to part, round past the last to the first, and over parts not chosen", () => {
  const got = (choice: string, id: string) => { const H = begin(choice, "Joined"), h = H.down(id, 0.5, 0.5), seen = new Set<string>(); run(H, 2, () => { for (const l of H.units[0].w.leaves()) if (l.passes.length) seen.add(l.part.id); }); H.up(h); return seen; };
  const near = got("Petals", "petals 0"); assert.ok(near.has("petals 1") && near.has("petals 11"), [...near].join());
  const over = got("Alternate", "petals 0"); assert.ok(over.has("petals 2")); assert.ok(!over.has("petals 1"));
});

test("a drop swings the rings, and what is not chosen does not answer a touch", () => { const H = begin("Petals", "Together"); assert.equal(H.down("core 0", 0.5, 0.5), null); H.play(); run(H, 39 * BEAT); assert.ok(H.speed.every((v: number) => Math.abs(v) < 1e-6)); run(H, 3 * BEAT); assert.ok(H.turn.every((a: number) => Math.abs(a) > 0.05)); run(H, 8); assert.ok(H.speed.every((v: number) => Math.abs(v) < 0.01)); });
