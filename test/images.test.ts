// Images (docs/images-plan.md): a picture as a component, and the scene made of smoke.

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three/webgpu";
import { IMAGES, LIBRARY } from "../src/library/index.ts";
import { createScene, machineRef, stepScene } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { freeLayer, imageAt, imageFile, imagesIn, LAYERS, lightAndCover } from "../web/render/images.ts";
import { KINDS, ROW } from "../web/render/shapes.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { imagesOffered, shapesIn } from "../web/ui/compose.ts";

const drawnOf = (name: string, seconds: number) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  for (let k = 0; k < seconds * 120; k++) stepScene(world, [], 1 / 120);
  drawing.sync(world);
  const meshes = stage.children as THREE.Mesh[];
  const rows = meshes.flatMap((mesh) => {
    const geometry = mesh.geometry as THREE.InstancedBufferGeometry;
    const { array } = (geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data;
    return Array.from({ length: geometry.instanceCount }, (_, k) => Array.from(array.slice(k * ROW, (k + 1) * ROW)));
  });
  return { meshes, rows };
};

test("smoke, wisps and light are drawn in one call, on numbers all of them finite", () => {
  const { meshes, rows } = drawnOf("breath", 8);
  assert.equal(meshes.length, 1);
  const images = rows.filter((row) => row[3] === KINDS.indexOf("image"));
  assert.ok(images.length > 60, `${images.length}`);
  for (const row of rows) for (const it of row) assert.ok(Number.isFinite(it));
  // None has come, in a test: each is its version, unseen.
  assert.deepEqual([...new Set(images.map((row) => row[9]))].sort(), [0, 1, 2, 3]);
  for (const row of images) assert.equal(row[7], 0);
});

test("a scene without images has the shader without them", () => {
  const [plain, smoky] = [drawnOf("lotus", 0.1), drawnOf("breath", 0.1)];
  assert.notEqual(plain.meshes[0]!.material, smoky.meshes[0]!.material);
});

test("an image is asked for only by a scene that has it", () => {
  assert.deepEqual(imagesIn(BUILT_IN.lotus!.scene), []);
  assert.deepEqual(imagesIn(BUILT_IN.breath!.scene).sort(), [0, 1]);
  assert.deepEqual(imagesIn({ kind: "image", properties: { picture: { rest: 1 } } }), [1]);
  assert.deepEqual(imagesIn({ kind: "image" }), [0]);
  assert.equal(imagesIn({ kind: "image", properties: { picture: "index % 2" } }).length, IMAGES.length);
  assert.deepEqual([-1, 0.6, 99].map(imageAt), [0, 1, IMAGES.length - 1]);
});

test("every image has its file, and is kept as light times cover, and cover", () => {
  IMAGES.forEach((name, k) => assert.ok(existsSync(new URL(`../web/render/${imageFile(k)}`, import.meta.url)), name));
  const out = new Uint8Array(6);
  lightAndCover([200, 200, 200, 255, 200, 200, 200, 51], out, 2);
  assert.deepEqual([...out], [0, 0, 200, 255, 40, 51]);
});

test("an image takes a layer nothing has, then that of the one drawn longest ago, and never one in use", () => {
  const held = new Map([[4, { layer: 1, drawn: 0 }]]);
  assert.equal(freeLayer(held, 0), 0);
  for (let k = 0; held.size < LAYERS; k++) if (k !== 1) held.set(100 + k, { layer: k, drawn: 5000 + k });
  assert.equal(freeLayer(held, 6000), 1);
  assert.equal(freeLayer(held, 1000), undefined);
});

/** A scene run, and the state its first entity is in. */
const played = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const [entity] = Object.keys(world.entities) as [string];
  const run = (seconds: number, given: Readonly<Record<string, number>> = {}) => {
    for (let k = 0; k < Math.round(seconds * 120); k++) stepScene(world, Object.entries(given).map(([input, value]) => ({ input, value, by: "one", place: { x: 0, y: 0 }, to: [entity] })), 1 / 120);
  };
  const on = () => world.entities[entity]!.state.nodes[machineRef("")]!.group!.phase;
  const tap = () => (run(1 / 120, { hit: 1, note: 1 }), run(3));
  return { run, on, tap, value: (at: string) => world.entities[entity]!.state.values[at]! };
};

test("a storm gathers while it is held, breaks once let go, and blows over", () => {
  const { run, on, value } = played("storm");
  run(1);
  assert.equal(on(), "still");
  run(3, { note: 1 });
  assert.equal(on(), "gathering");
  run(1.5);
  assert.equal(on(), "breaking");
  assert.ok(value("rain (path).rate") > 40);
  run(16);
  assert.equal(on(), "still");
  assert.ok(value("rain (path).rate") < 1);
});

test("a candle is lit by a tap and blown out by the next, and a seal wakes by two and opens held", () => {
  const candle = played("candles");
  candle.run(1);
  assert.equal(candle.on(), "out");
  candle.tap();
  assert.equal(candle.on(), "lit");
  candle.run(2, { note: 1 });
  candle.run(0.5);
  assert.equal(candle.on(), "lit", "a hold is no tap");
  candle.tap();
  assert.equal(candle.on(), "out");
  const seal = played("sigil");
  seal.run(1);
  seal.tap();
  assert.equal(seal.on(), "stirring");
  seal.tap();
  assert.equal(seal.on(), "awake");
  seal.run(3, { note: 1 });
  assert.equal(seal.on(), "open");
  seal.run(2);
  assert.equal(seal.on(), "awake");
});

test("each tap is the next hour of the afternoon, and round again", () => {
  const { run, on, tap } = played("afternoon");
  run(1);
  const hours = Array.from({ length: 5 }, () => (tap(), on()));
  assert.deepEqual(hours, ["evening", "night", "morning", "afternoon", "evening"]);
});

test("every image is offered in Add by its own name, once", () => {
  assert.deepEqual(imagesOffered(LIBRARY).map(([, entry]) => entry.label), [...IMAGES]);
  assert.ok(shapesIn(LIBRARY).every(([name]) => !name.endsWith(" image")));
});
