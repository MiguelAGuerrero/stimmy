// Drawing a scene with something blended in it (docs/layers-plan.md): the
// steps draw.ts gives (`Op`), done in order onto one picture off screen.
//
//   a mesh    drawn where it is, over what is there
//   a layer   its own steps drawn first, on a picture of their own; then that
//             laid on what is there, faded, by its blend. Covering and adding
//             are the graphics chip's own; any other mode reads what is
//             beneath, so that is copied first (a picture cannot be read and
//             drawn on at once). One clipped inside another is laid on that
//             one's picture, only where it is; one cut by a mask has that
//             drawn on a picture too. Plain shapes clipped inside another,
//             the common case, are drawn straight onto it, as the chip
//             can weigh them by what is there (`insideOf`)
//   a filter  what is there, copied, and laid down again changed (passes.ts)
//
// Every picture is as large as the one drawn onto, so a pixel is the same
// pixel in all of them, and only the box a layer is in is drawn and copied.
// One picture for each level of layers in layers, kept from frame to frame.

import * as THREE from "three/webgpu";
import { mix, texture, uniform, vec4 } from "three/tsl";
import { blended, blendedInside, MODES, there } from "./blends.ts";
import { insideOf, isFiltered, isLaid, isPlainInside, reads, type Filtered, type Lit, type Mask, type Op } from "./draw.ts";
import { BRIGHTEST, createPasses, DRAWN, seeFrom, setPass, UNSEEN, viewOf, type Pass, type ViewSeen } from "./passes.ts";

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

/** `a`, in the scene, as a camera turned by `turn` radians sees it: the box round it. */
export function turnedBox(a: Lit, turn: number): Lit {
  if (turn === 0 || !(a.right > a.left && a.top > a.bottom)) return a;
  // One with no edge on some side has none once turned.
  if (!Object.values(a).every(Number.isFinite)) return { left: -Infinity, right: Infinity, bottom: -Infinity, top: Infinity };
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [x, y] = [(a.left + a.right) / 2, (a.bottom + a.top) / 2];
  const [w, h] = [(a.right - a.left) / 2, (a.top - a.bottom) / 2];
  const [cx, cy] = [x * cos + y * sin, y * cos - x * sin];
  const [wide, high] = [Math.abs(w * cos) + Math.abs(h * sin), Math.abs(w * sin) + Math.abs(h * cos)];
  return { left: cx - wide, right: cx + wide, bottom: cy - high, top: cy + high };
}

const shared = (a: Box, b: Box): Box | undefined => {
  const box: Box = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return box[2] > box[0] && box[3] > box[1] ? box : undefined;
};

export interface Layers {
  /**
   * Do `ops`, whose meshes are on `stage`, onto `target`, within `box`; what else is on the stage goes over them.
   * `dt` seconds since the last, on a screen of `ratio` pixels a point; `still`, if nothing drawn has moved since.
   */
  draw(stage: THREE.Scene, ops: readonly Op[], camera: THREE.OrthographicCamera, target: THREE.RenderTarget, box: Box, dt?: number, ratio?: number, still?: boolean): void;
  /** Whether what a filter remembers may still be seen going. */
  readonly fading: boolean;
  dispose(): void;
}

/** What one filter remembers: the last picture and one to draw the next on, and how much of its light may be left. */
interface Memory {
  last: THREE.RenderTarget;
  spare: THREE.RenderTarget;
  left: number;
  seen: boolean;
  /** The view `last` was drawn in. */
  view?: ViewSeen;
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
  const mask = texture(blank);
  const outside = uniform(0);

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
  const its = mode as unknown as THREE.Node<"float">;
  const laid = (it: Vec4) => quadOf(vec4(it.rgb, it.a.mul(covers)) as unknown as Vec4, true);
  const lays = laid(faded as unknown as Vec4);
  const blends = quadOf(blended(faded as unknown as Vec4, under as unknown as Vec4, its), false);
  // The same, cut by a mask: by how much of it is there, or is not.
  const cover = there(mask as unknown as Vec4).a;
  const cut = mix(cover, cover.oneMinus(), outside);
  const maskedLays = laid(faded.mul(cut) as unknown as Vec4);
  const maskedBlends = quadOf(blended(faded.mul(cut) as unknown as Vec4, under as unknown as Vec4, its), false);
  const insides = quadOf(blendedInside(faded as unknown as Vec4, under as unknown as Vec4, its), false);
  const copies = quadOf(copied as unknown as Vec4, false);

