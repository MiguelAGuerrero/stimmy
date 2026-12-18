import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { assignRacks, replaceEntity, moveEntity, createScene, instantiate, isSceneSettled, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { SCENE } from "../web/scene.ts";
import { RING } from "../web/entities/ring.ts";

/** Taps at the listed steps, 0.01 s each. */
/** The scene's origin. */
const O = { x: 0, y: 0 };

const tapsAt = (steps: number[]) => (i: number) => ({ tap: steps.includes(i) ? 1 : 0 });
const BAR = tapsAt([0, 50, 100, 150]);

test("the page's scene is plain data: it survives a JSON round trip unchanged", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SCENE)), SCENE);
});

test("an entity stepped in a scene runs exactly as it does alone", () => {
  const world = createScene(SCENE, LIBRARY);
  const alone = instantiate(CIRCLE, SCENE.entities.circle.racks, LIBRARY);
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
      left: { definition: CIRCLE, racks: ["excitement"], position: O },
      right: { definition: CIRCLE, racks: ["excitement"], position: O },
    },
  };
  const world = createScene(two, LIBRARY);
  const heard: string[] = [];
  for (let i = 0; i < 200; i++) {
    for (const event of stepScene(world, { left: BAR(i) }, 0.01).events) heard.push(`${event.entity} ${event.name}`);
  }
  assert.equal(world.entities.left!.state.nodes.mood!.group!.phase, "excited");
  assert.equal(world.entities.right!.state.nodes.mood!.group!.phase, "calm");
  assert.ok(heard.includes("left excited"));
  assert.ok(!heard.some((e) => e.startsWith("right")));
});

test("the order entities are listed in does not change what they do", () => {
  const a = createScene({ entities: { x: { definition: CIRCLE, racks: [], position: O }, y: { definition: CIRCLE, racks: ["excitement"], position: O } } }, LIBRARY);
  const b = createScene({ entities: { y: { definition: CIRCLE, racks: ["excitement"], position: O }, x: { definition: CIRCLE, racks: [], position: O } } }, LIBRARY);
  for (let i = 0; i < 200; i++) {
    stepScene(a, { x: BAR(i), y: BAR(i) }, 0.01);
    stepScene(b, { x: BAR(i), y: BAR(i) }, 0.01);
  }
  assert.deepEqual(a.entities.x!.state, b.entities.x!.state);
  assert.deepEqual(a.entities.y!.state, b.entities.y!.state);
});

test("changing an entity's racks while it runs keeps what did not change", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, { circle: BAR(i) }, 0.01);
  assert.equal(world.entities.circle!.state.nodes.mood!.group!.phase, "excited");
  const live = assignRacks(world, "circle", ["excitement"]);
  assert.equal(world.entities.circle, live);
  assert.ok(!("breath" in live.state.nodes));
  stepScene(world, {}, 0.01);
  assert.equal(live.state.nodes.mood!.group!.phase, "excited");
  assert.throws(() => assignRacks(world, "square", []), /no entity "square"/);
});

test("a scene rests when every entity rests", () => {
  const world = createScene({ entities: { circle: { definition: CIRCLE, racks: ["excitement"], position: O } } }, LIBRARY);
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.equal(isSceneSettled(world), false);
  // A tap's age is counted for up to 10 s (the rhythm reads the last four), so rest comes after that.
  for (let i = 0; i < 1200; i++) stepScene(world, {}, 0.01);
  assert.equal(isSceneSettled(world), true);
  assignRacks(world, "circle", ["breathing", "excitement"]);
  stepScene(world, {}, 0.01);
  assert.equal(isSceneSettled(world), false, "breathing never rests");
});

test("editing an entity's definition while it runs keeps its other memory", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, { circle: BAR(i) }, 0.01);
  const before = world.entities.circle!;
  const bigger = { ...before.definition, properties: { ...before.definition.properties, radius: { rest: 100, range: { min: 20, max: 160 } } } };
  const after = replaceEntity(world, "circle", { definition: bigger });
  assert.deepEqual(after.racks, before.racks);
  assert.equal(after.state.nodes.mood!.group!.phase, "excited", "the mood carries on");
  for (let i = 0; i < 400; i++) stepScene(world, {}, 0.01);
  assignRacks(world, "circle", []);
  for (let i = 0; i < 400; i++) stepScene(world, {}, 0.01);
  assert.equal(world.entities.circle!.state.values.radius, 100, "rests at the new rest");
});

