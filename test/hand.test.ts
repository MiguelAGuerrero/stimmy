import { test } from "node:test";
import assert from "node:assert/strict";
import { createHand, type Hand } from "../web/ui/hand.ts";

const strongest = (hand: Hand, entity: string, input: string) => Math.max(0, ...hand.read(entity, input).map((hold) => hold.value));

test("an input is held while any owner holds it", () => {
  const hand = createHand();
  hand.set("circle", "press", "key f", true);
  hand.set("circle", "press", "pointer 1", true);
  hand.set("circle", "press", "key f", false);
  assert.equal(strongest(hand, "circle", "press"), 1, "the finger still holds it");
  hand.set("circle", "press", "pointer 1", false);
  assert.equal(strongest(hand, "circle", "press"), 0);
});

test("a hold that starts and ends between two reads still reads 1 once", () => {
  const hand = createHand();
  hand.set("circle", "tap", "pointer 1", true);
  hand.set("circle", "tap", "pointer 1", false);
  assert.equal(hand.isHeld("circle", "tap"), false);
  assert.equal(strongest(hand, "circle", "tap"), 1);
  assert.equal(strongest(hand, "circle", "tap"), 0);
});

test("entities are held separately, and releaseAll lets go of everything", () => {
  const hand = createHand();
  hand.set("a", "tap", "pointer 1", true);
  assert.equal(strongest(hand, "b", "tap"), 0);
  hand.releaseAll();
  hand.read("a", "tap");
  assert.equal(strongest(hand, "a", "tap"), 0);
});

test("each owner's hold is read by itself, with where it landed", () => {
  const hand = createHand();
  hand.set("a", "tap", "pointer 1", true, 1, { x: 5, y: -3 });
  hand.set("a", "tap", "pointer 2", true, 0.4);
  hand.set("a", "tap", "pointer 1", false);
  assert.deepEqual(hand.read("a", "tap").sort((a, b) => a.owner.localeCompare(b.owner)), [{ owner: "pointer 1", value: 1, place: { x: 5, y: -3 } }, { owner: "pointer 2", value: 0.4 }]);
  assert.deepEqual(hand.read("a", "tap"), [{ owner: "pointer 2", value: 0.4 }], "the first was let go");
});

test("a peek leaves a tap shorter than a frame for the read after it", () => {
  const hand = createHand();
  hand.set("circle", "hit", "finger", true, 0.5);
  hand.set("circle", "hit", "finger", false);
  assert.deepEqual(hand.read("circle", "hit", true).map((hold) => hold.value), [0.5]);
  assert.deepEqual(hand.read("circle", "hit").map((hold) => hold.value), [0.5]);
  assert.deepEqual(hand.read("circle", "hit"), []);
});
