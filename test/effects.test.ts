// A scene's root and the effects on it (docs/effects-plan.md): what a root
// may be, its knobs as properties, and which effects are drawn. The pixels
// are checked in a browser; here nothing is sent to a GPU.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedValues, replaceEntity, stepScene, withProperty, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { covering, DRAWN, effectsNow } from "../web/render/effects.ts";
import { KALEIDOSCOPE } from "../web/scenes/kaleidoscope.ts";
import { changed } from "../web/ui/lanes.ts";
import { effectMoved, effectSwitched, withEffect, withoutEffect } from "../web/ui/effect-edits.ts";
import { effectKnobs } from "../web/ui/entity-graph.ts";
import { linksOn, unlink } from "../web/ui/links.ts";
import { blankScene, rooted } from "../web/scenes/mine.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { isSceneSettled } from "../src/scene/index.ts";
import { part, sweep } from "./long.ts";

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
  // A camera is not done to the picture: it is where the scene is seen from (test/view.test.ts).
  assert.deepEqual(Object.keys(DRAWN).sort(), Object.entries(LIBRARY.effects!).filter(([, kind]) => kind.view !== true).map(([name]) => name).sort());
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

test("an effect added to a scene of one's own runs, a hold turning it and a tap zooming it; taken off, nothing is left", () => {
  const blank = blankScene().entities.scene!.definition;
  const first = withEffect(blank, "kaleidoscope");
  const second = withEffect(first.definition, "kaleidoscope");
  assert.deepEqual([first.name, second.name], ["kaleidoscope", "kaleidoscope 2"]);
  const world = createScene(blankScene(), LIBRARY);
  for (let i = 0; i < 3; i++) stepScene(world, [], 1 / 120);
  assert.ok(isSceneSettled(world), "with no effects the page can rest");
  replaceEntity(world, "scene", { definition: second.definition, racks: Object.keys(second.definition.racks!) });
  let zoom = 0;
  for (let i = 0; i < 120; i++) {
    stepScene(world, [{ input: "note", value: 1 }, { input: "hit", value: 1 }], 1 / 120);
    zoom = Math.max(zoom, world.entities.scene!.state.values["kaleidoscope 2.zoom"]!);
  }
  assert.ok(world.entities.scene!.state.values["kaleidoscope.angle"]! > 5);
  assert.ok(zoom > 1.2);
  assert.deepEqual(withoutEffect(withoutEffect(second.definition, "kaleidoscope"), "kaleidoscope 2"), blank);
});

test("an effect is switched off, moved in the order, and its links are ordinary ones, taken off a knob at a time", () => {
  const { definition } = withEffect(withEffect(blankScene().entities.scene!.definition, "kaleidoscope").definition, "kaleidoscope");
  const values = Object.fromEntries(["kaleidoscope", "kaleidoscope 2"].flatMap((name) => Object.entries(LIBRARY.effects!.kaleidoscope!.properties).map(([key, kind]) => [`${name}.${key}`, kind.rest])));
  assert.equal(effectsNow(definition, values, at, LIBRARY).length, 2);
  const off = effectSwitched(definition, "kaleidoscope", false);
  assert.equal(effectsNow(off, values, at, LIBRARY).length, 1);
  assert.deepEqual(effectSwitched(off, "kaleidoscope", true), definition);
  assert.deepEqual(Object.keys(effectMoved(definition, "kaleidoscope", 1).effects!), ["kaleidoscope 2", "kaleidoscope"]);
  assert.deepEqual(Object.keys(effectMoved(definition, "kaleidoscope", -1).effects!), ["kaleidoscope", "kaleidoscope 2"]);
  const angle = (effect: string) => effectKnobs(definition, LIBRARY).find((knob) => knob.property === `${effect}.angle`)!;
  const [turn] = linksOn(definition, Object.keys(definition.racks!), angle("kaleidoscope"));
  const still = unlink(definition, Object.keys(definition.racks!), turn!.rack, angle("kaleidoscope"));
  assert.deepEqual(Object.keys(still.definition.racks!).sort(), ["pulse", "swell", "turn 2"], "one tap and one hold between them, and the other still turns");
});

