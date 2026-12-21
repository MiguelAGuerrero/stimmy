// A behaviour played straight by a scene's input (docs/mockups/links.html):
// the entity hears that input once the behaviour is assigned, and not before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";

const DT = 1 / 120;

const definition: EntityDefinition = {
  properties: {},
  components: { disc: { kind: "disc" }, dot: { kind: "disc" } },
  exposes: { properties: [], events: {} },
  nodes: {},
  links: [],
  racks: {
    grow: { behaviour: "follows", on: "disc", in: { value: "build-up" }, moves: [{ to: "disc.radius", scale: 40 }, { to: "dot.radius", scale: 10 }] },
    beat: { behaviour: "pulse", on: "disc", in: { beat: "hit" }, moves: [{ to: "disc.radius", scale: 20 }] },
  },
};
const scene = (racks: string[]): SceneDefinition => ({
  inputs: { "build-up": { shape: "level" }, hit: { shape: "moment" } },
  entities: { e: { definition, racks, position: { x: 0, y: 0 } } },
});

test("a behaviour hears the scene input it is played by, once assigned", () => {
  const off = createScene(scene([]), LIBRARY);
  assert.ok(!off.entities.e!.hears.includes("build-up"));
  const on = createScene(scene(["grow", "beat"]), LIBRARY);
  assert.ok(on.entities.e!.hears.includes("build-up"));
  assert.ok(on.entities.e!.hears.includes("hit"));
});

test("an input followed moves every property the one motion moves", () => {
  const world = createScene(scene(["grow"]), LIBRARY);
  const rest = world.entities.e!.state.values["disc.radius"]!;
  const dot = world.entities.e!.state.values["dot.radius"]!;
  stepScene(world, [{ input: "build-up", value: 0.5 }], DT);
  stepScene(world, [{ input: "build-up", value: 0.5 }], DT);
  assert.equal(+(world.entities.e!.state.values["disc.radius"]! - rest).toFixed(3), 20);
  assert.equal(+(world.entities.e!.state.values["dot.radius"]! - dot).toFixed(3), 5);
});

test("a beat played into a pulse lifts the disc", () => {
  const world = createScene(scene(["beat"]), LIBRARY);
  const rest = world.entities.e!.state.values["disc.radius"]!;
  stepScene(world, [{ input: "hit", value: 1 }], DT);
  for (let i = 0; i < 6; i++) stepScene(world, [], DT);
  assert.ok(world.entities.e!.state.values["disc.radius"]! > rest + 5);
});
