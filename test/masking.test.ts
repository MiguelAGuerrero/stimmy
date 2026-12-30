import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createState, step, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { buildNodes, type NodeDefinition } from "../src/scene/index.ts";

const page = readFileSync(new URL("../docs/mockups/masking.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { PI, sin"), page.indexOf("// ---- the picture"));
const M = new Function(`${code}; return { masks, player, charges, pulse, trembles, sized, BEAT, LAYOUTS, SHUT, NARROW, OPEN, WIDE };`)() as any;
const { masks, player, BEAT } = M, DT = 1 / 120;
const run = (H: any, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s / DT); i++) { H.step(DT); each?.(); } };
const near = (a: number, b: number, by: number, say = "") => assert.ok(Math.abs(a - b) < by, `${say} ${a} is ${b}`);

/** One of the engine's own motions, played alone. */
function engine(expression: string, knobs = {}) {
  const inputs = Object.keys(LIBRARY.expressions![expression]!.inputs), given = expression === "pulse" ? ["beat"] : inputs;
  const patch: Patch = { properties: {}, nodes: buildNodes({ it: { expression, in: Object.fromEntries(given.map((p) => [p, p])), knobs } as NodeDefinition }, LIBRARY), links: [] }, state = createState(patch);
  return { step: (v: Record<string, number>) => step(patch, state, v, DT), read: (o: string) => state.nodes[`it.${o}`]!.output };
}

test("the squeeze, the peek and the shake are Stimmy's own motions: charges, pulse and trembles", () => {
  const c = M.charges(), e = engine("charges", { build: 1.9 });
  const mine: number[] = [], theirs: number[] = []; for (let i = 0; i < 900; i++) { const hold = i > 5 && i < 200 || i > 260 && i < 700 ? 1 : 0; c.step(DT, hold, 1.9); e.step({ hold }); mine.push(c.charge); theirs.push(e.read("charge")); }
  // The same curve, two steps (a sixtieth of a second) later.
  for (let i = 0; i < 898; i++) near(mine[i + 2]!, theirs[i]!, 0.005, `charge ${i}`);
  const p = M.pulse(0.05, 0.45), q = engine("pulse", { rise: 0.05, fall: 0.45 });
  const ours: number[] = [], its: number[] = []; for (let i = 0; i < 300; i++) { const beat = i === 10 || i === 40; if (beat) p.hit(0.5); ours.push(p.step(DT)); q.step({ beat: beat ? 0.5 : 0 }); its.push(q.read("amount")); }
  const off = (by: number) => Math.max(...its.slice(0, 296).map((v, i) => Math.abs(v - ours[i + by]!))); assert.ok(Math.min(off(0), off(1), off(2)) < 0.02, `pulse ${off(0)} ${off(1)} ${off(2)}`);
  const t = engine("tremble"); let most = 0; for (let i = 0; i < 240; i++) { t.step({ by: 0.8 }); most = Math.max(most, Math.abs(t.read("amount"))); } near(most, Math.max(...Array.from({ length: 240 }, (_, i) => Math.abs(M.trembles(i * DT, 0.8)))), 0.01);
});

test("the scale: left alone Narrow, woken Open, tapped Wide, held Shut", () => {
  const H = masks(), o = H.all[0]; H.set.pass = 0; near(o.own, M.NARROW, 0.01);
  const h = H.down(o); run(H, 0.1); H.up(h); run(H, BEAT); near(o.own, M.OPEN, 0.06); let most = 0; const g = H.down(o); H.step(DT); H.up(g); run(H, 0.3, () => (most = Math.max(most, o.own))); near(most, M.WIDE, 0.05);
  run(H, 12 * BEAT); near(o.own, M.NARROW, 0.01); H.down(o); run(H, H.build() + 1); near(o.own, M.SHUT, 0.01);
});