test("trails fade by the scene's seconds, not by pictures drawn; paused, not at all", () => {
  const { keep } = DRAWN.trails!.kept!;
  const values = { length: 0.4 };
  assert.ok(Math.abs(keep(values, 0.4) - 0.5) < 1e-12, "half in its length");
  assert.ok(Math.abs(keep(values, 1 / 60) - keep(values, 1 / 120) ** 2) < 1e-12);
  assert.equal(keep(values, 0), 1);
});

test("trails and bloom added to a scene of one's own are played by a hold and a tap, and rest after", () => {
  const trails = withEffect(blankScene().entities.scene!.definition, "trails");
  const { definition } = withEffect(trails.definition, "bloom");
  assert.deepEqual(Object.keys(definition.effects!), ["trails", "bloom"]);
  const world = createScene(blankScene(), LIBRARY);
  replaceEntity(world, "scene", { definition, racks: Object.keys(definition.racks!) });
  const most = { "trails.length": 0, "trails.drift": 0, "bloom.amount": 0 };
  for (let i = 0; i < 240; i++) {
    stepScene(world, [{ input: "note", value: 1 }, ...(i < 3 ? [{ input: "hit", value: 1 }] : [])], 1 / 120);
    for (const key of Object.keys(most) as (keyof typeof most)[]) most[key] = Math.max(most[key], world.entities.scene!.state.values[key]!);
  }
  assert.ok(most["trails.length"] > 1 && most["trails.drift"] > 0.5 && most["bloom.amount"] > 0.8, JSON.stringify(most));
  for (let i = 0; i < 120 * 20 && !isSceneSettled(world); i++) stepScene(world, [], 1 / 120);
  assert.ok(isSceneSettled(world), "nothing keeps the page awake but the trails themselves, until they are gone");
});

test("a target is drawn over where it was drawn before, so an effect switched off leaves nothing, and no further back than that", () => {
  const cover = covering(2);
  assert.deepEqual(cover([0, 0, 300, 200]), [0, 0, 300, 200]);
  assert.deepEqual(cover([100, 50, 120, 60]), [0, 0, 300, 200], "the wide picture was drawn last");
  assert.deepEqual(cover([90, 50, 110, 60]), [0, 0, 300, 200], "and may be on the screen's other picture");
  assert.deepEqual(cover([90, 50, 110, 60]), [90, 50, 120, 60], "then only where the last two were");
  assert.deepEqual(cover([90, 50, 110, 60]), [90, 50, 110, 60]);
});

sweep("an effect can be added to every built-in scene, as it is opened", () => {
  for (const [name, { scene }] of part(Object.entries(BUILT_IN))) {
    const opened = rooted(scene);
    const world = createScene(opened, LIBRARY);
    const root = world.entities[world.root!]!.definition;
    const { definition } = withEffect(root, "bloom");
    replaceEntity(world, world.root!, { definition, racks: Object.keys(definition.racks ?? {}) });
    assert.ok(Object.keys(world.entities[world.root!]!.definition.effects!).length > Object.keys(root.effects!).length, name);
  }
});

test("a contour added to a scene of one's own is played by a hold and a tap, and rests after", () => {
  const { definition } = withEffect(blankScene().entities.scene!.definition, "contour");
  const world = createScene(blankScene(), LIBRARY);
  replaceEntity(world, "scene", { definition, racks: Object.keys(definition.racks!) });
  const values = () => world.entities.scene!.state.values;
  const rest = values()["contour.level"] ?? 0.12;
  let slid = 0;
  for (let i = 0; i < 240; i++) {
    stepScene(world, [{ input: "note", value: 1 }, ...(i < 3 ? [{ input: "hit", value: 1 }] : [])], 1 / 120);
    slid = Math.max(slid, values()["contour.slide"]!);
  }
  assert.ok(slid > 0.5 && values()["contour.level"]! < rest - 0.04, JSON.stringify(values()));
  for (let i = 0; i < 120 * 20 && !isSceneSettled(world); i++) stepScene(world, [], 1 / 120);
  assert.ok(isSceneSettled(world));
});