test("an entity's label is kept through a rebuild and a move", () => {
  const world = createScene(SCENE, LIBRARY);
  assert.equal(world.entities.small!.label, "small circle");
  assert.equal(world.entities.circle!.label, undefined, "no label: the editor uses its name");
  replaceEntity(world, "small", { racks: [] });
  moveEntity(world, "small", { x: 0, y: -120 });
  assert.equal(world.entities.small!.label, "small circle");
});

test("the circle declares its inputs, and an input may not share a node's name", () => {
  const circle = instantiate(CIRCLE, [], LIBRARY);
  assert.deepEqual(Object.keys(circle.exposes.inputs ?? {}), ["loudness", "charge", "tap", "press"]);
  const clash = { ...CIRCLE, exposes: { ...CIRCLE.exposes, inputs: { taps: { min: 0, max: 1 } } } };
  assert.throws(() => instantiate(clash, [], LIBRARY), /the input "taps" is also a node/);
});

// ---------------------------------------------------------------- routes

const ringed = (routes: SceneDefinition["routes"], extra: Partial<SceneDefinition> = {}): SceneDefinition => ({
  entities: { circle: { definition: CIRCLE, racks: ["excitement"], position: O }, ...extra.entities },
  templates: { ring: { definition: RING, racks: [], position: O, size: 2, life: 1 } },
  routes,
});

test("a spawn route wakes a template instance with the event's values; it first steps on the next step", () => {
  const world = createScene(ringed([{ from: "circle", on: "tap", spawn: "ring" }]), LIBRARY);
  const result = stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.equal(result.routed.length, 1);
  const ring = world.templates.ring!.pool.instances[0]!;
  const radius = world.entities.circle!.state.values.radius!;
  assert.deepEqual(ring.start, { from: radius }, "the radius at the end of the tap's step");
  assert.equal(ring.state.values.alpha, 0, "not yet stepped");
  stepScene(world, {}, 0.01);
  assert.ok(ring.state.values.alpha! > 0.9);
  assert.ok(Math.abs(ring.state.values.radius! - radius) < 5, "it starts from there (and has grown one step)");
});

test("a template instance announces ended when its life is up, and routes can listen for it", () => {
  const world = createScene(ringed([
    { from: "circle", on: "tap", spawn: "ring" },
    { from: "ring", on: "ended", give: { to: "circle", input: "tap", value: 1 } },
  ]), LIBRARY);
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  const ended: number[] = [];
  let taps = 0;
  for (let i = 1; i < 250; i++) {
    const { events } = stepScene(world, {}, 0.01);
    for (const event of events) {
      if (event.name === "ended") ended.push(i);
      if (event.name === "tap" && event.entity === "circle") taps++;
    }
  }
  assert.deepEqual(ended.length, 2, "the first ring ends, and so does the one its ending causes");
  assert.ok(Math.abs(ended[0]! * 0.01 - 1.01) < 0.015, `the first ends a second after it first steps, at step ${ended[0]}`);
  assert.equal(taps, 2, "each ending taps the circle on the next step, which spawns another ring");
});

test("a give route gives an input for one step, the next, with a carried value", () => {
  const world = createScene(ringed([{ from: "circle", on: "tap", give: { to: "other", input: "loudness", value: "from" } }], {
    entities: { other: { definition: CIRCLE, racks: [], position: O } },
  }), LIBRARY);
  const first = stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.deepEqual(first.routed.map((r) => ("value" in r ? r.value : -1)), [world.entities.circle!.state.values.radius]);
  assert.equal(world.entities.other!.state.values.radius, 80, "not this step");
  assert.equal(isSceneSettled(world), false, "an input is waiting");
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.ok(world.entities.other!.state.values.radius! > 80, "given on the next step");
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  stepScene(world, {}, 0.01);
  assert.equal(world.entities.other!.state.values.radius, 80, "and only for that step");
});

test("routes are checked against the scene when it is made", () => {
  const bad = (route: object, pattern: RegExp) => assert.throws(() => createScene(ringed([route as never]), LIBRARY), pattern);
  bad({ from: "square", on: "tap", spawn: "ring" }, /"square", which is not an entity or template/);
  bad({ from: "circle", on: "swipe", spawn: "ring" }, /never announces "swipe"/);
  bad({ from: "circle", on: "tap", spawn: "spark" }, /"spark", which is not a template/);
  bad({ from: "circle", on: "tap", give: { to: "nobody", input: "tap", value: 1 } }, /"nobody", which is not an entity/);
  bad({ from: "circle", on: "tap", give: { to: "circle", input: "volume", value: 1 } }, /gives "volume", which "circle" does not take/);
  // An event a rack announces is allowed even while that rack is not assigned.
  createScene({ ...ringed([{ from: "circle", on: "excited tap", spawn: "ring" }]), entities: { circle: { definition: CIRCLE, racks: [], position: O } } }, LIBRARY);
});

