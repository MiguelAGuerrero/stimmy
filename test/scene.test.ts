import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { assignBehaviours, replaceEntity, createScene, instantiate, isSceneSettled, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { SCENE } from "../web/scene.ts";

/** Taps at the listed steps, 0.01 s each. */
const tapsAt = (steps: number[]) => (i: number) => ({ tap: steps.includes(i) ? 1 : 0 });
const BAR = tapsAt([0, 50, 100, 150]);

test("the page's scene is plain data: it survives a JSON round trip unchanged", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SCENE)), SCENE);
});

test("an entity stepped in a scene runs exactly as it does alone", () => {
  const world = createScene(SCENE, LIBRARY);
  const alone = instantiate(CIRCLE, SCENE.entities.circle.behaviours, LIBRARY);
  const state = createState(alone.patch);
  for (let i = 0; i < 400; i++) {
    stepScene(world, { circle: BAR(i) }, 0.01);
    step(alone.patch, state, BAR(i), 0.01);
  }
  assert.deepEqual(world.entities.circle!.state, state);
});

test("each entity steps on its own inputs, and events say which entity announced them", () => {
  const two: SceneDefinition = {
    entities: {
      left: { definition: CIRCLE, behaviours: ["excitement"] },
      right: { definition: CIRCLE, behaviours: ["excitement"] },
    },
  };
  const world = createScene(two, LIBRARY);
  const heard: string[] = [];
  for (let i = 0; i < 200; i++) {
    for (const event of stepScene(world, { left: BAR(i) }, 0.01)) heard.push(`${event.entity} ${event.name}`);
  }
  assert.equal(world.entities.left!.state.nodes.mood!.group!.phase, "excited");
  assert.equal(world.entities.right!.state.nodes.mood!.group!.phase, "calm");
  assert.ok(heard.includes("left excited"));
  assert.ok(!heard.some((e) => e.startsWith("right")));
});

test("the order entities are listed in does not change what they do", () => {
  const a = createScene({ entities: { x: { definition: CIRCLE, behaviours: [] }, y: { definition: CIRCLE, behaviours: ["excitement"] } } }, LIBRARY);
  const b = createScene({ entities: { y: { definition: CIRCLE, behaviours: ["excitement"] }, x: { definition: CIRCLE, behaviours: [] } } }, LIBRARY);
  for (let i = 0; i < 200; i++) {
    stepScene(a, { x: BAR(i), y: BAR(i) }, 0.01);
    stepScene(b, { x: BAR(i), y: BAR(i) }, 0.01);
  }
  assert.deepEqual(a.entities.x!.state, b.entities.x!.state);
  assert.deepEqual(a.entities.y!.state, b.entities.y!.state);
});

test("changing an entity's behaviours while it runs keeps what did not change", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, { circle: BAR(i) }, 0.01);
  assert.equal(world.entities.circle!.state.nodes.mood!.group!.phase, "excited");
  const live = assignBehaviours(world, "circle", ["excitement"]);
  assert.equal(world.entities.circle, live);
  assert.ok(!("breath" in live.state.nodes));
  stepScene(world, {}, 0.01);
  assert.equal(live.state.nodes.mood!.group!.phase, "excited");
  assert.throws(() => assignBehaviours(world, "square", []), /no entity "square"/);
});

test("a scene rests when every entity rests", () => {
  const world = createScene({ entities: { circle: { definition: CIRCLE, behaviours: ["excitement"] } } }, LIBRARY);
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.equal(isSceneSettled(world), false);
  // A tap's age is counted for up to 10 s (the rhythm reads the last four), so rest comes after that.
  for (let i = 0; i < 1200; i++) stepScene(world, {}, 0.01);
  assert.equal(isSceneSettled(world), true);
  assignBehaviours(world, "circle", ["breathing", "excitement"]);
  stepScene(world, {}, 0.01);
  assert.equal(isSceneSettled(world), false, "breathing never rests");
});

test("editing an entity's definition while it runs keeps its other memory", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, { circle: BAR(i) }, 0.01);
  const before = world.entities.circle!;
  const bigger = { ...before.definition, properties: { ...before.definition.properties, radius: { rest: 100, range: { min: 20, max: 160 } } } };
  const after = replaceEntity(world, "circle", { definition: bigger });
  assert.deepEqual(after.behaviours, before.behaviours);
  assert.equal(after.state.nodes.mood!.group!.phase, "excited", "the mood carries on");
  for (let i = 0; i < 400; i++) stepScene(world, {}, 0.01);
  assignBehaviours(world, "circle", []);
  for (let i = 0; i < 400; i++) stepScene(world, {}, 0.01);
  assert.equal(world.entities.circle!.state.values.radius, 100, "rests at the new rest");
});

test("the circle declares its inputs, and an input may not share a node's name", () => {
  const circle = instantiate(CIRCLE, [], LIBRARY);
  assert.deepEqual(Object.keys(circle.exposes.inputs ?? {}), ["loudness", "charge", "tap", "press"]);
  const clash = { ...CIRCLE, exposes: { ...CIRCLE.exposes, inputs: { taps: { min: 0, max: 1 } } } };
  assert.throws(() => instantiate(clash, [], LIBRARY), /the input "taps" is also a node/);
});
