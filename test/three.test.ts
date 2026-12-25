// What the drawing relies on in three that its docs do not promise, so that a
// new version of three that changes it is caught here and not on the screen
// (docs/three-practices.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import BloomNode from "three/examples/jsm/tsl/display/BloomNode.js";
import { LIBRARY } from "../src/library/index.ts";
import { createScene } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { createInset } from "../web/render/inset.ts";
import { SCENES } from "../web/scenes/index.ts";

test("three's bloom makes its blurs where Glow changes their reach", () => {
  assert.equal(typeof (BloomNode.prototype as unknown as Record<string, unknown>)._getSeparableBlurMaterial, "function");
  const node = new BloomNode(new THREE.Node("vec4") as never) as unknown as Record<string, unknown>;
  assert.equal(node._highPassFilterMaterial, null, "null until it is first compiled");
});

test("a drawing done with takes its meshes off the stage and gives their buffers back", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(createScene(SCENES.eclipse!.scene, LIBRARY));
  const meshes = [...stage.children] as THREE.Mesh[];
  assert.ok(meshes.length > 1, "a scene with something blended has several");
  let given = 0;
  for (const { geometry } of meshes) geometry.addEventListener("dispose", () => given++);
  drawing.dispose();
  assert.equal(stage.children.length, 0);
  assert.equal(given, meshes.length);
});

test("the scene behind a part is drawn by the renderer there is, once another was lost", () => {
  /** Only what drawing asks of a renderer, counting what it draws. */
  const fake = () => {
    const it = { drawn: 0, autoClear: true, render: () => void it.drawn++, setRenderTarget() {}, getClearAlpha: () => 1, setClearAlpha() {} };
    return it;
  };
  const inset = createInset(new THREE.Scene(), { dim: 0.25 });
  const scene = createScene(SCENES.eclipse!.scene, LIBRARY);
  const frame = { left: -100, top: -100, width: 200, height: 200 };
  const [lost, now] = [fake(), fake()];
  const show = (renderer: unknown) => inset.show(renderer as THREE.WebGPURenderer, scene, () => true, frame, frame, 100, { left: 0, right: 0, bottom: 0, top: 0 });
  show(lost);
  const before = lost.drawn;
  assert.ok(before > 0);
  show(now);
  assert.equal(lost.drawn, before, "nothing more is asked of the lost one");
  assert.ok(now.drawn > 0);
});