test("a scene with a live instance is not at rest", () => {
  const world = createScene(ringed([{ from: "circle", on: "tap", spawn: "ring" }]), LIBRARY);
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  for (let i = 0; i < 50; i++) stepScene(world, {}, 0.01);
  assert.equal(isSceneSettled(world), false);
});

// ---------------------------------------------------------------- positions

test("an entity is placed relative to its parent, and its children move with it", () => {
  const world = createScene({
    entities: {
      big: { definition: CIRCLE, racks: [], position: { x: 100, y: -50 } },
      small: { definition: CIRCLE, racks: [], position: { x: 30, y: 0 }, parent: "big" },
      smaller: { definition: CIRCLE, racks: [], position: { x: 0, y: 10 }, parent: "small" },
    },
  }, LIBRARY);
  assert.deepEqual(world.placed, { big: { x: 100, y: -50 }, small: { x: 130, y: -50 }, smaller: { x: 130, y: -40 } });
  moveEntity(world, "big", { x: 0, y: 0 });
  assert.deepEqual(world.placed.smaller, { x: 30, y: 10 });
});

test("a parent must be an entity, and no entity may be its own ancestor", () => {
  const at = (parent?: string) => ({ definition: CIRCLE, racks: [], position: O, ...(parent ? { parent } : {}) });
  assert.throws(() => createScene({ entities: { a: at("nobody") } }, LIBRARY), /"a" belongs to "nobody", which is not an entity/);
  assert.throws(() => createScene({ entities: { a: at("b"), b: at("a") } }, LIBRARY), /its own ancestor/);
});

test("a spawned instance is placed relative to the entity that spawned it, and follows it", () => {
  const world = createScene({
    entities: { circle: { definition: CIRCLE, racks: [], position: { x: -40, y: 20 } } },
    templates: { ring: { definition: RING, racks: [], position: { x: 5, y: 0 }, size: 1, life: 1 } },
    routes: [{ from: "circle", on: "tap", spawn: "ring" }],
  }, LIBRARY);
  stepScene(world, { circle: { tap: 1 } }, 0.01);
  assert.deepEqual(world.templates.ring!.parents, ["circle"]);
  assert.deepEqual(world.templates.ring!.placed[0], { x: -35, y: 20 });
  moveEntity(world, "circle", { x: 0, y: 0 });
  assert.deepEqual(world.templates.ring!.placed[0], { x: 5, y: 0 });
});

test("the small circle pulses when the circle becomes excited, and knows it only through that route", () => {
  const world = createScene(SCENE, LIBRARY);
  const small = () => world.entities.small!.state.values.radius!;
  const rest = SCENE.entities.small.definition.properties.radius.rest;
  // Four steady taps on the circle alone: the small one is never touched.
  let excitedAt: number | undefined;
  let pulsed = 0;
  for (let i = 0; i < 300; i++) {
    const { events, routed } = stepScene(world, { circle: BAR(i) }, 0.01);
    if (events.some((e) => e.entity === "circle" && e.name === "excited")) excitedAt = i;
    if (routed.some((r) => "value" in r && r.route.give.to === "small")) assert.equal(excitedAt, i);
    // Breathing alone moves it by 6.4 px at most; the pulse by 28 more.
    pulsed = Math.max(pulsed, small() - rest);
  }
  assert.ok(excitedAt !== undefined, "the circle became excited");
  assert.ok(pulsed > 15, `the small circle pulsed (${pulsed.toFixed(1)} px)`);
  // Without the route, the same taps leave it breathing only.
  const quiet = createScene({ ...SCENE, routes: SCENE.routes.filter((r) => !("give" in r)) }, LIBRARY);
  let most = 0;
  for (let i = 0; i < 300; i++) {
    stepScene(quiet, { circle: BAR(i) }, 0.01);
    most = Math.max(most, quiet.entities.small!.state.values.radius! - rest);
  }
  assert.ok(most < 7, `breathing only (${most.toFixed(1)} px)`);
});
