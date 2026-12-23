import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { assignRacks, replaceEntity, moveEntity, createScene, instantiate, isSceneSettled, stepScene, type EntityDefinition, type SceneDefinition, aimed, layout } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { SCENE } from "../web/scene.ts";
import { PAIR } from "./small.ts";
import { RING } from "../web/entities/ring.ts";

/** The scene's origin. */
const O = { x: 0, y: 0 };

/** Hits at the listed steps, 0.01 s each. */
const tapsAt = (steps: number[]) => (i: number) => ({ hit: steps.includes(i) ? 1 : 0 });
const BAR = tapsAt([0, 50, 100, 150]);

test("the page's scene is plain data: it survives a JSON round trip unchanged", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SCENE)), SCENE);
});

test("an entity stepped in a scene runs exactly as it does alone", () => {
  // Without its feeds, so the scene gives it exactly what it is given alone.
  const world = createScene({ ...SCENE, entities: { ...SCENE.entities, circle: { ...SCENE.entities.circle, feeds: null } } }, LIBRARY);
  const alone = instantiate(CIRCLE, SCENE.entities.circle.racks, LIBRARY);
  const state = createState(alone.patch);
  const beats = (i: number) => ({ beat: BAR(i).hit });
  for (let i = 0; i < 400; i++) {
    stepScene(world, aimed({ circle: beats(i) }), 0.01);
    step(alone.patch, state, beats(i), 0.01);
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
    for (const event of stepScene(world, aimed({ left: BAR(i) }), 0.01).events) heard.push(`${event.entity} ${event.name}`);
  }
  assert.equal(world.entities.left!.state.nodes["excitement.amount"]!.group!.phase, "excited");
  assert.equal(world.entities.right!.state.nodes["excitement.amount"]!.group!.phase, "calm");
  assert.ok(heard.includes("left excited"));
  assert.ok(!heard.some((e) => e.startsWith("right")));
});

test("the order entities are listed in does not change what they do", () => {
  const a = createScene({ entities: { x: { definition: CIRCLE, racks: [], position: O }, y: { definition: CIRCLE, racks: ["excitement"], position: O } } }, LIBRARY);
  const b = createScene({ entities: { y: { definition: CIRCLE, racks: ["excitement"], position: O }, x: { definition: CIRCLE, racks: [], position: O } } }, LIBRARY);
  for (let i = 0; i < 200; i++) {
    stepScene(a, aimed({ x: BAR(i), y: BAR(i) }), 0.01);
    stepScene(b, aimed({ x: BAR(i), y: BAR(i) }), 0.01);
  }
  assert.deepEqual(a.entities.x!.state, b.entities.x!.state);
  assert.deepEqual(a.entities.y!.state, b.entities.y!.state);
});

test("changing an entity's racks while it runs keeps what did not change", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, aimed({ circle: BAR(i) }), 0.01);
  assert.equal(world.entities.circle!.state.nodes["excitement.amount"]!.group!.phase, "excited");
  const live = assignRacks(world, "circle", ["excitement"]);
  assert.equal(world.entities.circle, live);
  assert.ok(!("breathing.amount" in live.state.nodes));
  stepScene(world, aimed({}), 0.01);
  assert.equal(live.state.nodes["excitement.amount"]!.group!.phase, "excited");
  assert.throws(() => assignRacks(world, "square", []), /no entity "square"/);
});

