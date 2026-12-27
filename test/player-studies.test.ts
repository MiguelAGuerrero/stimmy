// The studies with a player (docs/mockups/with-a-player.html): simulated players, each unlike a score, on every version.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../docs/mockups/with-a-player.html", import.meta.url), "utf8");
const model = page.slice(page.indexOf("// ---- the model"), page.indexOf("// ---- the pictures"));
const { STUDIES, play } = new Function(`${model}\nreturn { STUDIES, play };`)();

const DT = 1 / 120;
type Touch = readonly [down: number, up: number, finger?: number, x?: number, y?: number, rise?: number];

/** One study played by a list of touches: what it reads at each step. */
function run(study: string, kind: string, touches: readonly Touch[], seconds: number) {
  const s = play(study, kind);
  const read: { t: number; e: number; u: number; other: number; swell: number; lean: number }[] = [];
  const pressed = new Set<Touch>();
  for (let t = 0; t < seconds; t += DT) {
    for (const touch of touches) {
      const [down, up, finger = 1, x = 0, y = 0, rise = 0] = touch;
      if (t >= down && t < up && !pressed.has(touch)) { pressed.add(touch); s.press(finger, x, y); s.move(finger, x, y, rise); }
      if (t >= up && pressed.has(touch)) { s.lift(finger); pressed.delete(touch); }
    }
    s.step(DT);
    read.push({ t, e: s.energy(), u: s.u, other: s.other(), swell: s.swell(), lean: Math.max(...s.blades.map((b: { x: number }) => Math.abs(b.x))) });
  }
  return { s, read };
}

const chance = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const steady = (every: number, held: number, till: number): Touch[] => Array.from({ length: Math.floor(till / every) }, (_, i) => [i * every, i * every + held] as const);
const erratic = (): Touch[] => { const next = chance(11); const all: Touch[] = []; for (const finger of [1, 2]) for (let t = next(); t < 24;) { const held = next() ** 3 * 4 + 0.03; all.push([t, t + held, finger, next() * 2 - 1, next() * 2 - 1, next() * 2 - 1]); t += held + 0.05 + next() ** 2 * 3; } return all; };

const PLAYERS: Record<string, readonly Touch[]> = {
  "taps twice a second": steady(0.5, 0.1, 24),
  "taps eight times a second": steady(0.125, 0.05, 24),
  "holds for twenty seconds": [[0.5, 20.5]],
  "ten fingers at once": Array.from({ length: 10 }, (_, i) => [1 + i * 0.01, 4 + i * 0.05, i, i / 5 - 1, 0] as const),
  "erratic, two fingers": erratic(),
  "touches once": [[1, 1.08]],
  "never touches": [],
};
const each = STUDIES.flatMap((s: { id: string; kinds: Record<string, string> }) => Object.keys(s.kinds).map((kind) => [s.id, kind] as const));

test("whoever plays, every value stays in reach, moves without a jump, and comes to rest", () => {
  for (const [study, kind] of each) for (const [who, touches] of Object.entries(PLAYERS)) {
    const { read } = run(study, kind, touches, 45), where = `${study}/${kind}, ${who}`;
    read.forEach((r, i) => {
      for (const [name, v] of Object.entries(r)) assert.ok(Number.isFinite(v), `${where}: ${name}`);
      assert.ok(r.e >= 0 && r.e <= 1 && r.other >= 0 && r.other <= 1 && r.swell >= 0 && r.swell <= 1 && r.u > -0.1 && r.u <= 1 && r.lean <= 1, where);
      const was = read[i - 1]; if (was) assert.ok(Math.abs(r.e - was.e) < 0.2 && Math.abs(r.u - was.u) < 0.06 && Math.abs(r.other - was.other) < 0.12 && Math.abs(r.swell - was.swell) < 0.1, `${where}: a jump at ${r.t.toFixed(2)} s`);
    });
    const end = read.at(-1)!; assert.ok(end.e < 0.01 && Math.abs(end.u) < 0.01 && end.lean < 0.01 && (kind === "each" || end.swell < 0.02), `${where}: not at rest`);
  }
});

test("a touch is answered within a tenth of a second, by its shape: a tap snaps up and trails, a hold builds and drops", () => {
  const at = (read: { t: number; e: number }[], t: number) => read[Math.round(t / DT)]!.e;
  for (const hold of [0.08, 2.5]) assert.ok(at(run("touch", "shape", [[1, 1 + hold]], 6).read, 1.1) > 0.2);
  const tap = run("touch", "shape", [[1, 1.1]], 6).read, hold = run("touch", "shape", [[1, 3.5]], 6).read;
  assert.ok(at(tap, 1.25) > 0.55 && at(tap, 1.8) > 0.1);
  assert.ok(at(hold, 1.5) < at(hold, 2.5) && at(hold, 2.5) < at(hold, 3.45) && at(hold, 3.85) < 0.01);
  assert.ok(at(run("touch", "late", [[1, 1.1]], 6).read, 1.35) < 0.01);
});

test("one who never pauses is still answered, and one who does is answered after they stop, with their own phrase", () => {
  assert.ok(run("company", "answer", steady(0.2, 0.08, 20), 20).read.some((r) => r.other > 0.5));
  const { read } = run("company", "answer", [[1, 1.1], [1.5, 1.6], [2, 3.5]], 12), heard = read.filter((r) => r.other > 0.05);
  assert.ok(heard[0]!.t > 3.9 && heard[0]!.t < 4.2);
  const highest = (from: number, to: number) => read.filter((r) => r.t >= from && r.t < to).reduce((a, b) => (b.other > a.other ? b : a)).t, start = heard[0]!.t;
  assert.ok(Math.abs(highest(start + 0.5, start + 0.95) - highest(start, start + 0.45) - 0.5) < 0.1); // The two taps, as far apart as they were.
  assert.ok(read[Math.round(6.4 / DT)]!.other > read[Math.round(5.8 / DT)]!.other && read[Math.round(6.8 / DT)]!.other < 0.01); // And the hold, building and dropping.
});

test("held apart, the picture falls into place within half a second of letting go, however often it is disturbed", () => {
  const { read } = run("landing", "snap", [[1, 3], [3.2, 5], [5.05, 5.15]], 8);
  assert.ok(read[Math.round(2.95 / DT)]!.u > 0.6);
  assert.ok(Math.abs(read[Math.round(5.7 / DT)]!.u) < 0.08);
});

test("taps add up to a swell that goes slowly when they stop", () => {
  const { read } = run("tapping", "both", steady(0.4, 0.1, 12), 30), at = (t: number) => read[Math.round(t / DT)]!.swell;
  assert.ok(at(4) < at(8) && at(8) < at(11.9) && at(11.9) > 0.7 && at(14) > 0.35 && at(29) < 0.05);
});

test("tapping fast never makes the picture flicker: no deep fall and rise more than three times a second", () => {
  for (const [study, kind] of each) for (const every of [0.33, 0.2, 0.125]) {
    const { read } = run(study, kind, steady(every, 0.05, 10), 10);
    for (const name of ["e", "other", "swell", "u"] as const) {
      let falls = 0, high = 0, low = 1, up = true;
      for (const r of read) { const v = r[name]; if (up) { high = Math.max(high, v); if (v < high - 0.2) { up = false; low = v; falls++; } } else { low = Math.min(low, v); if (v > low + 0.2) { up = true; high = v; } } }
      assert.ok(falls / 10 <= 3, `${study}/${kind}, ${name}, a tap every ${every} s: ${falls / 10} a second`);
    }
  }
});
