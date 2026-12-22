import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { aimed, createScene, gather, isSceneSettled, stepScene, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";

/** An entity whose `level` follows whichever inputs it listens to. */
const listener = (inputs: Record<string, { min: number; max: number }>): EntityDefinition => ({
  properties: { level: { rest: 0, range: { min: -1, max: 1 } } },
  nodes: {},
  links: Object.keys(inputs).map((input) => ({ from: input, to: "level", scale: 1 })),
  exposes: { properties: ["level"], events: {}, parameters: inputs },
});
const O = { x: 0, y: 0 };
const ZERO_ONE = { min: 0, max: 1 };

/** Three entities: two hear "weather.thunder", one hears only "chime". Nothing is named in the engine. */
const scene = (inputs: SceneDefinition["inputs"]): SceneDefinition => ({
  inputs,
  entities: {
    storm: { definition: listener({ "weather.thunder": ZERO_ONE }), racks: [], position: O },
    sky: { definition: listener({ "weather.thunder": ZERO_ONE, lean: { min: -1, max: 1 } }), racks: [], position: O },
    bell: { definition: listener({ chime: ZERO_ONE }), racks: [], position: O },
  },
});
const DEFINED = { "weather.thunder": { shape: "moment" }, chime: { shape: "moment" }, lean: { shape: "direction" } } as const;

test("a signal with no selector reaches every entity that listens, and only them", () => {
  const world = createScene(scene(DEFINED), LIBRARY);
  const heard = gather(world, [{ input: "weather.thunder", value: 1 }]);
  assert.deepEqual(heard, { storm: { "weather.thunder": 1 }, sky: { "weather.thunder": 1 }, bell: {} });
});

test("an aimed signal reaches only the entities its selector names, if they listen", () => {
  const world = createScene(scene(DEFINED), LIBRARY);
  const heard = gather(world, [{ input: "weather.thunder", value: 1, to: ["sky", "bell"] }]);
  assert.deepEqual(heard, { storm: {}, sky: { "weather.thunder": 1 }, bell: {} });
  assert.deepEqual(gather(world, aimed({ bell: { chime: 0.5 } })).bell, { chime: 0.5 });
});

test("signals for one input merge by its shape: the larger, or the larger lean", () => {
  const world = createScene(scene(DEFINED), LIBRARY);
  const heard = gather(world, [
    { input: "weather.thunder", value: 0.3 },
    { input: "weather.thunder", value: 0.7, to: ["sky"] },
    { input: "lean", value: 0.4 },
    { input: "lean", value: -0.6 },
  ]);
  assert.equal(heard.storm!["weather.thunder"], 0.3);
  assert.equal(heard.sky!["weather.thunder"], 0.7);
  assert.equal(heard.sky!.lean, -0.6);
});

test("a stepped scene's entities read what was delivered", () => {
  const world = createScene(scene(DEFINED), LIBRARY);
  stepScene(world, [{ input: "chime", value: 1 }], 0.01);
  assert.equal(world.entities.bell!.state.values.level, 1);
  assert.equal(world.entities.storm!.state.values.level, 0);
});

test("an input's shaping is given to every listener alike, and settles", () => {
  const shaped = {
    ...DEFINED,
    "weather.thunder": {
      shape: "moment",
      shaping: { preset: "adsr", trigger: { on: "signal", off: 0 }, attack: { duration: 0.1, curve: "linear" }, decay: { duration: 0.2, curve: "linear" }, sustain: 0, release: { duration: 0.2, curve: "linear" } },
    },
  } as const;
  const world = createScene(scene(shaped as never), LIBRARY);
  stepScene(world, [{ input: "weather.thunder", value: 1 }], 0.05);
  const [storm, sky] = [world.entities.storm!.state.values.level!, world.entities.sky!.state.values.level!];
  assert.ok(storm > 0 && storm < 1, `rising, not the raw 1 (${storm})`);
  assert.equal(sky, storm, "the same for every listener");
  stepScene(world, [], 0.05);
  assert.ok(world.entities.storm!.state.values.level! > storm, "it keeps rising after the signal's step");
  for (let i = 0; i < 40; i++) stepScene(world, [], 0.05);
  assert.equal(world.entities.storm!.state.values.level, 0);
  assert.equal(isSceneSettled(world), true);
});

test("inputs are checked: a known shape, a shaping that builds, and listeners over the shape's range", () => {
  assert.throws(() => createScene(scene({ ...DEFINED, chime: { shape: "pulse" as never } }), LIBRARY), /not one of moment, span, level, direction/);
  assert.throws(() => createScene(scene({ ...DEFINED, chime: { shape: "moment", shaping: { preset: "nope" } } }), LIBRARY), /no preset is called "nope"/);
  assert.throws(() => createScene(scene({ ...DEFINED, lean: { shape: "level" } }), LIBRARY), /"sky" listens to "lean" from -1 to 1, but a level goes from 0 to 1/);
  // An input no definition names is private to its entity: allowed, merged as a level.
  assert.doesNotThrow(() => createScene(scene({}), LIBRARY));
});

test("a signal aimed at what the scene does not have is not heard, and spoils nothing", () => {
  const world = createScene(scene(DEFINED), LIBRARY);
  const quiet = gather(world, []);
  assert.deepEqual(gather(world, [{ input: "chime", value: 1, to: ["nowhere", "toString"] }]), quiet);
});