test("a scene rests when every entity rests", () => {
  const world = createScene({ entities: { circle: { definition: CIRCLE, racks: ["excitement"], position: O } } }, LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.equal(isSceneSettled(world), false);
  // A hit's age is counted for up to 10 s (the rhythm reads the last four), so rest comes after that.
  for (let i = 0; i < 1200; i++) stepScene(world, aimed({}), 0.01);
  assert.equal(isSceneSettled(world), true);
  assignRacks(world, "circle", ["breathing", "excitement"]);
  stepScene(world, aimed({}), 0.01);
  assert.equal(isSceneSettled(world), false, "breathing never rests");
});

test("editing an entity's definition while it runs keeps its other memory", () => {
  const world = createScene(SCENE, LIBRARY);
  for (let i = 0; i < 200; i++) stepScene(world, aimed({ circle: BAR(i) }), 0.01);
  const before = world.entities.circle!;
  const bigger = { ...before.definition, properties: { ...before.definition.properties, radius: { rest: 100, range: { min: 20, max: 160 } } } };
  const after = replaceEntity(world, "circle", { definition: bigger });
  assert.deepEqual(after.racks, before.racks);
  assert.equal(after.state.nodes["excitement.amount"]!.group!.phase, "excited", "the mood carries on");
  for (let i = 0; i < 400; i++) stepScene(world, aimed({}), 0.01);
  assignRacks(world, "circle", []);
  for (let i = 0; i < 400; i++) stepScene(world, aimed({}), 0.01);
  assert.equal(world.entities.circle!.state.values.radius, 100, "rests at the new rest");
});

test("an entity's label is kept through a rebuild and a move", () => {
  const world = createScene(PAIR, LIBRARY);
  assert.equal(world.entities.small!.label, "small circle");
  assert.equal(world.entities.circle!.label, undefined, "no label: the editor uses its name");
  replaceEntity(world, "small", { racks: [] });
  moveEntity(world, "small", { x: 0, y: -120 });
  assert.equal(world.entities.small!.label, "small circle");
});

test("the circle has no inputs of its own, and an input may not share a node's name", () => {
  const circle = instantiate(CIRCLE, [], LIBRARY);
  assert.equal(circle.exposes.parameters, undefined);
  const clash = { ...CIRCLE, exposes: { ...CIRCLE.exposes, parameters: { beatGate: { min: 0, max: 1 } } } };
  assert.throws(() => instantiate(clash, [], LIBRARY), /the input "beatGate" is also a node/);
});

// ---------------------------------------------------------------- routes

/** A circle with an input of its own, "swell", 0 to 1, that its size follows. */
const TAKES: EntityDefinition = { ...CIRCLE, links: [{ from: "swell", to: "disc.radius", scale: 40 }], exposes: { ...CIRCLE.exposes, parameters: { swell: { min: 0, max: 1 } } } };

/** A ring that takes only where it starts, so the circle's plain "hit" (carrying "from") can spawn it. */
const PLAIN_RING: EntityDefinition = { ...RING, exposes: { ...RING.exposes, parameters: { from: RING.exposes.parameters.from, wake: RING.exposes.parameters.wake } } };

const ringed = (routes: SceneDefinition["routes"], extra: Partial<SceneDefinition> = {}): SceneDefinition => ({
  entities: { circle: { definition: CIRCLE, racks: ["excitement"], position: O }, ...extra.entities },
  templates: { ring: { definition: PLAIN_RING, racks: [], position: O, size: 2, life: 1 }, ...extra.templates },
  routes,
});

test("a spawn route wakes a template instance with the event's values; it first steps on the next step", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", spawn: "ring" }]), LIBRARY);
  const result = stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.equal(result.routed.length, 1);
  const ring = world.templates.ring!.pool.instances[0]!;
  const radius = world.entities.circle!.state.values["disc.radius"]!;
  assert.deepEqual(ring.start, { from: radius }, "the radius at the end of the hit's step");
  assert.equal(ring.state.values["ring.alpha"], 0, "not yet stepped");
  stepScene(world, aimed({}), 0.01);
  assert.ok(ring.state.values["ring.alpha"]! > 0.9);
  assert.ok(Math.abs(ring.state.values["ring.radius"]! - radius) < 5, "it starts from there (and has grown one step)");
});

