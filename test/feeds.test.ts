import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, isSceneSettled, replaceEntity, stepScene, type EntityDefinition, type Feeds } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";

// A lamp: its brightness follows its energy. It hears no tap itself.
const TAP_PULSES: Feeds = {
  about: "a tap pulses its energy",
  nodes: { tap: { preset: "gate", input: "hit" }, pulse: { expression: "pulse", in: { beat: "tap.on" } } },
  gives: { energy: "pulse.amount" },
};
const LAMP: EntityDefinition = {
  properties: { brightness: { rest: 0 } },
  nodes: {},
  links: [{ from: "energy", to: "brightness", scale: 10 }],
  feeds: TAP_PULSES,
  exposes: { properties: ["brightness"], events: {}, parameters: { energy: { min: 0, max: 1, about: "how lively it is" } } },
};
const INPUTS = { hit: { shape: "moment" as const } };
const DT = 1 / 120;

function brightness(scene: ReturnType<typeof createScene>, name = "lamp"): number {
  return scene.entities[name]!.state.values.brightness!;
}

test("a tap reaches a parameter through the entity's feeds", () => {
  const scene = createScene({ inputs: INPUTS, entities: { lamp: { definition: LAMP, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  assert.deepEqual(scene.entities.lamp!.hears, ["energy", "hit"]);
  stepScene(scene, [{ input: "hit", value: 1 }], DT);
  for (let i = 0; i < 6; i++) stepScene(scene, [{ input: "hit", value: 1 }], DT);
  assert.ok(brightness(scene) > 9, `the pulse rises: ${brightness(scene)}`);
  for (let i = 0; i < 120; i++) stepScene(scene, [], DT);
  assert.ok(brightness(scene) < 0.01, "and falls back");
  assert.ok(isSceneSettled(scene));
});

test("a signal for the parameter itself merges with what the feeds give", () => {
  const scene = createScene({ inputs: INPUTS, entities: { lamp: { definition: LAMP, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  stepScene(scene, [{ input: "energy", value: 0.3 }], DT);
  assert.ok(Math.abs(brightness(scene) - 3) < 1e-9);
});

test("a placement replaces its definition's feeds, or removes them", () => {
  const holdGlows: Feeds = { nodes: { held: { op: "multiply", a: "note", b: 0.5 } }, gives: { energy: "held" } };
  const scene = createScene(
    {
      inputs: { ...INPUTS, note: { shape: "span" } },
      entities: {
        lamp: { definition: LAMP, racks: [], position: { x: 0, y: 0 }, feeds: holdGlows },
        dark: { definition: LAMP, racks: [], position: { x: 0, y: 0 }, feeds: null },
      },
    },
    LIBRARY,
  );
  assert.deepEqual(scene.entities.lamp!.hears, ["energy", "note"]);
  assert.deepEqual(scene.entities.dark!.hears, ["energy"]);
  stepScene(scene, [{ input: "note", value: 1 }, { input: "hit", value: 1 }], DT);
  assert.equal(brightness(scene), 5);
  assert.equal(brightness(scene, "dark"), 0);
});

test("each entity's feeds keep their own memory, and carry it through a rebuild", () => {
  const scene = createScene({ inputs: INPUTS, entities: { a: { definition: LAMP, racks: [], position: { x: 0, y: 0 } }, b: { definition: LAMP, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  stepScene(scene, [{ input: "hit", value: 1, to: ["a"] }], DT);
  stepScene(scene, [], DT);
  const before = brightness(scene, "a");
  assert.ok(before > 0 && brightness(scene, "b") === 0);
  replaceEntity(scene, "a", { definition: { ...LAMP, links: [{ from: "energy", to: "brightness", scale: 20 }] } });
  stepScene(scene, [], DT);
  assert.ok(brightness(scene, "a") > before * 2 - 1e-9, "the pulse goes on where it was, at the new scale");
});

test("a route may give an input the feeds hear, and not one nothing hears", () => {
  const drum: EntityDefinition = {
    properties: {},
    nodes: { struck: { preset: "gate", input: "go" } },
    links: [],
    exposes: { properties: [], events: { beat: { when: "struck.on" } }, parameters: { go: { min: 0, max: 1 } } },
  };
  const entities = { drum: { definition: drum, racks: [], position: { x: 0, y: 0 } }, lamp: { definition: LAMP, racks: [], position: { x: 0, y: 0 } } };
  const scene = createScene({ inputs: INPUTS, entities, routes: [{ from: "drum", on: "beat", give: { to: "lamp", input: "hit", value: 1 } }] }, LIBRARY);
  stepScene(scene, [{ input: "go", value: 1, to: ["drum"] }], DT);
  for (let i = 0; i < 6; i++) stepScene(scene, [], DT);
  assert.ok(brightness(scene) > 1, "the drum's beat pulses the lamp");
  assert.throws(
    () => createScene({ inputs: INPUTS, entities, routes: [{ from: "drum", on: "beat", give: { to: "lamp", input: "note", value: 1 } }] }, LIBRARY),
    /gives "note", which "lamp" does not take/,
  );
});

test("feeds are checked: they give parameters the entity has, from their own nodes", () => {
  const make = (feeds: Feeds) => () => createScene({ inputs: INPUTS, entities: { lamp: { definition: { ...LAMP, feeds }, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  assert.throws(make({ nodes: { x: { op: "multiply", a: "hit", b: 1 } }, gives: { heat: "x" } }), /give "heat", which is not one of its parameters/);
  assert.throws(make({ nodes: {}, gives: { energy: "x" } }), /from "x", which is not one of their nodes/);
});
