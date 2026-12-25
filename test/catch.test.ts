import { test } from "node:test";
import assert from "node:assert/strict";
import type { Act } from "../web/acts.ts";
import { FASTEST, keep, lastPress, ontoBar, periodFor, phrase, pressesOf, pulseOf, remember, repeated, retime, SLOWEST, startPlayed, type Played } from "../web/sources/catch.ts";
import { echoGenerator, rollGenerator } from "../web/sources/generate.ts";
import { alignAdaptive, toleranceAt } from "../web/sources/tempo.ts";
import { advance, play, stemsOf, type Loop } from "../web/sources/loop.ts";

const act = (entity: string, down: boolean, input = "hit", owner = "pad 1"): Act => ({ target: { entity, input }, down, owner });
const bell: Act = { target: { source: "sound:bell" }, down: true, owner: "pad" };
/** Taps on `entity` at each of `beats`. */
const taps = (played: Played, entity: string, beats: readonly number[], owner = "pad 1") => {
  for (const b of beats) {
    remember(played, act(entity, true, "hit", owner), b);
    remember(played, act(entity, false, "hit", owner), b + 0.1);
  }
};
const grid = { place: (t: readonly number[], v: readonly boolean[]) => alignAdaptive(t, v, toleranceAt(0.6), true), beat: 1 };
const starts = (loop: Loop) => loop.acts.filter((a) => a.down).map((a) => +a.at.toFixed(3));
/** Every note started in the loop is stopped in it, in order. */
const closed = (loop: Loop) => {
  const down = new Set<string>();
  for (const a of loop.acts) {
    if (!("entity" in a.target)) continue;
    const key = `${a.target.entity} ${a.target.input} ${a.owner}`;
    if (a.down) down.add(key);
    else assert.ok(down.delete(key), "a stop with no start");
    assert.ok(a.at >= 0 && a.at <= loop.length + 1e-9);
  }
  assert.equal(down.size, 0);
};

test("what the person plays is remembered, with what a roll made of it, never what a loop does", () => {
  const p = startPlayed();
  remember(p, act("circle", true), 0);
  remember(p, act("circle", true, "hit", "loop 2 pad 1"), 0.5);
  remember(p, { ...act("circle", true), effect: true }, 0.6);
  assert.equal(p.acts.length, 2);
});

test("what is old is forgotten, but a hold still down is not", () => {
  const p = startPlayed();
  taps(p, "circle", [0]);
  remember(p, act("ring", true, "note", "pad 2"), 1);
  taps(p, "circle", [30, 32]);
  assert.deepEqual(p.acts.map(({ at }) => at), [1, 30, 30.1, 32, 32.1]);
});

test("the last beats are kept as one loop of everything played, however late the thumb comes", () => {
  const p = startPlayed();
  taps(p, "circle", [4.03, 4.98, 6.02, 7.01]);
  taps(p, "ring", [5.52], "pad 2");
  remember(p, bell, 6.49);
  for (const now of [7.2, 7.9, 8.6]) {
    const loop = keep(phrase(p, now, grid)!, 4)!;
    assert.equal(loop.length, 4);
    assert.equal(loop.origin, 4);
    assert.deepEqual(starts(loop), [0, 1, 1.5, 2, 2.5, 3]);
    assert.equal(stemsOf(loop).length, 3);
    closed(loop);
  }
  // Fewer beats: the last of them only.
  assert.deepEqual(starts(keep(phrase(p, 7.9, grid)!, 1)!), [0]);
  assert.deepEqual(starts(keep(phrase(p, 7.9, grid)!, 2)!), [0, 0.5, 1]);
});

test("it starts at its first note, and goes on in step", () => {
  const p = startPlayed();
  taps(p, "circle", [6, 7]);
  const loop = keep(phrase(p, 7.5)!, 4)!;
  assert.equal(loop.origin, 6);
  const playing = play(loop, 1, 7.5);
  assert.equal(playing.position, 1.5);
  // Nothing until beat 10, the next pass of the first.
  assert.equal(advance(playing, 2.4).filter((a) => a.down).length, 0);
  assert.equal(advance(playing, 0.2).filter((a) => a.down).length, 1);
});

test("a hold still down is kept for as long as it has been, and one from before is held from the start", () => {
  const p = startPlayed();
  remember(p, act("circle", true, "note"), 1);
  const loop = keep(phrase(p, 6.9)!, 4)!;
  assert.deepEqual(loop.acts.map((a) => [a.down, +a.at.toFixed(3)]), [[true, 0], [false, 4]]);
});

