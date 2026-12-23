// Drawing a scene with something blended in it (docs/layers-plan.md): the
// steps draw.ts gives (`Op`), done in order onto one picture off screen.
//
//   a mesh    drawn where it is, over what is there
//   a layer   its own steps drawn first, on a picture of their own; then that
//             laid on what is there, faded, by its blend. Covering and adding
//             are the graphics chip's own; any other mode reads what is
//             beneath, so that is copied first (a picture cannot be read and
//             drawn on at once)
//
// Every picture is as large as the one drawn onto, so a pixel is the same
// pixel in all of them, and only the box a layer is in is drawn and copied.
// One picture for each level of layers in layers, kept from frame to frame.

import * as THREE from "three/webgpu";
import { texture, uniform, vec4 } from "three/tsl";
import { blended, MODES } from "./blends.ts";
import { isLaid, reads, type Lit, type Op } from "./draw.ts";

type Vec4 = THREE.Node<"vec4">;

/** Left, top, right and bottom, in whole pixels of a picture, y down. */
export type Box = readonly [number, number, number, number];

/** A box of the scene as pixels of a picture `width` by `height` that `camera` fills: whole ones, two to spare, none past its edge. */
export function boxOn(camera: THREE.OrthographicCamera, width: number, height: number, a: Lit): Box {
  const [across, down] = [camera.right - camera.left, camera.top - camera.bottom];
  const x0 = Math.max(0, Math.floor(((a.left - camera.left) / across) * width) - 2);
  const x1 = Math.min(width, Math.ceil(((a.right - camera.left) / across) * width) + 2);
  const y0 = Math.max(0, Math.floor(((camera.top - a.top) / down) * height) - 2);
  const y1 = Math.min(height, Math.ceil(((camera.top - a.bottom) / down) * height) + 2);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : [0, 0, 1, 1];
}

const shared = (a: Box, b: Box): Box | undefined => {
  const box: Box = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return box[2] > box[0] && box[3] > box[1] ? box : undefined;
};

export interface Layers {
  /** Do `ops`, whose meshes are on `stage`, onto `target`, within `box`; what else is on the stage goes over them. */
  draw(stage: THREE.Scene, ops: readonly Op[], camera: THREE.OrthographicCamera, target: THREE.RenderTarget, box: Box): void;
  dispose(): void;
}

export const picture = () => new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

export function createLayers(renderer: THREE.WebGPURenderer): Layers {
  /** The picture for each level of layers, and the copy of what is beneath one. */
  const levels: THREE.RenderTarget[] = [];
  const beneath = picture();
  const blank = new THREE.Texture();
  const source = texture(blank);
  const under = texture(beneath.texture);
  const copied = texture(blank);
  const opacity = uniform(1);
  const covers = uniform(1);
  const mode = uniform(0);

  const quadOf = (output: Vec4, over: boolean) => {
    const material = new THREE.NodeMaterial();
    material.fragmentNode = output;
    material.depthTest = material.depthWrite = false;
    material.transparent = over;
    material.blending = THREE.NoBlending;
    if (over) {
      // Premultiplied "over", as the shapes are (draw.ts); light, covering nothing, adds.
      material.blending = THREE.CustomBlending;
      material.blendEquation = THREE.AddEquation;
      material.blendSrc = material.blendSrcAlpha = THREE.OneFactor;
      material.blendDst = material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    return new THREE.QuadMesh(material);
  };
  const faded = source.mul(opacity);
  const lays = quadOf(vec4(faded.rgb, faded.a.mul(covers)) as unknown as Vec4, true);
  const blends = quadOf(blended(faded as unknown as Vec4, under as unknown as Vec4, mode as unknown as THREE.Node<"float">), false);
  const copies = quadOf(copied as unknown as Vec4, false);

  const onto = (target: THREE.RenderTarget, [left, top, right, bottom]: Box) => {
    target.scissor.set(left, top, right - left, bottom - top);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
  };
  const sized = (it: THREE.RenderTarget, like: THREE.RenderTarget) => {
    if (it.width !== like.width || it.height !== like.height) it.setSize(like.width, like.height);
    return it;
  };

  const paint = (stage: THREE.Scene, ops: readonly Op[], camera: THREE.OrthographicCamera, target: THREE.RenderTarget, box: Box, level: number): void => {
    let empty = true;
    const show = (it: THREE.Object3D) => {
      onto(target, box);
      renderer.autoClear = empty;
      it.visible = true;
      renderer.render(stage, camera);
      it.visible = false;
      empty = false;
    };
    for (const op of ops) {
      if (!isLaid(op)) {
        show(op);
        continue;
      }
      const at = shared(box, boxOn(camera, target.width, target.height, op.box));
      if (at === undefined) continue;
      const own = sized((levels[level] ??= picture()), target);
      paint(stage, op.ops, camera, own, at, level + 1);
      if (empty) {
        onto(target, box);
        void renderer.clear();
      }
      renderer.autoClear = false;
      // Over nothing it is itself.
      const plain = empty || !reads(op.blend);
      if (!plain) {
        copied.value = target.texture;
        onto(sized(beneath, target), at);
        copies.render(renderer);
      }
      source.value = own.texture;
      opacity.value = op.opacity;
      covers.value = op.blend === "add" ? 0 : 1;
      mode.value = MODES.indexOf(op.blend);
      onto(target, at);
      (plain ? lays : blends).render(renderer);
      empty = false;
    }
    if (empty) {
      onto(target, box);
      void renderer.clear();
    }
  };

  return {
    draw(stage, ops, camera, target, box) {
      const alpha = renderer.getClearAlpha();
      const clears = renderer.autoClear;
      const over = stage.children.filter((child) => child.visible);
      for (const each of over) each.visible = false;
      renderer.setClearAlpha(0);
      paint(stage, ops, camera, target, box, 0);
      renderer.autoClear = false;
      for (const each of over) each.visible = true;
      if (over.length > 0) {
        onto(target, box);
        renderer.render(stage, camera);
      }
      renderer.setClearAlpha(alpha);
      renderer.autoClear = clears;
      renderer.setRenderTarget(null);
    },
    dispose() {
      for (const each of [...levels, beneath]) each.dispose();
      for (const quad of [lays, blends, copies]) (quad.material as THREE.Material).dispose();
      blank.dispose();
    },
  };
}