test("let go it opens past Open, further the longer it was held, and comes back", () => {
  const far = [0.4, 0.5, 0.65].map((part) => { const H = masks(), o = H.all[0], h = H.down(o); run(H, 0.25 + H.build() * part); const was = o.own; H.up(h); let most = 0; run(H, 0.6, () => (most = Math.max(most, o.own))); assert.ok(most > was); run(H, 1.5); near(o.own, 1, 0.02); assert.equal(H.log.length, 0); return most; });
  assert.ok(far[0]! < far[1]! && far[1]! < far[2]! && far[2]! > 1.4, `${far}`);
});

test("full, it opens on the whole, and new openings come on the next picture, for every layout", () => {
  for (const layout of Object.keys(M.LAYOUTS)) { const H = masks(); H.layout = layout; H.lay(null, true); const n = H.all.length, h = H.down(H.all[0]); run(H, 0.25 + H.build() + 0.1); assert.equal(H.sheet, 0); H.up(h); run(H, 0.6); assert.equal(H.sheet, 1); assert.equal(H.log.length, 1); run(H, 0.5 * BEAT * n + BEAT); assert.equal(H.all.length, n); assert.ok(H.all.every((o: any) => o.come === 1), layout); }
});

test("what a squeeze takes is not lost: those beside it swell, and the rest is its rim", () => {
  const H = masks(), o = H.all[0], q = H.all[1], h = H.down(o); run(H, 0.25 + H.build()); const got = H.all.reduce((m: number, x: any) => m + x.got, 0); near(got + o.rim, o.lost, 1e-9); assert.ok(got > 0 && o.rim > 0); assert.ok(q.size > q.own); H.up(h);
  const K = masks(); for (const x of K.all) K.down(x); run(K, 0.25 + K.build()); for (const x of K.all) { assert.equal(x.got, 0); near(x.rim, x.lost, 1e-9); }
});

test("what is let go passes on, half as strong each time, once to each, and always ends", () => {
  const H = masks(); H.set.pass = 1; const given: number[] = [], give = H.give; H.give = (o: any, k: number) => { given.push(k); give(o, k); }; const h = H.down(H.all[1]); run(H, 0.25 + H.build() * 0.7); H.up(h); run(H, 4); assert.equal(H.due.length, 0); assert.ok(given.length <= 1 + H.all.length, `${given.length}`);
  const K = masks(), ks: number[] = []; const kg = K.give; K.give = (o: any, k: number) => { ks.push(k); kg(o, k); }; const j = K.down(K.all[1]); run(K, 0.25 + K.build() * 0.7); K.up(j); run(K, 4); assert.ok(ks.length > 2); assert.ok(ks.slice(1).every((k) => k <= 0.5));
});

test("dragged at once it slides and is not squeezed; let go it springs home", () => {
  const H = masks(), o = H.all[2], h = H.down(o); H.step(DT); H.move(h, 0.1, 0); run(H, 2); near(o.sx, 0.1, 0.005); assert.equal(o.charge, 0); H.up(h); run(H, 2); near(o.sx, 0, 0.001); assert.equal(H.log.length, 0);
});

test("with other rules: it takes energy from elsewhere, and tells what it lets go", () => {
  const H = masks(), said: any[] = []; H.heard.push((e: any) => said.push(e)); H.give(H.all[3], 0.5); run(H, 0.1); assert.ok(H.all[3].own > M.NARROW + 0.1); assert.equal(said.length, 0);
  const h = H.down(H.all[0]); run(H, 0.25 + H.build() * 0.6); H.up(h); H.step(DT); assert.deepEqual(said.map((e) => e.kind), ["touch", "sound"]); assert.ok(said[1].k > 0.4);
});

test("the score builds, holds its breath, and opens on the bar, once, as they are all let go", () => {
  const H = masks(), P = player(H); H.step(DT); P.play(); const from = P.from; let tight = 0; while (P.from !== null) { P.step(); H.step(DT); if (Math.abs((H.now - from) / BEAT - 31.5) < 0.01) tight = H.all.filter((o: any) => o.charge > 0.9).length; }
  assert.equal(H.log.length, 1); near((H.log[0] - from) / BEAT, 32, 0.1); assert.equal(tight, 7);
});