test("a tap that becomes a hold moves as one, and is one press", () => {
  const p = startPlayed();
  for (const b of [0.05, 1.05]) {
    remember(p, act("circle", true), b);
    remember(p, act("circle", false), b + 0.4);
    remember(p, act("circle", true, "note"), b + 0.4);
    remember(p, act("circle", false, "note"), b + 0.8);
  }
  assert.equal(pressesOf(p.acts).length, 4);
  const loop = keep(phrase(p, 1.9, grid)!, 2)!;
  assert.deepEqual(starts(loop), [0, 0.4, 1, 1.4]);
  closed(loop);
});

test("a roll is kept as it was heard, its hits an effect may act on again; echoes stay echoes", () => {
  const p = startPlayed();
  remember(p, act("circle", true, "note"), 0.02);
  for (const at of [0.25, 0.5, 0.75]) {
    remember(p, { ...act("circle", false, "note"), effect: true }, at - 0.125);
    remember(p, { ...act("circle", true, "note"), effect: true }, at);
  }
  remember(p, act("circle", false, "note"), 0.9);
  remember(p, { ...act("circle", true, "note", "pad 1 echo 1"), effect: true, echo: 1, value: 0.6 }, 1.02);
  const loop = keep(phrase(p, 1.2, grid)!, 1)!;
  // The echo falls on the loop's own start.
  assert.deepEqual(starts(loop), [0, 0, 0.25, 0.5, 0.75]);
  assert.deepEqual(loop.acts.filter((a) => a.effect === true && a.down).map((a) => a.echo), [1]);
  closed(loop);
});

test("nothing played, or only echoes left, keeps nothing", () => {
  const p = startPlayed();
  assert.equal(phrase(p, 3), undefined);
  taps(p, "circle", [0, 5]);
  assert.equal(starts(keep(phrase(p, 5.5)!, 2)!).length, 1);
});

test("a group's copies played together are one press, and the last press is all of them", () => {
  const p = startPlayed();
  for (const b of [0, 1]) for (let i = 0; i < 5; i++) remember(p, act(`tile ${i}`, true), b);
  assert.deepEqual(pressesOf(p.acts), [0, 1]);
  assert.equal(lastPress(p)!.acts.length, 5);
  assert.equal(lastPress(p)!.at, 1);
});

test("left going: a roll as a beat of hits, an echo that never fades as its gap", () => {
  const roll = repeated([act("circle", true, "note")], rollGenerator(1 / 4), 8);
  assert.equal(roll.length, 1);
  assert.deepEqual(starts(roll), [0, 0.25, 0.5, 0.75]);
  closed(roll);
  const echo = repeated([{ ...bell, value: 0.8 }], echoGenerator(0.75, 0.6), 8);
  assert.equal(echo.length, 0.75);
  assert.deepEqual(echo.acts.map((a) => [a.at, a.value]), [[0, 0.8]]);
});

test("a loop's gain makes its starts weaker, and never fades it out", () => {
  const p = startPlayed();
  taps(p, "circle", [0, 1]);
  const playing = play(keep(phrase(p, 1.9)!, 2)!, 1, 0);
  playing.gain = 0.5;
  const all = [...advance(playing, 1.99), ...advance(playing, 1.99), ...advance(playing, 1.99)].filter((a) => a.down);
  assert.ok(all.length >= 4);
  assert.ok(all.every((a) => a.value === 0.5));
  assert.equal(playing.faded, false);
});

test("the first loop follows the pulse: played off the app's beat, it loops with no gap and no overlap", () => {
  const p = startPlayed();
  // Four pads a third of a beat apart at a beat a second: the grid alone made one beat, the fourth on the first.
  for (const b of [10, 10.33, 10.66, 10.99]) remember(p, bell, b);
  const now = 11.32;
  const pulse = pulseOf(p)!;
  assert.ok(Math.abs(pulse - 0.33) < 1e-9);
  const period = periodFor(pulse, 1);
  assert.ok(60 / period >= SLOWEST && 60 / period <= FASTEST);
  // Re-timed to the new beat, and moved so the first press is on a bar's 1.
  retime(p, now, period / 1);
  const shift = ontoBar(p.acts[0]!.at, 4);
  retime(p, now, 1, shift);
  const loop = keep(phrase(p, now + shift, grid)!, 2)!;
  // Each pulse half a beat: four of them, two whole beats, each start in its own place.
  assert.deepEqual(starts(loop), [0, 0.5, 1, 1.5]);
});

test("the first loop's first hit is a bar's 1: the clock moves onto the nearest bar line", () => {
  assert.ok(Math.abs(ontoBar(10.6, 4) - 1.4) < 1e-9);
  assert.ok(Math.abs(ontoBar(13.1, 4) - -1.1) < 1e-9);
  assert.equal(ontoBar(8, 4), 0);
});
