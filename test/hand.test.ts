import { test } from "node:test";
import assert from "node:assert/strict";
import { createHand } from "../web/ui/hand.ts";

test("an input is held while any owner holds it", () => {
  const hand = createHand();
  hand.set("circle", "press", "key f", true);
  hand.set("circle", "press", "pointer 1", true);
  hand.set("circle", "press", "key f", false);
  assert.equal(hand.read("circle", "press"), 1, "the finger still holds it");
  hand.set("circle", "press", "pointer 1", false);
  assert.equal(hand.read("circle", "press"), 0);
});

test("a hold that starts and ends between two reads still reads 1 once", () => {
  const hand = createHand();
  hand.set("circle", "tap", "pointer 1", true);
  hand.set("circle", "tap", "pointer 1", false);
  assert.equal(hand.isHeld("circle", "tap"), false);
  assert.equal(hand.read("circle", "tap"), 1);
  assert.equal(hand.read("circle", "tap"), 0);
});

test("entities are held separately, and releaseAll lets go of everything", () => {
  const hand = createHand();
  hand.set("a", "tap", "pointer 1", true);
  assert.equal(hand.read("b", "tap"), 0);
  hand.releaseAll();
  hand.read("a", "tap");
  assert.equal(hand.read("a", "tap"), 0);
});