test("a template instance announces ended when its life is up, and routes can listen for it", () => {
  const world = createScene(ringed([
    { from: "circle", on: "hit", spawn: "ring" },
    { from: "ring", on: "ended", give: { to: "circle", input: "hit", value: 1 } },
  ]), LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  const ended: number[] = [];
  let hits = 0;
  for (let i = 1; i < 250; i++) {
    const { events } = stepScene(world, aimed({}), 0.01);
    for (const event of events) {
      if (event.name === "ended") ended.push(i);
      if (event.name === "hit" && event.entity === "circle") hits++;
    }
  }
  assert.deepEqual(ended.length, 2, "the first ring ends, and so does the one its ending causes");
  assert.ok(Math.abs(ended[0]! * 0.01 - 1.01) < 0.015, `the first ends a second after it first steps, at step ${ended[0]}`);
  assert.equal(hits, 2, "each ending hits the circle on the next step, which spawns another ring");
});

test("a give route gives an input for one step, the next, with a carried value", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", give: { to: "other", input: "swell", value: "from" } }], {
    entities: { other: { definition: TAKES, racks: [], position: O } },
  }), LIBRARY);
  const first = stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  // The radius it carries (about 90) is held to "swell"'s range, 0 to 1 (review finding 29.7).
  assert.deepEqual(first.routed.map((r) => (r.kind === "give" ? r.value : -1)), [1]);
  assert.deepEqual(world.pending, [{ input: "swell", value: 1, to: ["other"] }]);
  assert.equal(world.entities.other!.state.values["disc.radius"], 80, "not this step");
  assert.equal(isSceneSettled(world), false, "an input is waiting");
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.ok(world.entities.other!.state.values["disc.radius"]! > 80, "given on the next step");
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  stepScene(world, aimed({}), 0.01);
  assert.equal(world.entities.other!.state.values["disc.radius"], 80, "and only for that step");
});

test("routes are checked against the scene when it is made", () => {
  const bad = (route: object, pattern: RegExp) => assert.throws(() => createScene(ringed([route as never]), LIBRARY), pattern);
  bad({ from: "square", on: "hit", spawn: "ring" }, /"square", which is not an entity or template/);
  bad({ from: "circle", on: "swipe", spawn: "ring" }, /never announces "swipe"/);
  bad({ from: "circle", on: "hit", spawn: "spark" }, /"spark", which is not a template/);
  bad({ from: "circle", on: "hit", give: { to: "nobody", input: "hit", value: 1 } }, /"nobody", which is not an entity/);
  bad({ from: "circle", on: "hit", give: { to: "circle", input: "volume", value: 1 } }, /gives "volume", which "circle" does not take/);
  // An event a rack announces is allowed even while that rack is not assigned.
  createScene({ ...ringed([{ from: "circle", on: "excited hit", spawn: "ring" }]), entities: { circle: { definition: CIRCLE, racks: [], position: O } } }, LIBRARY);
});

test("a scene with a live instance is not at rest", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", spawn: "ring" }]), LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  for (let i = 0; i < 50; i++) stepScene(world, aimed({}), 0.01);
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
    templates: { ring: { definition: PLAIN_RING, racks: [], position: { x: 5, y: 0 }, size: 1, life: 1 } },
    routes: [{ from: "circle", on: "hit", spawn: "ring" }],
  }, LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.deepEqual(world.templates.ring!.parents, ["circle"]);
  assert.deepEqual(world.templates.ring!.placed[0], { x: -35, y: 20 });
  moveEntity(world, "circle", { x: 0, y: 0 });
  assert.deepEqual(world.templates.ring!.placed[0], { x: 5, y: 0 });
});

test("the small circle pulses when the circle becomes excited, and knows it only through that route", () => {
  const world = createScene(PAIR, LIBRARY);
  const small = () => world.entities.small!.state.values["disc.radius"]!;
  const rest = PAIR.entities.small.definition.components.disc.properties.radius.rest;
  // Four steady hits on the circle alone: the small one is never touched.
  let excitedAt: number | undefined;
  let pulsed = 0;
  for (let i = 0; i < 300; i++) {
    const { events, routed } = stepScene(world, aimed({ circle: BAR(i) }), 0.01);
    if (events.some((e) => e.entity === "circle" && e.name === "excited")) excitedAt = i;
    if (routed.some((r) => "value" in r && r.route.give.to === "small")) assert.equal(excitedAt, i);
    // Breathing alone moves it by 2.9 px at most; the pulse by up to 12.6 more.
    pulsed = Math.max(pulsed, small() - rest);
  }
  assert.ok(excitedAt !== undefined, "the circle became excited");
  assert.ok(pulsed > 6, `the small circle pulsed (${pulsed.toFixed(1)} px)`);
  // Without the route, the same hits leave it breathing only.
  const quiet = createScene({ ...PAIR, routes: PAIR.routes.filter((r) => !("give" in r)) }, LIBRARY);
  let most = 0;
  for (let i = 0; i < 300; i++) {
    stepScene(quiet, aimed({ circle: BAR(i) }), 0.01);
    most = Math.max(most, quiet.entities.small!.state.values["disc.radius"]! - rest);
  }
  assert.ok(most < 3.5, `breathing only (${most.toFixed(1)} px)`);
});

