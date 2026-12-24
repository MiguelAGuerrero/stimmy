// A session: several scenes, each melting into the next.
import assert from "node:assert/strict";
import { test } from "node:test";
import { due, flicked, JOURNEY, LINGERS, placeFrom, STAYS } from "../web/session.ts";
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

test("a flick goes on or back; a drag, a stroke up and a tap do not", () => {
  assert.equal(flicked(-120, 10, 180), 1);
  assert.equal(flicked(120, 10, 180), -1);
  assert.equal(flicked(-120, 10, 900), undefined);
  assert.equal(flicked(-80, 70, 180), undefined);
  assert.equal(flicked(-8, 0, 80), undefined);
});
