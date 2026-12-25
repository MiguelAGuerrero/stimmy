// Images (docs/images-plan.md): a picture as a component, and the scene made of smoke.

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three/webgpu";
import { IMAGES, LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { imageAt, imagesIn, lightAndCover } from "../web/render/images.ts";
import { KINDS, ROW } from "../web/render/shapes.ts";
import { BUILT_IN } from "../web/scenes/index.ts";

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
  // Each image is one of four versions of one of two pictures.
  const read = new Set(images.map((row) => row[9]));
  assert.ok(read.size > 5);
  for (const it of read) assert.ok(Number.isInteger(it) && it! >= 0 && it! < 8);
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
  for (const name of IMAGES) assert.ok(existsSync(new URL(`../web/render/images/${name}.webp`, import.meta.url)), name);
  const out = new Uint8Array(6);
  lightAndCover([200, 200, 200, 255, 200, 200, 200, 51], out, 2);
  assert.deepEqual([...out], [0, 0, 200, 255, 40, 51]);
});