// ---------------------------------------------------------------- the engine's checks and semantics (review findings 29, 30)

/** A ring that announces "tick" on every step it is stepped. */
const TICKING: EntityDefinition = { ...PLAIN_RING, nodes: { ...PLAIN_RING.nodes, on: { op: "constant", value: 1 } }, exposes: { ...PLAIN_RING.exposes, events: { tick: { when: "on" } } } };

test("an instance's events on its last step are heard (29.1)", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", spawn: "ring" }], { templates: { ring: { definition: TICKING, racks: [], position: O, size: 1, life: 1 } } }), LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  let ticks = 0;
  let stepped = 0;
  const ring = world.templates.ring!;
  for (let i = 0; i < 150; i++) {
    if (ring.pool.instances[0]!.age < ring.pool.lifetime) stepped++;
    const { events } = stepScene(world, aimed({}), 0.01);
    ticks += events.filter((e) => e.name === "tick").length;
    if (events.some((e) => e.name === "ended")) assert.ok(events.some((e) => e.name === "tick"), "it ticks on the step it ends");
  }
  assert.ok(stepped >= 100);
  assert.equal(ticks, stepped, "one tick for every step it was stepped, the last included");
});

test("an instance cut short by a spawn announces ended on the next step; one that never stepped does not (29.2)", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", spawn: "ring" }], { templates: { ring: { definition: PLAIN_RING, racks: [], position: O, size: 1, life: 1 } } }), LIBRARY);
  const spawnedAt: number[] = [];
  const endedAt: number[] = [];
  for (let i = 0; i < 400; i++) {
    const { events, routed } = stepScene(world, aimed({ circle: { hit: i % 30 === 0 && i < 300 ? 1 : 0 } }), 0.01);
    if (routed.some((r) => r.kind === "spawn")) spawnedAt.push(i);
    if (events.some((e) => e.name === "ended")) endedAt.push(i);
  }
  assert.equal(spawnedAt.length, 10);
  assert.equal(endedAt.length, 10, "every life ends: nine cut short, and the last when its life is up");
  assert.deepEqual(endedAt.slice(0, 9), spawnedAt.slice(1).map((i) => i + 1), "a cut life ends on the step after the spawn that cut it");
  assert.deepEqual(world.cut, []);

  // Two spawns on one step into a pool of one: the first life never steps, so only the second ends.
  const twice = createScene(ringed([
    { from: "circle", on: "hit", spawn: "ring" },
    { from: "circle", on: "hit", spawn: "ring" },
  ], { templates: { ring: { definition: PLAIN_RING, racks: [], position: O, size: 1, life: 1 } } }), LIBRARY);
  let ended = 0;
  for (let i = 0; i < 200; i++) ended += stepScene(twice, aimed({ circle: { hit: i === 0 ? 1 : 0 } }), 0.01).events.filter((e) => e.name === "ended").length;
  assert.equal(ended, 1);
});

test("a negative given value is given as it is, not floored at 0 (29.3)", () => {
  const bipolar: EntityDefinition = { ...CIRCLE, exposes: { ...CIRCLE.exposes, parameters: { mod: { min: -1, max: 1 } } } };
  const world = createScene(ringed([{ from: "circle", on: "hit", give: { to: "other", input: "mod", value: -0.5 } }], {
    entities: { other: { definition: bipolar, racks: [], position: O } },
  }), LIBRARY);
  const { routed } = stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.deepEqual(routed.map((r) => (r.kind === "give" ? r.value : NaN)), [-0.5]);
  assert.deepEqual(world.pending, [{ input: "mod", value: -0.5, to: ["other"] }]);
});

