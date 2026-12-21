import { test } from "node:test";
import assert from "node:assert/strict";
import type { Act, Target } from "../web/acts.ts";
import { catchAct, caught, FASTEST, ontoBeat, periodFor, pressesOf, pulseOf, retime, SLOWEST, startCatch } from "../web/sources/catch.ts";
import { alignAdaptive, toleranceAt } from "../web/sources/tempo.ts";
import { advance, play } from "../web/sources/loop.ts";

const tap = (entity: string, down: boolean, owner = "pad 1"): Act => ({ target: { entity, input: "hit" }, down, owner });
const zoneOf = (target: Target) => ("entity" in target ? (target.entity.startsWith("tile") ? "tiles" : target.entity) : target.source);

test("catching keeps what the person did, never a loop's acts or an effect's", () => {
  const c = startCatch(0);
  catchAct(c, tap("circle", true), 0);
  catchAct(c, { ...tap("circle", true), owner: "loop 2 pad 1" }, 0.5);
  catchAct(c, { ...tap("circle", true), effect: true }, 0.6);
  assert.equal(c.acts.length, 1);
});

test("each zone played becomes a loop of its own, from its first start to the moment Loop is let go", () => {
  const c = startCatch(0);
  for (const b of [0.5, 1.5, 2.5, 3.5]) {
    catchAct(c, tap("circle", true), b);
    catchAct(c, tap("circle", false), b + 0.1);
  }
  catchAct(c, { target: { source: "sound:bell" }, down: true, owner: "pad" }, 1.5);
  const loops = caught(c, 4.5, zoneOf);
  assert.deepEqual([...loops.keys()].sort(), ["circle", "sound:bell"]);
  const circle = loops.get("circle")!;
  assert.equal(circle.length, 4);
  assert.deepEqual(circle.acts.filter((a) => a.down).map((a) => a.at), [0, 1, 2, 3]);
  // The bell, played once, loops from where it was played to the end.
  assert.equal(loops.get("sound:bell")!.length, 3);
  // A start at the very end is left out.
  catchAct(c, tap("ring", true), 4.5);
  assert.equal(caught(c, 4.5, zoneOf).has("ring"), false);
});

test("a group's copies played together are one zone, and one press", () => {
  const c = startCatch(0);
  for (const b of [0, 1]) for (let i = 0; i < 5; i++) catchAct(c, tap(`tile ${i}`, true), b);
  assert.deepEqual(pressesOf(c.acts), [0, 1]);
  const loops = caught(c, 2, zoneOf);
  assert.deepEqual([...loops.keys()], ["tiles"]);
  assert.equal(loops.get("tiles")!.acts.filter((a) => a.down).length, 10);
});

test("a tap that becomes a hold is one press: the pulse is between presses", () => {
  const c = startCatch(0);
  for (const b of [0, 0.5, 1]) {
    catchAct(c, tap("circle", true), b);
    catchAct(c, tap("circle", false), b + 0.12);
    catchAct(c, { target: { entity: "circle", input: "note" }, down: true, owner: "pad 1" }, b + 0.12);
  }
  assert.equal(pulseOf(c), 0.5);
});

test("a loop's gain makes its starts weaker, and never fades it out", () => {
  const c = startCatch(0);
  for (const b of [0, 1]) catchAct(c, tap("circle", true), b);
  const playing = play(caught(c, 2, zoneOf).get("circle")!, 1, 0);
  playing.gain = 0.5;
  const starts = [...advance(playing, 1.99), ...advance(playing, 1.99), ...advance(playing, 1.99)].filter((a) => a.down);
  assert.ok(starts.length >= 4);
  assert.ok(starts.every((a) => a.value === 0.5));
  assert.equal(playing.faded, false);
});

test("the first loop follows the pulse: played off the app's beat, it loops with no gap and no overlap", () => {
  const c = startCatch(9.8);
  // Four pads a third of a beat apart at a beat a second: the grid alone made one beat, the fourth on the first.
  for (const b of [10, 10.33, 10.66, 10.99]) catchAct(c, { target: { source: "sound:x" }, down: true, owner: "pad" }, b);
  const now = 11.32;
  const pulse = pulseOf(c)!;
  assert.ok(Math.abs(pulse - 0.33) < 1e-9);
  const period = periodFor(pulse, 1);
  assert.ok(60 / period >= SLOWEST && 60 / period <= FASTEST);
  // Re-timed to the new beat, and moved so the first press is on one.
  retime(c, now, period / 1);
  const shift = ontoBeat(c.acts[0]!.at);
  retime(c, now, 1, shift);
  const loop = caught(c, now + shift, zoneOf, { place: (t, v) => alignAdaptive(t, v, toleranceAt(period)), beat: 1 }).get("sound:x")!;
  const starts = loop.acts.filter((a) => a.down).map((a) => +a.at.toFixed(3));
  // Each pulse half a beat: four of them, two whole beats, each start in its own place.
  assert.equal(loop.length, 2);
  assert.deepEqual(starts, [0, 0.5, 1, 1.5]);
});

test("the first loop's first hit is a bar's 1: the clock moves onto the nearest bar line", async () => {
  const { ontoBar } = await import("../web/sources/catch.ts");
  assert.ok(Math.abs(ontoBar(10.6, 4) - 1.4) < 1e-9);
  assert.ok(Math.abs(ontoBar(13.1, 4) - -1.1) < 1e-9);
  assert.equal(ontoBar(8, 4), 0);
});