  // Filters: a pass a kind, whole and cut, made when first met.
  const passes = createPasses();
  const filters = new Map<string, { readonly pass: Pass; readonly whole: THREE.QuadMesh; readonly masked: THREE.QuadMesh }>();
  const memories = new Map<string, Memory>();
  let pixelsAPoint = 1;
  let still = false;
  const filterOf = (kind: string) => {
    let filter = filters.get(kind);
    if (filter === undefined) {
      const pass = passes.passOf(kind, beneath.texture);
      filters.set(kind, (filter = { pass, whole: quadOf(pass.output, false), masked: quadOf(mix(under, pass.output, cut) as unknown as Vec4, false) }));
    }
    return filter;
  };
  const forget = (key: string) => {
    const memory = memories.get(key);
    memory?.last.dispose();
    memory?.spare.dispose();
    memories.delete(key);
  };
  /**
   * Emptied by drawing nothing on it: on WebGL `renderer.clear()` clears only the last box drawn in, not this
   * picture's, and what was left there was blended again each frame (three r187).
   */
  const nothing = new THREE.Scene();
  // A kind of camera that can be made ready to draw by: on WebGPU three does so as it first draws, and a bare one cannot be.
  const nowhere = new THREE.OrthographicCamera();
  const empties = () => {
    renderer.autoClear = true;
    renderer.render(nothing, nowhere);
  };
  const cleared = (like: THREE.RenderTarget) => {
    const it = sized(picture(), like);
    renderer.setRenderTarget(it);
    empties();
    return it;
  };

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
    const clear = () => {
      if (!empty) return;
      onto(target, box);
      empties();
      empty = false;
    };
    const copy = (at: Box) => {
      copied.value = target.texture;
      onto(sized(beneath, target), at);
      renderer.autoClear = false;
      copies.render(renderer);
    };
    /** The mask on a picture of its own, at `depth`; what it reads where nothing is drawn of it is nothing. */
    const cutBy = (by: Mask, at: Box, depth: number) => {
      const drawn = sized((levels[depth] ??= picture()), target);
      paint(stage, by.ops, camera, drawn, at, depth + 1);
      mask.value = drawn.texture;
      outside.value = by.outside ? 1 : 0;
    };
    const filter = (op: Filtered) => {
      const at = shared(box, boxOn(camera, target.width, target.height, turnedBox(op.box, camera.rotation.z)));
      if (at === undefined) return;
      if (op.mask !== undefined) cutBy(op.mask, at, level);
      clear();
      // What reads other places than its own reads any.
      copy(op.filter === "adjust" ? at : box);
      const { pass, whole, masked } = filterOf(op.filter);
      setPass(pass, op.values, op.at, pixelsAPoint, camera.rotation.z);
      pass.source.value = beneath.texture;
      if (pass.remember !== undefined) {
        let memory = memories.get(op.key);
        if (memory === undefined) memories.set(op.key, (memory = { last: cleared(target), spare: cleared(target), left: 0, seen: true }));
        const dt = passes.seconds.value;
        memory.seen = true;
        seeFrom(pass, memory.view, camera);
        pass.keep.value = DRAWN[op.filter]!.kept!.keep(op.values, dt);
        pass.last.value = memory.last.texture;
        pass.now.value = memory.spare.texture;
        onto(memory.spare, box);
        pass.remember.render(renderer);
        // Paused: shown, not remembered.
        if (dt > 0) [memory.last, memory.spare, memory.view] = [memory.spare, memory.last, viewOf(camera)];
        memory.left = still ? memory.left * pass.keep.value : BRIGHTEST;
      }
      onto(target, at);
      renderer.autoClear = false;
      (op.mask === undefined ? whole : masked).render(renderer);
    };
    for (const op of ops) {
      if (isLaid(op) && isPlainInside(op)) {
        // Over nothing there is nothing to be inside of.
        if (!empty) for (const it of op.ops as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>[]) {
          const { material } = it;
          it.material = insideOf(material);
          show(it);
          it.material = material;
        }
        continue;
      }
      if (isFiltered(op)) {
        filter(op);
        continue;
      }
      if (!isLaid(op)) {
        show(op);
        continue;
      }
      const at = shared(box, boxOn(camera, target.width, target.height, turnedBox(op.box, camera.rotation.z)));
      if (at === undefined) continue;
      const own = sized((levels[level] ??= picture()), target);
      paint(stage, op.ops, camera, own, at, level + 1);
      if (op.mask !== undefined) cutBy(op.mask, at, level + 1);
      // Over nothing it is itself.
      const plain = op.inside !== true && (empty || !reads(op.blend));
      clear();
      if (!plain) copy(at);
      renderer.autoClear = false;
      source.value = own.texture;
      opacity.value = op.opacity;
      covers.value = op.blend === "add" ? 0 : 1;
      mode.value = MODES.indexOf(op.blend);
      onto(target, at);
      (op.inside === true ? insides : op.mask === undefined ? (plain ? lays : blends) : plain ? maskedLays : maskedBlends).render(renderer);
    }
    clear();
  };

  return {
    draw(stage, ops, camera, target, box, dt = 0, ratio = 1, nothingMoved = false) {
      const { corner, size, seconds } = passes;
      const [width, height] = [camera.right - camera.left, camera.top - camera.bottom];
      for (const [key, memory] of [...memories]) {
        if (memory.last.width !== target.width || memory.last.height !== target.height) forget(key);
        else memory.seen = false;
      }
      corner.value.set(camera.left, camera.bottom);
      size.value.set(width, height);
      seconds.value = dt;
      pixelsAPoint = ratio;
      still = nothingMoved;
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
      for (const [key, memory] of [...memories]) if (!memory.seen) forget(key);
    },
    get fading() {
      for (const memory of memories.values()) if (memory.left > UNSEEN) return true;
      return false;
    },
    dispose() {
      for (const each of [...levels, beneath]) each.dispose();
      for (const key of [...memories.keys()]) forget(key);
      for (const { pass, whole, masked } of filters.values()) {
        for (const quad of [whole, masked, ...(pass.remember === undefined ? [] : [pass.remember])]) (quad.material as THREE.Material).dispose();
        for (const node of pass.blooms) node.dispose();
      }
      for (const quad of [lays, blends, maskedLays, maskedBlends, insides, copies]) (quad.material as THREE.Material).dispose();
      blank.dispose();
    },
  };
}