test("a route's action, carried value, spawned inputs and given number are checked (29.4, 29.5, 29.7)", () => {
  const bad = (route: object, pattern: RegExp) => assert.throws(() => createScene(ringed([route as never]), LIBRARY), pattern);
  bad({ from: "circle", on: "hit" }, /must do one thing/);
  bad({ from: "circle", on: "hit", spawn: "ring", give: { to: "circle", input: "hit", value: 1 } }, /must do one thing/);
  bad({ from: "circle", on: "hit", give: { to: "circle", input: "note", value: "frm" } }, /gives "frm", which "hit" does not carry/);
  bad({ from: "circle", on: "beat", spawn: "ring" }, /spawns "ring", which takes "from", but "beat" does not carry it/);
  const taking = ringed([{ from: "circle", on: "hit", give: { to: "other", input: "swell", value: 2 } }], { entities: { other: { definition: TAKES, racks: [], position: O } } });
  assert.throws(() => createScene(taking, LIBRARY), /gives 2, outside "swell"'s range 0 to 1/);
  // The page's ring takes its colour too: a plain hit does not carry it.
  assert.throws(() => createScene({ ...ringed([{ from: "circle", on: "hit", spawn: "ring" }]), templates: { ring: { definition: RING, racks: [], position: O, size: 1, life: 1 } } }, LIBRARY), /takes "l"/);
});

test("a new definition is checked against the routes that name the entity, and refused whole (29.6)", () => {
  const world = createScene(PAIR, LIBRARY);
  const small = world.entities.small!;
  // With nothing that reads a tap, it does not hear one.
  const deaf: EntityDefinition = { components: small.definition.components!, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {}, parameters: { note: { min: 0, max: 1 } } } };
  assert.throws(() => replaceEntity(world, "small", { definition: deaf }), /gives "hit", which "small" does not take/);
  assert.equal(world.entities.small, small, "unchanged");
  const circle = world.entities.circle!;
  assert.throws(() => replaceEntity(world, "circle", { definition: { ...circle.definition, racks: {} } }), /never announces "excited hit"/);
  assert.equal(world.entities.circle, circle);
  // Changing only which racks are assigned is never refused: routes are checked against every rack offered.
  assignRacks(world, "circle", []);
});

test("positions are checked when the scene is made and on every move (30.4)", () => {
  const at = (position: unknown) => ({ definition: CIRCLE, racks: [], position: position as { x: number; y: number } });
  assert.throws(() => createScene({ entities: { a: at(undefined) } }, LIBRARY), /"a" has no position/);
  assert.throws(() => createScene({ entities: { a: at({ x: NaN, y: 0 }) } }, LIBRARY), /"a" is at \(NaN, 0\)/);
  assert.throws(() => createScene({ ...ringed([]), templates: { ring: { definition: PLAIN_RING, racks: [], position: undefined as never, size: 1, life: 1 } } }, LIBRARY), /"ring" has no position/);
  const world = createScene({ entities: { a: at(O) } }, LIBRARY);
  assert.throws(() => moveEntity(world, "a", { x: 0, y: Infinity }), /"a" is at \(0, Infinity\)/);
  assert.deepEqual(world.placed.a, O, "not moved");
});

test("a template may not announce ended itself, and a name clash is reported as one (29.15, 29.19)", () => {
  const ending: EntityDefinition = { ...TICKING, exposes: { ...TICKING.exposes, events: { ended: { when: "on" } } } };
  assert.throws(() => createScene(ringed([], { templates: { ring: { definition: ending, racks: [], position: O, size: 1, life: 1 } } }), LIBRARY), /the template "ring" announces "ended" itself/);
  const clash = { ...ringed([{ from: "circle", on: "ended", spawn: "circle" }]), templates: { circle: { definition: PLAIN_RING, racks: [], position: O, size: 1, life: 1 } } };
  assert.throws(() => createScene(clash, LIBRARY), /"circle" is both an entity and a template/);
});

test("a cycle is reported against an entity in it (30.6)", () => {
  const at = (parent: string) => ({ definition: CIRCLE, racks: [], position: O, parent });
  assert.throws(() => createScene({ entities: { a: at("b"), b: at("c"), c: at("b") } }, LIBRARY), /"b" is its own ancestor \(reached from "a"\)/);
});

