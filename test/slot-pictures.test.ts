// The Slots view's two pictures (web/ui/slot-pictures.ts), and a slot's value as a formula (src/scene/given.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, givenEach, type Across, type ArrangementRoot, type EntityDefinition, type Spot } from "../src/scene/index.ts";
import type { Heard } from "../web/ui/reach.ts";
import { draggedTo, motionShape, pointsOn, typedLook, withCall } from "../web/ui/slot-pictures.ts";
import { eachGiven, typedGiven } from "../web/ui/slots.ts";

const TAP: Heard = { input: "hit", label: "tap", shape: "moment" };
const made = (root: object): EntityDefinition => expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: root as ArrangementRoot } } as unknown as EntityDefinition, LIBRARY);
const row = (more: object = {}) => made({ count: 4, steps: [{ use: "row", knobs: { width: 240, height: 200 } }], each: { d: { use: "rectangle", fit: "fill" } }, ...more });
const spots: readonly Spot[] = [0, 1, 2, 3].map((i) => ({ x: i * 10, y: 0 })) as unknown as Spot[];
const curve = (...at: readonly (readonly [number, number])[]): Across => ({ along: "order", points: at.map(([a, value]) => ({ at: a, value })) }) as Across;
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-6, `${a} is not ${b}`));

test("a formula gives each slot its own value, held to what the value may be", () => {
  near(eachGiven("height", "0.4 + 0.6 * position", spots), [0.4, 0.55, 0.7, 0.85]);
  near(givenEach("index", spots, { min: 0, max: 1 }), [0, 1, 1, 1]);
});

test("a group whose slots take a formula is laid out by it", () => {
  const talls = (definition: EntityDefinition) => JSON.stringify(definition.components);
  assert.notEqual(talls(row({ gives: { height: "0.4 + 0.6 * position" } })), talls(row()));
  assert.throws(() => row({ gives: { height: "0.4 + nothing(position)" } }));
});

test("a formula is typed in the units shown, and one that cannot be worked out is refused with why", () => {
  const typed = typedGiven("height", "40 + 60 * position", spots);
  assert.ok("given" in typed);
  near(eachGiven("height", typed.given, spots), [0.4, 0.55, 0.7, 0.85]);
  for (const wrong of ["40 + elsewhere", "40 + foo(position)", "40 +"]) assert.ok("refused" in typedGiven("height", wrong, spots), wrong);
});

test("each point of a curve is a handle on the slot nearest it, none on the same slot", () => {
  const at = [0, 1 / 3, 2 / 3, 1];
  assert.deepEqual(pointsOn(curve([0, 0.2], [1, 1]), at).map(({ slot, point }) => [slot, point]), [[0, 0], [3, 1]]);
  const held = pointsOn(curve([0, 0], [0.3, 1], [0.35, 0], [1, 1]), at).map(({ slot }) => slot);
  assert.equal(new Set(held).size, held.length);
});

test("dragged, a number is set, a formula moves by its own number, and a curve by its point", () => {
  assert.equal(draggedTo("height", 1, undefined, 1, 0.5), 0.5);
  assert.equal(draggedTo("height", 1, undefined, 1, -3), 0);
  near(eachGiven("height", draggedTo("height", "0.4 + 0.4 * position", undefined, 0.6, 0.5), spots), [0.3, 0.4, 0.5, 0.6]);
  const moved = draggedTo("height", curve([0, 0.2], [1, 1]), 0, 0.2, 0.6) as Across;
  assert.deepEqual(moved.points.map(({ value }) => value), [0.6, 1]);
});

test("a motion typed in a formula is taken out of it, with its amount", () => {
  const { rest, motions } = typedLook("height", "40 + 60 * swell(tap)");
  assert.equal(Number(rest), 40);
  assert.deepEqual(motions, [{ call: "swell(tap)", amount: 0.6 }]);
  assert.deepEqual(typedLook("height", "40 + 60 * position"), { rest: "40 + 60 * position", motions: [] });
  assert.throws(() => typedLook("height", "40 + 60 * position * swell(tap)"), /one amount/);
});

test("a motion typed is linked to what the slots hold, by its amount, and what cannot be is refused", () => {
  const { definition, racks, input } = withCall({ definition: row(), racks: [] }, "g", "height", "swell(tap)", 0.6, LIBRARY);
  assert.equal(input, "hit");
  assert.equal(racks.length, 1);
  const use = definition.racks![racks[0]!]!;
  assert.ok((use as { moves: readonly { scale: number }[] }).moves.every(({ scale }) => scale === 0.6));
  assert.notEqual(definition.arrangements!.g!.reach?.hit, undefined);
  assert.throws(() => withCall({ definition: row(), racks: [] }, "g", "height", "foo(position)", 0.6, LIBRARY), /foo/);
});

test("a motion is drawn as it answers a tap: farthest 1, and settled by the end", () => {
  const { definition, racks } = withCall({ definition: row(), racks: [] }, "g", "height", "pulse(tap)", 1, LIBRARY);
  const shape = motionShape(definition.racks![racks[0]!] as never, TAP, LIBRARY)!;
  assert.equal(Math.max(...shape.map(Math.abs)), 1);
  assert.ok(Math.abs(shape.at(-1)!) < 0.05);
});
