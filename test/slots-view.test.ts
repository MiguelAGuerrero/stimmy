// The Slots view's edits (web/ui/slots.ts), and filling every slot at once (web/ui/compose.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { copyScope, expandRepeats, givenEach, isArrangement, type Across, type Arrangement, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { allAlike, inEverySlot, inRoom, starterRoot, STARTERS } from "../web/ui/compose.ts";
import { copiesOf, playing, type Heard, type Played } from "../web/ui/reach.ts";
import { addedPoint, alongFor, alongOther, curvedPoint, heardAs, motionRule, movedPoint, ruled, VALUES, withExpression, withGiven, withHeard, withMotionOn } from "../web/ui/slots.ts";

const TAP: Heard = { input: "hit", label: "tap", shape: "moment" };
const span = { min: 0, max: 1 };
const made = (root: object): EntityDefinition => expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: root as ArrangementRoot } } as unknown as EntityDefinition, LIBRARY);
const row = (more: object = {}) => made({ count: 6, steps: [{ use: "row", knobs: { width: 240, height: 200 } }], each: { d: { use: "box", fit: "fill" } }, ...more });

test("one thing fills every slot of a starter whose slots are all empty, and the count is still its own", () => {
  const root = starterRoot({ ...STARTERS.find(({ label }) => label === "row")!, count: 3 }) as Arrangement;
  assert.ok(allAlike(root));
  const { root: filled, key } = inEverySlot(root, [], inRoom({ use: "box" }, root, LIBRARY));
  assert.ok(isArrangement(filled));
  assert.deepEqual(Object.keys(filled.each), [key]);
  assert.equal(allAlike(filled as Arrangement), false);
  const { components } = made({ ...filled, count: 12 });
  assert.equal(Object.values(components!).filter(({ kind }) => LIBRARY.components![kind]!.properties.tall !== undefined).length >= 12, true);
});

test("a bar stands on the foot of its room in a row, and by its side in a column", () => {
  const align = (label: string) => (inRoom({ use: "box" }, starterRoot(STARTERS.find((one) => one.label === label)!) as Arrangement, LIBRARY) as { align?: readonly number[] }).align;
  assert.deepEqual(align("row"), [0, 1]);
  assert.deepEqual(align("column"), [-1, 0]);
});

test("a curve's points move between their neighbours, the ends staying at the ends, and one is added where there is room", () => {
  const points = (VALUES.height.start as Across).points;
  assert.equal(movedPoint(points, 0, 0.4, 0.6, span)[0]!.at, 0);
  assert.equal(movedPoint(points, 0, 0.4, 0.6, span)[0]!.value, 0.6);
  const far = movedPoint(points, 1, 2, 3, span)[1]!;
  assert.ok(far.at < 1 && far.value === 1);
  const added = addedPoint(points, 0.25, 0.9, span)!;
  assert.equal(added.index, 1);
  assert.equal(added.points.length, 4);
  assert.equal(curvedPoint(points, 0, "step", span)[0]!.curve, "step");
});

test("a value given at its rest is given no more", () => {
  const curve = VALUES.height.start as Across;
  assert.deepEqual(withGiven(undefined, "height", curve), { height: curve });
  assert.equal(withGiven({ height: curve }, "height", undefined), undefined);
});

test("the readings offered are those that say something of these slots", () => {
  const spots = (layout: object) => copiesOf({ count: 9, steps: [layout], each: {} } as unknown as ArrangementRoot, LIBRARY).map(({ x, y, u }) => ({ x: x!, y: y!, u: u! }));
  assert.equal(alongFor("height", spots({ use: "row", knobs: { width: 200, height: 100 } })).includes("across"), false);
  for (const along of ["across", "down"] as const) assert.ok(alongFor("height", spots({ use: "cells", knobs: { width: 200, height: 200, columns: 3 } })).includes(along));
  for (const value of ["delay", "height", "hue"] as const) assert.ok(alongFor(value, spots({ use: "ring" })).includes("touch"));
});

test("a who and an order made before curves are shown as the curves they come to, and changing one keeps the other", () => {
  const reach = { who: { use: "every other" }, order: { use: "in turn" }, over: 0.8 };
  const definition = row({ reach: { hit: reach } });
  const copies = copiesOf(definition.arrangements!.g!, LIBRARY);
  const spots = copies.map(({ x, y, u }) => ({ x: x!, y: y!, u: u! }));
  assert.deepEqual(givenEach(heardAs(reach, "strength", copies, LIBRARY), spots, VALUES.strength), [1, 0, 1, 0, 1, 0]);
  const waits = givenEach(heardAs(reach, "delay", copies, LIBRARY), spots, VALUES.delay);
  waits.forEach((wait, i) => assert.ok(Math.abs(wait - 0.16 * i) < 1e-6));
  const next = withHeard(definition, "g", "hit", "delay", VALUES.delay.start).arrangements!.g!.reach!.hit!;
  assert.deepEqual([next.who, next.order, next.delay], [reach.who, undefined, VALUES.delay.start]);
  assert.equal(heardAs(undefined, "strength", copies.map((_, i) => copyScope({ x: 0, y: 0 }, i, 6)), LIBRARY), 1);
});

test("motions go by a rule, each kind of slot its own, and are changed in place", () => {
  const start: Played = { definition: row(), racks: [] };
  const all = withMotionOn(start, "g", TAP, "height", undefined, LIBRARY);
  const its = (played: Played) => playing(played.definition, played.racks, "g", "hit", LIBRARY);
  assert.equal(motionRule(its(all)), "all");
  const split = ruled(all, "g", "hit", "every other", LIBRARY);
  assert.equal(motionRule(its(split)), "every other");
  assert.equal(new Set(its(split).map(({ use }) => use.slots)).size, 2);
  assert.equal(motionRule(its(ruled(split, "g", "hit", "all", LIBRARY))), "all");
  const { rack } = its(all)[0]!;
  assert.equal(its(withExpression(all, rack, TAP, "bump") ?? all).length, 1);
  assert.ok(expandRepeats(split.definition, LIBRARY));
});

test("a curve never changed starts afresh along another reading, the most where it is touched; one changed is kept", () => {
  const start = VALUES.height.start;
  const touch = alongOther("height", start, "touch");
  assert.deepEqual(touch.points.map(({ at, value }) => [at, value]), [[0, 1], [1, 0.2]]);
  assert.deepEqual(alongOther("height", touch, "order"), start);
  const own: Across = { along: "order", points: movedPoint(start.points, 1, 0.3, 0.5, span) };
  assert.deepEqual(alongOther("height", own, "touch"), { ...own, along: "touch" });
});

test("the copies of a group nothing places are read where they are", () => {
  const plain = copiesOf({ count: 1, steps: [], each: { a: { use: "star" } } } as ArrangementRoot, LIBRARY);
  assert.equal(plain.length, 1);
  for (const name of ["mandala", "constellation"]) {
    const copies = copiesOf({ use: name } as unknown as ArrangementRoot, LIBRARY);
    assert.ok(copies.length > 0, name);
    for (const { x, y } of copies) assert.ok(Number.isFinite(x) && Number.isFinite(y), name);
  }
});
