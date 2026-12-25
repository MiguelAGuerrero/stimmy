// Taps that overlap (web/landings.ts): each is heard as its own.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, gather, type EntityDefinition, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { createLandings } from "../web/landings.ts";
import { DEFAULT_INPUTS, useInputs } from "../web/vocabulary.ts";

const HEARS: EntityDefinition = {
  components: { body: { kind: "disc", properties: { radius: { rest: 40 } } } },
  properties: {},
  nodes: { heard: { op: "add", a: "hit", b: "hitAcross" } },
  links: [],
  exposes: { properties: [], events: {} },
};
const SCENE: SceneDefinition = { entities: { a: { definition: HEARS, position: { x: 0, y: 0 }, racks: [] }, b: { definition: HEARS, position: { x: 200, y: 0 }, racks: [] } }, inputs: DEFAULT_INPUTS };
const tap = (by: string, value = 1, to = "a", across = 0): Signal[] => [{ input: "hit", value, to: [to], by }, { input: "hitAcross", value: across, to: [to], by }];

/** What `name` hears of a tap at each step, and where. */
function heard(steps: readonly (readonly Signal[])[], name = "a", input = "hit") {
  useInputs(DEFAULT_INPUTS);
  const world = createScene(SCENE, LIBRARY);
  const landed = createLandings(world);
  return steps.map((signals) => gather(world, landed(signals))[name]![input] ?? 0);
}

test("one finger's tap is heard as it is", () => {
  assert.deepEqual(heard([[], tap("one"), tap("one"), []]), [0, 1, 1, 0]);
});

test("a second finger landing before the first lifts is heard as another tap, as strong and where it is", () => {
  const steps = [tap("one", 1, "a", -0.9), [...tap("one", 1, "a", -0.9), ...tap("two", 0.4, "a", 0.5)], [...tap("one", 1, "a", -0.9), ...tap("two", 0.4, "a", 0.5)], tap("one", 1, "a", -0.9), []];
  assert.deepEqual(heard(steps), [1, 0, 0.4, 1, 0]);
  assert.deepEqual(heard(steps, "a", "hitAcross"), [-0.9, 0.5, 0.5, -0.9, 0]);
});

test("two that land together are heard one after the other, however short", () => {
  assert.deepEqual(heard([[...tap("one", 0.8), ...tap("two", 0.6)], [], [], []]), [0.8, 0, 0.6, 0]);
});

test("one landing as another lifts is heard, though it is gone the next step", () => {
  assert.deepEqual(heard([tap("one"), tap("two", 0.7), [], []]), [1, 0, 0.7, 0]);
});

test("taps on different things do not touch one another", () => {
  const steps = [tap("one"), [...tap("one"), ...tap("two", 1, "b")], [...tap("one"), ...tap("two", 1, "b")]];
  assert.deepEqual(heard(steps), [1, 1, 1]);
  assert.deepEqual(heard(steps, "b"), [0, 1, 1]);
});

test("each finger is still there for what tells them apart", () => {
  useInputs(DEFAULT_INPUTS);
  const landed = createLandings(createScene(SCENE, LIBRARY));
  landed(tap("one"));
  const now = landed([...tap("one"), ...tap("two")]);
  assert.deepEqual(now.filter(({ input, value }) => input === "hit" && value > 0).map(({ by }) => by), ["one", "two"]);
});
