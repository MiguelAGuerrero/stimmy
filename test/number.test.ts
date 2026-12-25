// The number control's maths (web/ui/number.ts): where a value sits on its track, and back.

import { test } from "node:test";
import assert from "node:assert/strict";
import { amountScale, arrowStep, counted, decimalsFor, fallbackScale, fineFactor, fromFraction, placeScale, rounded, steady, toFraction } from "../web/ui/number.ts";
import { LIBRARY } from "../src/library/index.ts";

test("a straight track maps a value to its share and back, held to the ends", () => {
  const scale = { min: 20, max: 160 };
  assert.equal(toFraction(90, scale), 0.5);
  assert.equal(fromFraction(0.5, scale), 90);
  assert.equal(toFraction(500, scale), 1);
  assert.equal(toFraction(-3, scale), 0);
  assert.equal(fromFraction(2, scale), 160);
});

test("a log track gives small times room: its middle is the geometric mean", () => {
  const scale = { min: 0.01, max: 10, log: true };
  assert.ok(Math.abs(fromFraction(0.5, scale) - Math.sqrt(0.1)) < 1e-12);
  assert.ok(Math.abs(toFraction(1, scale) - 2 / 3) < 1e-12);
  // A log track with an end at 0 is straight.
  assert.equal(toFraction(5, { min: 0, max: 10, log: true }), 0.5);
});

test("sliding the finger away from the rail makes it finer", () => {
  assert.equal(fineFactor(0), 1);
  assert.equal(fineFactor(60), 0.25);
  assert.equal(fineFactor(120), 0.1);
});

test("a dragged value is rounded to what its track can show", () => {
  assert.equal(decimalsFor({ min: 20, max: 160 }), 1);
  assert.equal(decimalsFor({ min: 0, max: 1 }), 3);
  assert.equal(rounded(80.49731, { min: 20, max: 160 }), 80.5);
  assert.equal(rounded(0.123456, { min: 0, max: 1 }), 0.123);
});

test("a number with no range of its own starts in the middle of its track", () => {
  assert.deepEqual(fallbackScale(0.25), { min: 0, max: 1, loose: true });
  assert.deepEqual(fallbackScale(4.5, 0.1), { min: 0.1, max: 9, loose: true });
  assert.deepEqual(fallbackScale(4.5, 0.1, 20, true), { min: 0.1, max: 20, log: true });
});

test("a count takes whole numbers only, on any track", () => {
  const few = counted({ min: 1, max: 5 }, true);
  assert.equal(decimalsFor(few), 0);
  for (let k = 0; k <= 50; k++) assert.ok(Number.isInteger(rounded(fromFraction(k / 50, few), few)));
  assert.equal(rounded(4.6, few), 5);
  assert.equal(rounded(4.6, counted({ min: 1, max: 5 }, undefined)), 4.6);
});

test("an arrow key moves a count by one at least", () => {
  const next = (value: number, scale: { min: number; max: number; whole?: boolean }) => rounded(fromFraction(toFraction(value, scale) + arrowStep(false, scale), scale), scale);
  assert.equal(next(3, counted({ min: 1, max: 40 }, true)), 4);
  assert.equal(next(300, counted({ min: 0, max: 1000 }, true)), 310);
});

test("what is drawn to a whole number says it is a count", () => {
  for (const [kind, key] of [["polygon", "sides"], ["free", "corners"], ["form", "points"], ["voice", "wave"]] as const) assert.equal(LIBRARY.components![kind]!.properties[key]!.whole, true, `${kind}.${key}`);
  assert.equal(LIBRARY.effects!.kaleidoscope!.properties.folds!.whole, true);
});

test("a place has no ends: its track moves along to wherever it is, never longer, and goes on past its ends", () => {
  assert.deepEqual([placeScale(0).min, placeScale(0).max], [-200, 200]);
  for (const at of [0, 99, 160, 161, 200, -350, 5000]) {
    const scale = placeScale(at);
    assert.ok(scale.max > at && scale.min < at, `${at} has room either side`);
    assert.equal(scale.max - scale.min, 400, "a drag goes as far wherever it is");
    assert.ok(Math.abs(fromFraction(toFraction(at, scale), scale) - at) < 1e-9);
  }
  assert.equal(fromFraction(1.5, placeScale(0)), 400);
  assert.equal(fromFraction(1.5, { min: -200, max: 200 }), 200);
});

test("a number with no top of its own keeps its track from one drag to the next", () => {
  const at = (value: number) => steady("disc.scale", value, fallbackScale(value));
  assert.equal(at(1).max, 2);
  assert.equal(at(1.6).max, 2);
  assert.equal(at(0.4).max, 2);
  // Dragged to its end, there is further to go.
  assert.equal(at(2).max, 4);
  assert.equal(at(1).max, 4);
  // Too small to tell from nothing on it: a track of its size.
  assert.equal(at(0.05).max, 1);
  // One that has its ends keeps to them.
  assert.equal(steady("disc.alpha", 0.5, fallbackScale(0.5, 0, 1)).max, 1);
});

test("dragged to its end again and again, a track grows by as much each time, and an amount's stops", () => {
  let value = 1;
  const tops = Array.from({ length: 6 }, () => (value = steady("grows", value, fallbackScale(value)).max));
  assert.deepEqual(tops, [2, 4, 6, 8, 10, 12]);
  let amount = 24;
  // As a link's row gives it: half as much again as it is now.
  const amounts = Array.from({ length: 8 }, () => (amount = steady("amount", amount, amountScale(Math.max(80, 1.5 * amount), 400)).max));
  assert.deepEqual(amounts, [80, 160, 240, 320, 400, 400, 400, 400]);
  const back = steady("amount", -400, amountScale(600, 400));
  assert.deepEqual([back.min, back.max], [-400, 400]);
  // Typed past it, it is as long as it has to be.
  assert.equal(steady("amount", 900, amountScale(1350, 400)).max, 900);
});
