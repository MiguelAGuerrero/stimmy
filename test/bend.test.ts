// Sounds bent while they play (web/audio/bend.ts): where a voice has got to as
// its speed changes, what a scene bends them by, and what they are then like.
// How they sound is measured in a browser (docs/heard-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { bendOf, createTravel, heardBent, rateOf, STRAIGHT } from "../web/audio/bend.ts";
import { voicesOf } from "../web/audio/voices.ts";
import { MORPH } from "../web/scenes/morph.ts";
import { createScene, stepScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";

const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test("a voice whose speed changes is where its speeds took it, sliding between them", () => {
  const it = createTravel(0.5, 10, 1);
  near(it.gone(11), 1.5);
  assert.equal(it.turn(2, 11, 0.1), 1);
  // Halfway through the slide it goes one and a half times as fast.
  near(it.gone(11.05), 1.5 + 0.05 * 1.25);
  near(it.gone(11.1), 1.5 + 0.1 * 1.5);
  near(it.gone(12.1), 1.5 + 0.15 + 2);
  // Turned again before it has got there, it goes on from the speed it has.
  it.turn(1, 13, 0.1);
  near(it.turn(3, 13.05, 0), 1.5);
  near(it.gone(14.05) - it.gone(13.05), 3);
});

test("turned every frame, it is where a sum of its speeds says", () => {
  const it = createTravel(0, 0, 1);
  let [sum, now] = [0, 0];
  for (let k = 0; k < 60; k++) {
    it.turn(rateOf(k / 5), now, 0.04);
    for (let i = 0; i < 16; i++) sum -= it.gone(now + i / 1000) - it.gone(now + (i + 1) / 1000);
    now += 0.016;
  }
  near(it.gone(now), sum, 1e-6);
  assert.ok(it.gone(now) > now && it.gone(now) < now * 2);
});

test("a scene bends them by its own values, where it is heard, and one with nothing for it does not", () => {
  const scene = createScene(MORPH, LIBRARY);
  for (let k = 0; k < 120; k++) stepScene(scene, [{ input: "pinching", value: 1, to: ["shape"] }, { input: "pinch", value: k / 240, to: ["shape"] }, { input: "twist", value: -k / 400, to: ["shape"] }], 1 / 120);
  const bend = bendOf(scene, () => true);
  assert.ok(bend.pitch > 5 && bend.bright > 0.4 && bend.rough < -0.2, JSON.stringify(bend));
  assert.deepEqual(bendOf(scene, () => false), STRAIGHT);
  assert.ok(!voicesOf(scene.entities.shape!.definition, scene).includes("tape"), "it is no voice");
});

test("bent, a sound is higher by its octaves and as loud as it was; straight, it is itself", () => {
  const heard = { loud: 0.7, high: 0.4, rough: 0.2 };
  assert.deepEqual(heardBent(heard, STRAIGHT), heard);
  near(heardBent(heard, { ...STRAIGHT, pitch: 12 }).high, 0.4 + Math.log(2) / Math.log(100));
  assert.ok(heardBent(heard, { ...STRAIGHT, rough: 1 }).rough > 0.4);
  assert.equal(heardBent({ loud: 0, high: 0, rough: 0 }, { pitch: 12, bright: 1, rough: 1 }).high, 0);
});
