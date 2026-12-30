import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/two-rule-sets.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { host, PARTS, BEAT, WAYS } = new Function(`${code}; return { host, PARTS, BEAT, WAYS };`)() as any;
const begin = (set = {}, way = "Together", on = {}) => { const H = host(); Object.assign(H.set, set); Object.assign(H.on, on); H.way = way; H.drops = []; H.onDrop = () => H.drops.push(H.now / BEAT / 4); H.step(1 / 60); return H; };
const run = (H: any, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { H.step(1 / 60); each?.(); } };
/** A touch a beat, here and there, for some bars. */
const play = (H: any, bars: number, each?: () => void) => { const n = Math.round(60 * BEAT); for (let i = 0; i < bars * 4 * n; i++) { if (i % n === 0) { const k = i / n, h = H.down(PARTS[(k * 3) % 16].id, 0.5, 0.15 + 0.7 * ((k * 0.37) % 1)); H.step(1 / 60); H.up(h); } H.step(1 / 60); each?.(); } };

test("whatever is set, once it is let alone every run ends, soon", () => { for (const way of Object.keys(WAYS)) for (const spread of [0.5, 1]) for (const light of [0, 0.5, 1]) { const H = begin({ spread, light, keep: 1 }, way); play(H, 3); for (const x of H.net.at.values()) x.q = 1.5; run(H, 12 * BEAT); const had = H.net.total; run(H, 8); assert.equal(H.net.total, had, `${way} ${spread} ${light}`); } });

test("a run uses up what was kept: nothing comes from nowhere", () => { for (const light of [0, 0.5, 1]) { const H = begin({ light, keep: 1 }); for (const x of H.net.at.values()) x.q = 0.9; const sum = () => [...H.net.at.values()].reduce((m: number, x: any) => m + x.q, 0), had = sum(); [...H.net.at.values()][0].go = true; run(H, 12 * BEAT); assert.ok(H.net.total > 1); assert.ok(sum() < had * 0.8, `${had} to ${sum()}`); } });

test("played, it fills over bars; the crossings' drop waits for a rest and the bar, the contours' own comes as they meet", () => {
  const strike = (H: any, k: number) => { const h = H.down(PARTS[(k * 3) % 16].id, 0.5, 0.15 + 0.7 * ((k * 0.37) % 1)); H.step(1 / 60); H.up(h); };
  for (const way of Object.keys(WAYS)) {
    const H = begin({}, way), from: string[] = [], at: number[] = []; H.heard.push((e: any) => { if (e.kind === "drop") { from.push(e.from); at.push(H.now / BEAT / 4); } });
    let k = 0; while (!H.asked && k < 200) { strike(H, k++); run(H, BEAT / 2 - 1 / 60); } assert.ok(H.asked && k > 8, `${way}: ${k}`);
    for (let n = 0; n < 24; n++) { strike(H, k++); run(H, BEAT / 2 - 1 / 60); } assert.ok(!from.includes("crossings"), `${way}: not while it is struck`);
    const rest = begin({}, way), calls: any[] = []; rest.heard.push((e: any) => { if (e.kind === "drop") calls.push([e.from, rest.now / BEAT / 4]); }); rest.ask("crossings"); run(rest, 5 * BEAT);
    assert.equal(calls.length, 1, way); assert.equal(calls[0][0], "crossings"); assert.ok(calls[0][1] % 1 < 0.02, `on the bar: ${calls[0][1]}`);
  }
  const long = begin({ keep: 1 }), short = begin({ keep: 0 }); for (const H of [long, short]) for (let k = 0; k < 8; k++) { strike(H, k); run(H, BEAT); } assert.ok(long.net.held() > short.net.held() * 1.5);
});

test("each needs the other for what it cannot do", () => {
  const reached = (on: object) => { const H = begin({ keep: 1, spread: 0.75 }, "Alone", on), seen = new Set<string>(); for (const x of H.net.at.values()) x.q = 0.8; const h = H.down("outer 0", 0.5, 0.6); run(H, 0.1); H.up(h); run(H, 4, () => { for (const u of H.units) if (u.w.leaves().some((l: any) => l.passes.length)) seen.add(u.part.id); }); return seen.size; };
  assert.equal(reached({ Crossings: false }), 1, "contours by themselves stay in their petal"); assert.ok(reached({}) > 8, "with crossings they go on to others");
  const moves = (Contours: boolean) => { const H = begin({}, "Together", { Contours }), a = [...H.net.at.values()].map((x: any) => x.r); let most = 0; const h = H.down("outer 0", 0.5, 0.5); run(H, 1, () => { [...H.net.at.values()].forEach((x: any, i) => { if (a[i] !== undefined) most = Math.max(most, Math.abs(x.r - a[i])); }); }); H.up(h); return most; }; assert.ok(moves(true) > 0.01, "a petal that sounds moves its crossings"); assert.ok(moves(false) < 1e-6);
});

test("neither names the other", () => { const plain = code.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""), a = plain.slice(plain.indexOf("function world()"), plain.indexOf("const touch = ")), b = plain.slice(plain.indexOf("function crossings(H)")); assert.ok(!/crossings|net\b|light/i.test(a.replace(/quiet/g, ""))); assert.ok(!/world|units|leaves|passes|Contours/.test(b)); });

test("wider petals cross more, and a crossing keeps its light as it moves", () => { const at = (spread: number) => begin({ spread }).net.size; assert.equal(at(0), 0); assert.ok(at(1) > at(0.75) && at(0.75) > at(0.3)); const H = begin({ keep: 1 }), x = [...H.net.at.values()][0] as any; x.q = 0.5; H.set.turn = 0.52; H.step(1 / 60); assert.equal(H.net.at.get(x.id), x); assert.ok(x.q > 0.49); });

test("the score plays it too, and drops on its bar", () => { const H = begin(); H.play(); const from = H.units[0].score.from; H.onDrop = () => H.drops.push((H.now - from) / BEAT); run(H, 64 * BEAT); console.log("score drops", H.drops.slice(0).map((x: number) => x.toFixed(1)).join(" ")); assert.ok(H.drops.some((b: number) => Math.abs(b - 40) < 0.3)); assert.ok(!H.drops.some((b: number) => b > 26 && b < 39.5), "not before it"); });
