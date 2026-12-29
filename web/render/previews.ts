// The scene in small, each picture with one thing in it changed: what the
// Blend section shows of every mode (web/ui/blend-section.ts). One is drawn a
// frame, in turn, so the strip costs as much as the scene does once more, and
// goes on moving; and once the scene is still, each is drawn a last time.
//
// Drawn off screen and read back, as a page has one canvas the renderer draws on.

import * as THREE from "three/webgpu";
import { texture, vec3, vec4, clamp, mix, pow, step } from "three/tsl";
import { arrived, missing } from "./arrived.ts";
import { drawScene, type SceneDrawing } from "./draw.ts";
import { createLayers, picture, type Layers } from "./layers.ts";
import { softness } from "./shapes.ts";
import type { Scene } from "../../src/scene/index.ts";
import type { Frame } from "./inset.ts";

export interface Preview {
  readonly canvas: HTMLCanvasElement;
  /** The scene as this one has it, from the scene as it is. */
  readonly scene: (now: Scene) => Scene;
  /** Of one entity by itself, these of its components; the whole scene without it. */
  readonly only?: { readonly entity: string; readonly components: ReadonlySet<string> };
  /** What of the scene it shows, where that is not what the rest do; found as it is drawn, for what moves. */
  readonly frame?: Frame | (() => Frame);
}

export interface Previews {
  /** Draw these from now on, `frame` of the scene in each; none, to stop. */
  show(previews: readonly Preview[], frame?: Frame): void;
  /** Draw the next. `moved`: the scene may have changed since the last. */
  tick(renderer: THREE.WebGPURenderer, scene: Scene, shown: (entity: string) => boolean, moved: boolean): void;
}

/** A picture's pixels: twice the 62 by 48 points it is shown at, near enough, and a whole number of 256-byte rows. */
const [WIDTH, HEIGHT] = [128, 100];

export function createPreviews(): Previews {
  let all: readonly Preview[] = [];
  let frame: Frame = { left: 0, top: 0, width: 1, height: 1 };
  let next = 0;
  /** How many are still to be drawn since something changed. */
  let left = 0;
  let reading = 0;
  const drawings: { readonly stage: THREE.Scene; readonly drawing: SceneDrawing }[] = [];
  let made: { readonly renderer: THREE.WebGPURenderer; readonly layers: Layers; readonly drawn: THREE.RenderTarget; readonly shown: THREE.RenderTarget; readonly quad: THREE.QuadMesh } | undefined;
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 1;

  const make = (renderer: THREE.WebGPURenderer) => {
    const drawn = picture();
    drawn.setSize(WIDTH, HEIGHT);
    const shown = new THREE.RenderTarget(WIDTH, HEIGHT, { depthBuffer: false });
    const v = clamp(texture(drawn.texture).rgb, 0, 1);
    const material = new THREE.NodeMaterial();
    material.fragmentNode = vec4(mix(v.mul(12.92), pow(v, vec3(1 / 2.4)).mul(1.055).sub(0.055), step(0.0031308, v)), 1);
    material.depthTest = material.depthWrite = false;
    return { renderer, layers: createLayers(renderer), drawn, shown, quad: new THREE.QuadMesh(material) };
  };

  return {
    show(previews, at) {
      all = previews;
      if (at !== undefined) frame = at;
      next = 0;
      left = all.length;
      // Set only once: setting a size clears what is on it.
      for (const { canvas } of all) if (canvas.width !== WIDTH) [canvas.width, canvas.height] = [WIDTH, HEIGHT];
    },
    tick(renderer, scene, shown, moved) {
      if (all.length === 0) return;
      // Taken off the page: done with. Its section closed: not now.
      if (!all[0]!.canvas.isConnected) return void (all = []);
      if (all[0]!.canvas.offsetParent === null) return;
      if (moved) left = all.length;
      // The device is behind: wait for it.
      if (left === 0 || reading > 2) return;
      if (made?.renderer !== renderer) made = make(renderer);
      left--;
      const { layers, drawn, shown: target, quad } = made;
      const { canvas, scene: changed, only, frame: cut = frame } = all[next]!;
      const at = typeof cut === "function" ? cut() : cut;
      const own = (drawings[next] ??= ((stage) => ({ stage, drawing: drawScene(stage) }))(new THREE.Scene()));
      next = (next + 1) % all.length;
      own.drawing.sync(changed(scene), only === undefined ? shown : (entity) => entity === only.entity, only?.components);
      [camera.left, camera.right, camera.top, camera.bottom] = [at.left, at.left + at.width, -at.top, -at.top - at.height];
      camera.updateProjectionMatrix();
      const was = softness.value;
      softness.value = at.width / WIDTH;
      if (own.drawing.ops === undefined) {
        // One drawn in layers leaves the last box it drew in: this one is drawn everywhere.
        drawn.scissorTest = false;
        renderer.setRenderTarget(drawn);
        renderer.render(own.stage, camera);
      } else layers.draw(own.stage, own.drawing.ops, camera, drawn, [0, 0, WIDTH, HEIGHT]);
      softness.value = was;
      renderer.setRenderTarget(target);
      quad.render(renderer);
      renderer.setRenderTarget(null);
      reading++;
      void renderer.readRenderTargetPixelsAsync(target, 0, 0, WIDTH, HEIGHT).then((read) => {
        const pixels = new Uint8ClampedArray(read.buffer as ArrayBuffer, read.byteOffset, WIDTH * HEIGHT * 4);
        const image = new ImageData(WIDTH, HEIGHT);
        // WebGL reads from the bottom up.
        const up = (renderer.backend as { isWebGLBackend?: boolean }).isWebGLBackend === true;
        for (let y = 0; y < HEIGHT; y++) image.data.set(pixels.subarray(y * WIDTH * 4, (y + 1) * WIDTH * 4), (up ? HEIGHT - 1 - y : y) * WIDTH * 4);
        canvas.getContext("2d")!.putImageData(image, 0, 0);
        arrived(canvas);
      }).catch(() => missing(canvas)).finally(() => reading--);
    },
  };
}
