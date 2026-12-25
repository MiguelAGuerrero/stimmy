// A session: several scenes, each melting into the next.
import assert from "node:assert/strict";
import { test } from "node:test";
import { due, goesOn, JOURNEY, LINGERS, placeFrom, settled, STAYS } from "../web/session.ts";
import { BUILT_IN, SCENES } from "../web/scenes/index.ts";
import { sounds } from "../web/scenes/heard.ts";

test("every built-in scene is in the journey, once, and all but the circle have a voice", () => {
  assert.deepEqual([...JOURNEY].sort(), Object.keys(BUILT_IN).sort());
  assert.equal(new Set(JOURNEY).size, JOURNEY.length);
  for (const name of JOURNEY) if (name !== "circle") assert.ok(sounds(SCENES[name]?.scene), name);
});

test("a scene gives way after its time, and not while it is touched or soon after", () => {
  assert.equal(due(STAYS - 1, { shown: 0, touched: undefined, down: false }), false);
  assert.equal(due(STAYS, { shown: 0, touched: undefined, down: false }), true);
  assert.equal(due(STAYS, { shown: 0, touched: 5, down: false }), true);
  assert.equal(due(STAYS + 5, { shown: 0, touched: STAYS - 1, down: false }), false);
  assert.equal(due(STAYS + LINGERS, { shown: 0, touched: STAYS, down: false }), true);
  assert.equal(due(1000, { shown: 0, touched: 5, down: true }), false);
});

test("the journey goes round, both ways", () => {
  assert.equal(placeFrom(JOURNEY.length - 1, 1), 0);
  assert.equal(placeFrom(0, -1), JOURNEY.length - 1);
});

test("a swipe let go past a third of the way, or thrown, goes on; a short one, or one thrown back, does not", () => {
  assert.equal(goesOn(0.4, 0), true);
  assert.equal(goesOn(0.1, 0), false);
  assert.equal(goesOn(0.12, 0.002), true);
  assert.equal(goesOn(0.5, -0.002), false);
});

test("what is let go comes to rest without swinging, alike however the time is cut", () => {
  let it = { at: 0.3, speed: 0 };
  for (let i = 0; i < 60; i++) {
    const next = settled(it.at, it.speed, 1, 13, 1 / 60);
    assert.ok(next.at >= it.at && next.at <= 1);
    it = next;
  }
  assert.ok(it.at > 0.998);
  const whole = settled(0.3, 0, 1, 13, 1);
  assert.ok(Math.abs(whole.at - it.at) < 1e-9);
});
