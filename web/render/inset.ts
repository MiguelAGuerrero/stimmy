// The whole scene in small, while the view is fitted to a part (web/ui/alone.ts): the
// canvas as Play shows it, live, so what is done to the part is seen where it
// goes and how large it is there.
//
// Drawn off screen with a drawing of its own, then laid on the stage as one
// picture: what is past the canvas's edge is cut there, as on the canvas.

import * as THREE from "three/webgpu";
import { drawScene, type Lit } from "./draw.ts";
import { createLayers, type Layers } from "./layers.ts";
import { softness } from "./shapes.ts";
import type { Scene } from "../../src/scene/index.ts";

/** A rectangle: its top left, y down, and its size. */
export interface Frame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Inset {
  /**
   * Draw what `canvas` holds of the scene into `at`, both in the scene's
   * units; `pixels`, how many the picture is across. `lit` is widened to it.
   * `after`: laid once the stage's shapes are drawn, as it is where they are laid in layers (layers.ts).
   */
  show(renderer: THREE.WebGPURenderer, scene: Scene, shown: (entity: string) => boolean, canvas: Frame, at: Frame, pixels: number, lit: Lit, after?: boolean): void;
  hide(): void;
}

/** `behind`: under every shape, and as bright as `dim` of what it is (the rest of the scene, dulled, behind what is chosen: main.ts, drawBackdrop). */
export function createInset(stage: THREE.Scene, behind?: { readonly dim: number }): Inset {
  const own = new THREE.Scene();
  const drawing = drawScene(own);
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 1;
  const target = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const material = new THREE.MeshBasicNodeMaterial({ map: target.texture, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending, side: THREE.DoubleSide });
  // Behind shapes drawn before it: only as far as they leave what is behind them to be seen.
  const beneath = material.clone();
  beneath.blending = THREE.CustomBlending;
  beneath.blendEquation = THREE.AddEquation;
  beneath.blendSrc = beneath.blendSrcAlpha = THREE.OneMinusDstAlphaFactor;
  beneath.blendDst = beneath.blendDstAlpha = THREE.OneFactor;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  card.frustumCulled = false;
  /** Its layers, and the renderer they are of: another once the GPU is lost (main.ts, `recoverRenderer`). */
  let made: { readonly renderer: THREE.WebGPURenderer; readonly layers: Layers } | undefined;
  // Over every shape.
  card.renderOrder = behind === undefined ? 1 : -1;
  if (behind !== undefined) for (const it of [material, beneath]) it.color.setScalar(behind.dim);
  card.visible = false;
  stage.add(card);
  return {
    show(renderer, scene, shown, canvas, at, pixels, lit, after = false) {
      drawing.sync(scene, shown);
      [camera.left, camera.right, camera.top, camera.bottom] = [canvas.left, canvas.left + canvas.width, -canvas.top, -canvas.top - canvas.height];
      camera.updateProjectionMatrix();
      const [width, height] = [Math.max(1, Math.round(pixels)), Math.max(1, Math.round((pixels * canvas.height) / canvas.width))];
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      // Edges as soft as elsewhere, in the picture's own pixels.
      const was = softness.value;
      softness.value = canvas.width / width;
      if (drawing.ops === undefined) {
        // Drawn in layers before, it keeps the last box they drew in.
        target.scissorTest = false;
        renderer.setRenderTarget(target);
        renderer.render(own, camera);
      }
      else {
        if (made?.renderer !== renderer) made = { renderer, layers: createLayers(renderer) };
        made.layers.draw(own, drawing.ops, camera, target, [0, 0, width, height]);
      }
      renderer.setRenderTarget(null);
      softness.value = was;
      card.position.set(at.left + at.width / 2, -at.top - at.height / 2, 0);
      // A picture drawn into a target comes back upside down: turned over as it is laid on.
      card.scale.set(at.width, -at.height, 1);
      card.material = behind !== undefined && after ? beneath : material;
      card.visible = true;
      lit.left = Math.min(lit.left, at.left);
      lit.right = Math.max(lit.right, at.left + at.width);
      lit.top = Math.max(lit.top, -at.top);
      lit.bottom = Math.min(lit.bottom, -at.top - at.height);
    },
    hide() {
      card.visible = false;
    },
  };
}