test("an instance spawned by an instance is its sibling: placed at the spawner's parent (30.5)", () => {
  // A spawn on "ended" needs "from", which ended does not carry; so chain through a template that takes nothing.
  const bare: EntityDefinition = { ...PLAIN_RING, exposes: { ...PLAIN_RING.exposes, parameters: {} } };
  const chained = createScene({
    entities: { circle: { definition: CIRCLE, racks: [], position: { x: 10, y: 0 } } },
    templates: {
      ring: { definition: PLAIN_RING, racks: [], position: { x: 0, y: 5 }, size: 1, life: 0.05 },
      spark: { definition: bare, racks: [], position: { x: 0, y: 7 }, size: 1, life: 1 },
    },
    routes: [
      { from: "circle", on: "hit", spawn: "ring" },
      { from: "ring", on: "ended", spawn: "spark" },
    ],
  }, LIBRARY);
  stepScene(chained, aimed({ circle: { hit: 1 } }), 0.01);
  for (let i = 0; i < 10; i++) stepScene(chained, aimed({}), 0.01);
  assert.deepEqual(chained.templates.spark!.parents, ["circle"], "the ring's parent, not the ring");
  assert.deepEqual(chained.templates.spark!.placed[0], { x: 10, y: 7 });
});

test("positions are worked out again only when something moves or is spawned (30.7)", () => {
  const world = createScene(ringed([{ from: "circle", on: "hit", spawn: "ring" }]), LIBRARY);
  const before = world.placed.circle;
  for (let i = 0; i < 5; i++) stepScene(world, aimed({}), 0.01);
  assert.equal(world.placed.circle, before, "not placed again");
  stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
  assert.deepEqual(world.templates.ring!.placed[0], O);
  moveEntity(world, "circle", { x: 3, y: 4 });
  assert.deepEqual(world.templates.ring!.placed[0], { x: 3, y: 4 }, "the ring follows its moved parent");
});

test("the page's scene, read back from JSON, steps exactly as it does (29.18)", () => {
  const a = createScene(SCENE, LIBRARY);
  const b = createScene(JSON.parse(JSON.stringify(SCENE)) as SceneDefinition, LIBRARY);
  for (let i = 0; i < 400; i++) {
    const x = stepScene(a, aimed({ circle: BAR(i) }), 0.01);
    const y = stepScene(b, aimed({ circle: BAR(i) }), 0.01);
    assert.deepEqual(y.events, x.events);
  }
  assert.deepEqual(b.entities.circle!.state, a.entities.circle!.state);
  assert.deepEqual(b.templates.ring!.pool.instances.map((i) => i.state), a.templates.ring!.pool.instances.map((i) => i.state));
});

test("the circle's halo, a ring nested at the disc's edge, shows with a tap and keeps 24 px outside it", () => {
  const world = createScene(SCENE, LIBRARY);
  const values = () => world.entities.circle!.state.values;
  assert.equal(values()["halo.alpha"], 0, "unseen at rest");
  let most = 0;
  for (let i = 0; i < 60; i++) {
    stepScene(world, aimed({ circle: i === 0 ? { hit: 1 } : {} }), 1 / 120);
    most = Math.max(most, values()["halo.alpha"]!);
    const at = layout(world.entities.circle!.definition, values(), LIBRARY);
    assert.ok(Math.abs(at.halo!.reach - at.disc!.reach - 24) < 1e-9, `step ${i}`);
    assert.equal(values()["halo.radius"], 24, "its own value is how far beyond the edge");
  }
  assert.ok(most > 0.3, `a tap shows it (${most.toFixed(2)})`);
});

/** A circle that spawns on a hit, carrying where from and a level it hears; and a ring that takes both, and is told when it is cleared. */
const LEADS: EntityDefinition = { ...TAKES, nodes: { ...TAKES.nodes, level: { op: "add", a: "swell", b: 0 } }, exposes: { ...TAKES.exposes, events: { ...TAKES.exposes.events, hit: { ...CIRCLE.exposes.events.hit, carry: { ...CIRCLE.exposes.events.hit.carry, kept: "level", now: "level" } }, full: { when: "level" } } } };
const LED: EntityDefinition = { ...PLAIN_RING, nodes: { ...PLAIN_RING.nodes, "is kept": { op: "add", a: "kept", b: 0 }, "is now": { op: "add", a: "now", b: 0 }, told: { op: "add", a: "cleared", b: 0 } }, exposes: { ...PLAIN_RING.exposes, parameters: { ...PLAIN_RING.exposes.parameters, kept: { min: 0, max: 1 }, now: { min: 0, max: 1 }, cleared: { min: 0, max: 1 } } } };
const leading = (routes: SceneDefinition["routes"]): SceneDefinition => ({
  entities: { circle: { definition: LEADS, racks: [], position: O }, other: { definition: LEADS, racks: [], position: O } },
  templates: { ring: { definition: LED, racks: [], position: O, size: 4, life: 1 } },
  routes,
});
const spawns = ["circle", "other"].map((from) => ({ from, on: "hit", spawn: "ring", follows: ["now"] }));

