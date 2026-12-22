// A scene's root and the effects on it (docs/effects-plan.md): what a root
// may be, its knobs as properties, and which effects are drawn. The pixels
// are checked in a browser; here nothing is sent to a GPU.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedValues, replaceEntity, stepScene, withProperty, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { DRAWN, effectsNow } from "../web/render/effects.ts";
import { KALEIDOSCOPE } from "../web/scenes/kaleidoscope.ts";
import { changed } from "../web/ui/lanes.ts";

const at = { x: 0, y: 0 };
const PLAIN: EntityDefinition = { components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const ROOT: EntityDefinition = {
  effects: { mirror: { kind: "kaleidoscope", properties: { folds: { rest: 8 } } } },
  properties: {}, nodes: {}, links: [{ from: "level", to: "mirror.angle", scale: 90 }],
  exposes: { properties: [], events: {}, parameters: { level: { min: 0, max: 1 } } },
};
const scene = (root: EntityDefinition = ROOT, more: Partial<SceneDefinition> = {}): SceneDefinition =>
  ({ root: "whole", entities: { a: { definition: PLAIN, racks: [], position: at }, whole: { definition: root, racks: [], position: at } }, ...more });

test("an effect's knobs are properties of the root, at their rests, and a link moves them", () => {
  const world = createScene(scene(), LIBRARY);
  assert.equal(world.root, "whole");
  stepScene(world, [], 1 / 120);
  const live = world.entities.whole!;
  assert.equal(live.state.values["mirror.folds"], 8, "as its use says");
  assert.equal(live.state.values["mirror.zoom"], 1, "as its kind says");
  stepScene(world, [{ input: "level", value: 0.5, to: ["whole"] }], 1 / 120);
  assert.equal(live.state.values["mirror.angle"], 45);
});

test("a root is an entity of the scene, one, with no shapes and no parent; only it has effects", () => {
  const made = (definition: SceneDefinition) => () => createScene(definition, LIBRARY);
  assert.throws(made(scene(ROOT, { root: "nobody" })), /root "nobody" is not one of its entities/);
  assert.throws(made(scene({ ...ROOT, components: PLAIN.components! })), /has no components/);
  assert.throws(made(scene(ROOT, { root: undefined as unknown as string })), /only a scene's root can have/);
  const placed = (extra: object): SceneDefinition => ({ root: "whole", entities: { a: { definition: PLAIN, racks: [], position: at }, whole: { definition: ROOT, racks: [], position: at, ...extra } } });
  assert.throws(made(placed({ parent: "a" })), /belongs to nothing/);
  assert.throws(made(placed({ repeat: { layout: "ring", count: 3, radius: 50 } })), /a scene has one/);
  const world = createScene(scene(), LIBRARY);
  assert.throws(() => replaceEntity(world, "a", { definition: { ...PLAIN, effects: ROOT.effects! } }), /only a scene's root/);
  assert.throws(() => replaceEntity(world, "whole", { definition: { ...ROOT, components: PLAIN.components! } }), /has no components/);
});

test("an effect names a kind the library has, and knobs its kind has", () => {
  assert.throws(() => createScene(scene({ ...ROOT, links: [], effects: { mirror: { kind: "sepia" } } }), LIBRARY), /no effect kind is called "sepia"/);
  assert.throws(() => createScene(scene({ ...ROOT, effects: { mirror: { kind: "kaleidoscope", properties: { shine: { rest: 1 } } } } }), LIBRARY), /has no property "shine"/);
});

test("an effect's knob is edited where it is written", () => {
  const edited = withProperty(ROOT, "mirror.folds", { rest: 12 });
  assert.deepEqual(edited.effects!.mirror!.properties!.folds, { rest: 12 });
  assert.deepEqual(edited.properties, {});
  assert.ok(changed(edited, ROOT, ["mirror.folds"]));
  assert.ok(!changed(edited, ROOT, ["mirror.angle"]));
});

test("every effect kind is drawn, and has a mix; one mixed to 0 is not done", () => {
  assert.deepEqual(Object.keys(DRAWN).sort(), Object.keys(LIBRARY.effects!).sort());
  for (const [name, kind] of Object.entries(LIBRARY.effects!)) assert.ok(kind.properties.mix !== undefined, `${name} has a mix`);
  const world = createScene(scene(), LIBRARY);
  stepScene(world, [], 1 / 120);
  const live = world.entities.whole!;
  const values = exposedValues(live.entity, live.state);
  const now = effectsNow(live.definition, values, at, LIBRARY);
  assert.deepEqual(now.map((effect) => [effect.kind, effect.values.folds]), [["kaleidoscope", 8]]);
  assert.deepEqual(effectsNow(live.definition, { ...values, "mirror.mix": 0 }, at, LIBRARY), []);
});

test("the kaleidoscope scene: a hold turns it faster, a tap draws it nearer", () => {
  const run = (input: string | undefined) => {
    const world = createScene(KALEIDOSCOPE, LIBRARY);
    let zoom = 0;
    for (let i = 0; i < 120; i++) {
      stepScene(world, input === undefined ? [] : [{ input, value: 1, to: ["petals", "scene"] }], 1 / 120);
      zoom = Math.max(zoom, world.entities.scene!.state.values["mirror.zoom"]!);
    }
    return { angle: world.entities.scene!.state.values["mirror.angle"]!, zoom };
  };
  const still = run(undefined);
  assert.ok(run("note").angle > still.angle + 5);
  assert.ok(run("hit").zoom > still.zoom + 0.2);
});
