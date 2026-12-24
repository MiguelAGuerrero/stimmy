// The first thing drawn onto a picture of layers, on WebGPU: three makes each
// camera ready as it first draws by it, and one it could not left the scene
// without its picture in the launcher (step 352).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { createLayers } from "../web/render/layers.ts";

test("every camera drawn by can be made ready for WebGPU", () => {
  let drawn = 0;
  const renderer = {
    autoClear: true,
    getClearAlpha: () => 1,
    setClearAlpha() {},
    setRenderTarget() {},
    // As three's own `_updateCamera` does where the camera was not made for WebGPU.
    render(_: THREE.Scene, camera: THREE.OrthographicCamera) {
      camera.coordinateSystem = THREE.WebGPUCoordinateSystem;
      camera.updateProjectionMatrix();
      drawn++;
    },
  } as unknown as THREE.WebGPURenderer;
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10);
  // Nothing to draw: its picture is emptied all the same.
  createLayers(renderer).draw(new THREE.Scene(), [], camera, new THREE.RenderTarget(20, 20), [0, 0, 20, 20]);
  assert.equal(drawn, 1);
});