test("a spawned instance keeps what it was given, and has what it follows as its own spawner has it now, a step late", () => {
  const world = createScene(leading(spawns), LIBRARY);
  stepScene(world, aimed({ circle: { hit: 1, swell: 0.25 }, other: { hit: 1, swell: 0.5 } }), 0.01);
  const rings = world.templates.ring!.pool.instances;
  const has = (i: number) => ["is kept", "is now"].map((node) => rings[i]!.state.nodes[node]!.output);
  stepScene(world, aimed({ circle: { swell: 0.75 }, other: { swell: 0.5 } }), 0.01);
  assert.deepEqual([has(0), has(1)], [[0.25, 0.25], [0.5, 0.5]], "first as it was thrown");
  stepScene(world, aimed({ circle: { swell: 1 }, other: { swell: 0 } }), 0.01);
  assert.deepEqual([has(0), has(1)], [[0.25, 0.75], [0.5, 0.5]], "no entity is read within a step");
  stepScene(world, aimed({}), 0.01);
  assert.deepEqual([has(0), has(1)], [[0.25, 1], [0.5, 0]]);
});

test("a clear route ends what its entity spawned, over a while or at once, each told so and saying it ended", () => {
  for (const over of [0.1, undefined]) {
    const world = createScene(leading([...spawns, { from: "circle", on: "full", clear: "ring", ...(over === undefined ? {} : { over }) }]), LIBRARY);
    stepScene(world, aimed({ circle: { hit: 1 }, other: { hit: 1 } }), 0.01);
    for (let i = 0; i < 10; i++) stepScene(world, aimed({}), 0.01);
    const rings = world.templates.ring!.pool.instances;
    const { routed } = stepScene(world, aimed({ circle: { swell: 1 } }), 0.01);
    assert.deepEqual(routed.map((r) => (r.kind === "clear" ? r.count : -1)), [1], "the other's is its own");
    let steps = 0;
    let ended = 0;
    while (ended === 0 && steps < 50) {
      steps++;
      ended += stepScene(world, aimed({}), 0.01).events.filter((e) => e.name === "ended").length;
      assert.equal(rings[0]!.state.nodes.told!.output, 1);
      assert.equal(rings[1]!.state.nodes.told!.output, 0);
    }
    assert.ok(over === undefined ? steps === 1 : steps === 10 || steps === 11, `${steps} steps`);
    // The next to be woken there starts afresh.
    stepScene(world, aimed({ circle: { hit: 1 } }), 0.01);
    stepScene(world, aimed({}), 0.01);
    assert.ok(rings.filter((ring) => ring.age < 1).every((ring) => ring.state.nodes.told!.output === 0));
  }
});

test("follows and clear are checked as the scene is made", () => {
  const made = (route: object) => () => createScene(leading([route as never]), LIBRARY);
  assert.throws(made({ from: "circle", on: "hit", spawn: "ring", follows: ["swell"] }), /follows "swell", which "hit" does not carry/);
  assert.throws(made({ from: "ring", on: "ended", spawn: "ring", follows: ["now"] }), /only what an entity spawns|does not carry it/);
  assert.throws(made({ from: "circle", on: "full", clear: "circle" }), /not a template/);
  assert.throws(made({ from: "circle", on: "full", clear: "ring", over: -1 }), /0 or more/);
  assert.throws(made({ from: "circle", on: "full", clear: "ring", spawn: "ring" }), /one thing/);
  assert.throws(made({ from: "ring", on: "ended", clear: "ring" }), /only an entity clears/);
});
