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

test("a touch that says when it was is read by the first step that comes after it", () => {
  const hand = createHand();
  hand.set("a", "tap", "one", true, 1, undefined, undefined, 1005);
  hand.set("a", "tap", "one", false, undefined, undefined, undefined, 1007);
  assert.equal(hand.isHeld("a", "tap"), false);
  assert.equal(hand.read("a", "tap", true).length, 1, "a peek has it");
  assert.equal(strongest(hand, "a", "tap"), 1, "and one that says nothing of when has all of it");
  hand.set("a", "tap", "one", true, 1, undefined, undefined, 1005);
  assert.equal(hand.isHeld("a", "tap"), true);
  assert.equal(hand.read("a", "tap", false, 1000).length, 0);
  assert.equal(hand.read("a", "tap", false, 1008).length, 1);
  // Let go of without a time, though it is still to be heard: after it.
  hand.set("a", "tap", "one", true, 0.5, undefined, undefined, 1020);
  hand.set("a", "tap", "one", false);
  assert.equal(hand.read("a", "tap", false, 1024)[0]!.value, 0.5);
  assert.equal(hand.read("a", "tap", false, 1032).length, 0);
});

test("what is never read does not pile up, and what is let go of is still heard once", () => {
  const hand = createHand();
  for (let k = 0; k < 500; k++) hand.set("a", "drag", "one", true, 1, undefined, undefined, k);
  hand.releaseAll();
  assert.equal(hand.read("a", "drag").length, 1);
  assert.equal(hand.read("a", "drag").length, 0);
});
