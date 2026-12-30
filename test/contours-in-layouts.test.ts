import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/contours-in-layouts.html", import.meta.url), "utf8");
const code = page.slice(page.indexOf("const { abs, min"), page.indexOf("// ---- the picture"));
const { world, LAYOUTS, THINGS, LIVES } = new Function(`${code}; return { world, LAYOUTS, THINGS, LIVES };`)() as any;
const begin = (rules = {}, name = "Thirds", wide = [1, 2.16]) => { const w = world(); Object.assign(w.rules, rules); w.begin(wide, name); w.heard = []; w.onNote = (i: number, n: any) => w.heard.push({ i, t: w.S.now, k: n.k, how: n.how }); return w; };
const run = (w: any, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) w.step(1 / 60); };
const NAMES = Object.keys(LAYOUTS), WIDES = [[1, 2.16], [1.78, 1]];
/** Play all over it for a while. */
const play = (w: any, s: number, each?: () => void) => { for (let k = 0; w.S.now < s; k++) { const t = w.S.all[k % THINGS], h = w.down(k % 3 ? [t.x, t.y] : [Math.sin(k * 1.7) * 0.6, Math.cos(k * 2.3)]); for (let i = 0; i < 8; i++) { w.step(1 / 60); each?.(); } w.up(h); for (let i = 0; i < 40; i++) { w.step(1 / 60); each?.(); } } };

test("in every layout, whatever is played, no two rooms lie over each other, and each shape is in its own", () => {
  for (const wide of WIDES) for (const name of NAMES) { const w = begin({ push: 1, turn: 1, copy: 1, answer: 1 }, name, wide); play(w, 25, () => { const all = w.slots(); all.forEach((s: any, i: number) => { const [x, y, W, H] = s.room; assert.ok(W > 0 && H > 0, `${name}: room left ${W} ${H}`); assert.ok(x >= -wide[0]! && x + W <= wide[0]! + 1e-6 && y <= wide[1]! && y - H >= -wide[1]! - 1e-6); for (let j = 0; j < i; j++) { const [p, q, P, Q] = all[j].room; assert.ok(x >= p + P - 1e-6 || p >= x + W - 1e-6 || y - H >= q - 1e-6 || q - Q >= y - 1e-6, `${name}: ${i} ${j}`); } }); assert.equal(new Set(all.map((s: any) => s.fill)).size, all.length, "one thing, one slot"); assert.equal(all.length, w.S.all.filter((b: any) => !b.hand && !b.away).length); }); run(w, LIVES + 3); for (const s of w.slots()) { const b = w.S.all[s.fill], [x, y, W, H] = s.room; assert.ok(b.x > x && b.x < x + W && b.y < y && b.y > y - H, `${name}: ${s.fill}`); } }
});

test("in Thirds the largest stands where the thirds cross", () => { const w = begin({}), b = w.S.all[0]; assert.ok(Math.abs(b.x / w.S.wide[0] + 1 / 3) < 0.06, `${b.x}`); assert.ok(Math.abs(b.y / (w.S.wide[1] - 0.34) + 1 / 3) < 0.06, `${b.y}`); assert.ok(w.S.all.every((o: any) => o === b || o.away || o.kind === 1 || o.r < b.r)); });

test("Push gives what sounds more room, its neighbours less, and it is given back", () => { const w = begin({ answer: 0, turn: 0, copy: 0, push: 1 }, "Column"); run(w, 1); const wide = () => w.slots().map((s: any) => s.room[3]), was = wide(), b = w.S.all[2], h = w.down([b.x, b.y]); run(w, 1); const now = wide(); assert.ok(now[1] > was[1] * 1.3 && now[4] < was[4]); w.up(h); run(w, 0.5); w.S.all.forEach((o: any) => { o.swell = 0; }); w.rules.push = 0; run(w, 3); assert.ok(Math.abs(wide()[1] - was[1]) < 0.05); });

test("Copy divides a slot in two, and it is whole again after four bars", () => { const w = begin({ copy: 0.34 }); let most = 0; play(w, 12, () => { most = Math.max(most, w.slots().length); }); assert.ok(most > THINGS, `${most}`); w.rules.copy = 0; run(w, LIVES + 2); assert.equal(w.slots().length, THINGS); });

test("carried to another slot, two shapes change places; let go of in its own, it goes back", () => { const w = begin({ answer: 0, push: 0, turn: 0, copy: 0 }), at = (i: number) => w.slots().findIndex((s: any) => s.fill === i), [a, b] = [at(0), at(2)], A = w.S.all[0], B = w.S.all[2], h = w.down([A.x, A.y]); w.move(h, [B.x, B.y]); run(w, 0.2); w.up(h); assert.deepEqual([at(0), at(2)], [b, a]); const k = w.down([B.x, B.y]); w.move(k, [B.x + 0.1, B.y]); w.up(k); assert.deepEqual([at(0), at(2)], [b, a]); });

test("left alone, every layout keeps time and nothing goes off or is copied; played, there are hits, not all the time", () => { const got = NAMES.map((name) => { const w = begin({}, name); run(w, 20); assert.equal(w.S.hits + w.S.copied, 0, name); play(w, 80); return w.S.hits; }); console.log("hits in a minute", NAMES.map((n, i) => n + " " + got[i]).join()); assert.ok(got.some((n) => n > 0) && Math.max(...got) <= 11); });

test("a layout can be drawn as soon as it is chosen", () => { const w = begin(); for (const name of NAMES) { w.lay(name); assert.ok(w.slots().every((s: any) => s.room?.length === 4)); } });

test("each rule at none does nothing, and the same playing gives the same", () => { const go = (rules: any) => { const w = begin(rules); play(w, 15); return w; }; assert.ok(!go({ answer: 0 }).heard.some((e: any) => e.how === "answer" || e.how === "ring")); assert.equal(go({ copy: 0 }).S.copied, 0); assert.deepEqual(go({}).heard, go({}).heard); });
