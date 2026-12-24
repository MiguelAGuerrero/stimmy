// The scene's camera (web/render/view.ts), what a touch finds to go to
// (web/found.ts), and the motion that goes there (`goesToTouch`).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedValues, layout, stepScene, type EntityDefinition, type Signal } from "../src/scene/index.ts";
import { foundIn } from "../web/found.ts";
import { effectsNow } from "../web/render/effects.ts";
import { turnedBox } from "../web/render/layers.ts";
import { cameraNow, seenAt, seenThrough, unturned } from "../web/render/view.ts";
import { GARDEN } from "../web/scenes/garden.ts";
import { withEffect } from "../web/ui/effect-edits.ts";
import { blankScene } from "../web/scenes/mine.ts";

const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const still = { x: 195, y: 190, scale: 1 };
const MIDDLE = { x: 0, y: 0 };

test("with no camera the scene is seen as it stands", () => {
  assert.deepEqual(seenThrough(still, undefined), { ...still, turn: 0 });
});

test("what the camera is on is in the middle, however near and turned; a touch comes back to where it is", () => {
  const view = seenThrough(still, { x: 148, y: -6, zoom: 1.5, turn: Math.PI / 6 });
  const middle = seenAt(view, { x: 148, y: -6 });
  near(middle.x, 195);
  near(middle.y, 190);
  const place = { x: 40, y: 70 };
  const back = unturned(view, seenAt(view, place));
  near((back.x - view.x) / view.scale, place.x);
  near((back.y - view.y) / view.scale, place.y);
  // Clockwise: what was to the right goes down.
  assert.ok(seenAt(seenThrough(still, { x: 0, y: 0, zoom: 1, turn: 0.2 }), { x: 100, y: 0 }).y > still.y);
});

test("a box of the scene, turned, holds its corners", () => {
  const box = { left: 10, right: 50, bottom: -20, top: 30 };
  assert.equal(turnedBox(box, 0), box);
  const quarter = turnedBox(box, Math.PI / 2);
  near(quarter.left, -20);
  near(quarter.right, 30);
  near(quarter.bottom, -50);
  near(quarter.top, -10);
  // Everywhere, it is everywhere still, and nowhere, nowhere.
  const all = { left: -Infinity, right: Infinity, bottom: -Infinity, top: Infinity };
  assert.deepEqual(turnedBox({ ...all, top: 10 }, 0.3), all);
  const none = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  assert.equal(turnedBox(none, 0.3), none);
});

test("a camera is the view's, never an effect done to the picture; its mix takes it away", () => {
  const { definition, name } = withEffect(blankScene().entities.scene!.definition as EntityDefinition, "camera");
  const values = { [`${name}.x`]: 100, [`${name}.y`]: 0, [`${name}.zoom`]: 4, [`${name}.angle`]: 90, [`${name}.mix`]: 0.5 };
  assert.deepEqual(effectsNow(definition, values, MIDDLE, LIBRARY), []);
  const half = cameraNow(definition, values, MIDDLE, LIBRARY)!;
  assert.deepEqual([half.x, half.zoom], [50, 2]);
  near(half.turn, Math.PI / 4);
  assert.equal(cameraNow(definition, { ...values, [`${name}.mix`]: 0 }, MIDDLE, LIBRARY), undefined);
  assert.equal(cameraNow({ ...definition, effects: { [name]: { kind: "camera", off: true } } }, values, MIDDLE, LIBRARY), undefined);
  assert.equal(Object.keys(definition.racks!).length, 1, "it is played as it is added");
});

test("garden: a petal finds its flower, with its stem where both fit, the moon itself, and the sky nothing", () => {
  const world = createScene(GARDEN, LIBRARY);
  const find = (name: string, x: number, y: number) => {
    const { definition, entity, state } = world.entities[name]!;
    return foundIn(definition, { x, y }, layout(definition, exposedValues(entity, state), LIBRARY), LIBRARY);
  };
  for (const [flower, tall] of [["daisy", false], ["dahlia", true], ["lily", false], ["allium", true], ["poppy", false]] as const) for (const [x, y] of [[0, 0], [14, 6], [-10, -12]] as const) {
    const found = find(flower, x, y);
    assert.ok(found !== undefined && Math.abs(found.x) < 12 && (tall ? Math.abs(found.y) < 12 : found.y > 40 && found.y < 90), `${flower} at ${x}, ${y}: ${JSON.stringify(found)}`);
  }
  const moon = find("sky", 5, 5);
  assert.ok(moon !== undefined && Math.hypot(moon.x, moon.y) < 5, JSON.stringify(moon));
  for (const [x, y] of [[-120, 40], [-190, 10], [60, 130], [-34, 280], [130, 300]] as const) assert.equal(find("sky", x, y), undefined, `${x}, ${y}`);
});

test("garden: the camera eases to what is touched, never past it, and home once it is left", () => {
  const world = createScene(GARDEN, LIBRARY);
  const at = (key: string) => world.entities.scene!.state.values[`camera.${key}`]!;
  const touch = (thing: number, x: number): Signal[] => [["touched", 1], ["touchedThing", thing], ["touchedAcross", x], ["touchedUp", 0.1]].map(([input, value]) => ({ input: input as string, value: value as number, to: ["scene"] }));
  let [far, quickest] = [0, 0];
  const run = (seconds: number, signals: Signal[] = []) => {
    for (let i = 0; i < seconds * 120; i++) {
      const was = at("x");
      stepScene(world, signals, 1 / 120);
      quickest = Math.max(quickest, Math.abs(at("x") - was));
      far = Math.max(far, at("x"));
    }
  };
  run(0.5);
  assert.deepEqual([at("x"), at("y"), at("zoom")], [0, 0, 1]);
  run(0.1, touch(1, 0.37));
  run(4);
  near(at("x"), 148, 0.5);
  near(at("y"), -28, 0.5);
  near(at("zoom"), 1.5, 0.01);
  assert.ok(far < 148.5 && quickest < 2.5, `never a jump: ${quickest} px in a step`);
  // Nothing to go to: home.
  run(0.1, touch(0, 0));
  run(5);
  assert.deepEqual([at("x"), at("zoom")], [0, 1]);
  // And left alone, home too.
  run(0.1, touch(1, 0.37));
  run(8);
  near(at("x"), 148, 0.5);
  run(6);
  assert.deepEqual([at("x"), at("zoom")], [0, 1]);
});
