// A plain group (one copy, laid out by nothing) is moved, turned and scaled as
// one, and the box it is held by goes round what it holds, wherever it is.
import assert from "node:assert/strict";
import test from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, layout, sizeOfGroup, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";

const group = (path?: ArrangementRoot["path"]): ArrangementRoot => ({
  count: 1,
  steps: [],
  each: { left: { use: "circle", knobs: { size: 60 }, path: { x: -90 } }, right: { use: "circle", knobs: { size: 60 }, path: { x: 70, y: 30 } } },
  ...(path === undefined ? {} : { path }),
});
const placesIn = (root: ArrangementRoot) => {
  const definition: EntityDefinition = { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { group: root } };
  const expanded = expandRepeats(definition, LIBRARY);
  const places = layout(expanded, {}, LIBRARY);
  return Object.entries(expanded.components!).filter(([, use]) => use.kind === "form").map(([name]) => places[name]!);
};
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("a group's place, turn and scale carry all it holds", () => {
  const [left, right] = placesIn(group({ x: 10, y: 20, angle: 90, scale: 2 }));
  near(left!.x, 10);
  near(left!.y, 20 - 180);
  near(right!.x, 10 - 60);
  near(right!.y, 20 + 140);
  for (const place of [left!, right!]) {
    near(place.angle, 90);
    near(place.scale, 2);
  }
});

test("a group's box is round all it holds, in its own frame", () => {
  const still = sizeOfGroup(group(), LIBRARY)!;
  near(still.x - still.w / 2, -150);
  near(still.x + still.w / 2, 130);
  near(still.y - still.h / 2, -60);
  near(still.y + still.h / 2, 90);
  assert.deepEqual(sizeOfGroup(group({ x: 10, y: 20, angle: 90, scale: 2 }), LIBRARY), still);
});
