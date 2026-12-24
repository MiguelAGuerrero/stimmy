// Effects: the picture, once drawn, transformed before it is shown
// (docs/effects-plan.md). An effect sees pixels, never shapes, so what it
// costs depends on the screen, not on how much the scene holds.
//
// With no effect to do, and nothing blended in it (layers.ts), the scene is drawn straight to the screen.
// Otherwise it is drawn into a picture off screen, in linear light that may
// go above 1 (half floats), and each effect in turn reads the last picture
// and gives the next; the last one gives the screen its colours.
//
// Each kind's shader, and a pass of it, are in passes.ts.
//
// Every pass draws only where something may be lit: the box the scene's
// shapes are in, grown by what a trail still holds and how far a glow reaches.
// A wide window is mostly black, and black costs as much to draw as light.
// What is outside that box is left as it was, so a pass also covers where its
// target was drawn before (`covering`), or an effect just switched off, or a
// shape that moved, would leave light behind.
//
// Trails remember: they keep a picture of their own and draw it again, faded,
// each time. They fade by the scene's seconds, not by pictures drawn, so they
// look the same at 60 and 120 a second, and stand while the scene is paused.

import * as THREE from "three/webgpu";
import { texture, vec4 } from "three/tsl";
import type { Lit, SceneDrawing } from "./draw.ts";
import { boxOn, createLayers, picture, turnedBox, type Box } from "./layers.ts";
import { BRIGHTEST, createPasses, DRAWN, GLOW_REACH, quadOf, seeFrom, setPass, turnedAt, UNSEEN, viewOf, type Pass, type ViewSeen } from "./passes.ts";
export type { Box } from "./layers.ts";
export { DRAWN } from "./passes.ts";
import { effectProperties, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

/** An effect to do now: its name on its entity, its kind, its knobs' values, and where its entity's centre is in the scene. */
export interface EffectNow {
  readonly name: string;
  readonly kind: string;
  readonly values: Readonly<Record<string, number>>;
  readonly at: { readonly x: number; readonly y: number };
}

/** The effects of `definition` that show, in order, from its exposed `values`: one switched off, or whose mix is 0, is left out. */
export function effectsNow(definition: EntityDefinition, values: Readonly<Record<string, number>>, at: EffectNow["at"], registry: Registry): EffectNow[] {
  const out: EffectNow[] = [];
  for (const [name, use] of Object.entries(definition.effects ?? {})) {
    if (use.off === true || registry.effects![use.kind]?.view === true) continue;
    const own = Object.fromEntries(Object.keys(effectProperties(use, registry)).map((key) => [key, values[`${name}.${key}`]!]));
    if (own.mix! > 0) out.push({ name, kind: use.kind, values: own, at });
  }
  return out;
}

export interface Picture {
  /**
   * Draw `stage`, which holds `drawing`, and do `effects` to it in order, on the screen. `dt` is the
   * seconds of the scene since the last time: 0 (paused) leaves what an effect
   * remembers as it was. `still`: nothing in the scene has moved since.
   */
  render(stage: THREE.Scene, camera: THREE.OrthographicCamera, effects: readonly EffectNow[], drawing: Pick<SceneDrawing, "lit" | "ops">, dt?: number, still?: boolean): void;
  /**
   * Compile what drawing what `arrange` gives would need, drawing nothing: a scene that is to come,
   * whose first picture would else wait for it. Done a little at a time, by three, a pass after another,
   * so it is arranged again for each: what is drawn meanwhile uses the same shapes.
   */
  ready(arrange: () => Readonly<Parameters<Picture["render"]>>): Promise<void>;
  /** Whether something remembered would still be seen to change, though the scene is still. */
  readonly fading: boolean;
  dispose(): void;
}

/** The passes for one list of kinds, kept once made: a mix going to 0 and back compiles nothing again. */
interface Chain {
  readonly passes: readonly Pass[];
  /** Every pass but the last, drawn into the next picture. */
  readonly quads: readonly THREE.QuadMesh[];
  /** The last, drawn on the screen in its colours. */
  readonly last: THREE.RenderPipeline;
}

/** What one effect remembers, by its name: the last picture and the one before, and how much of its light may be left. */
interface Memory {
  last: THREE.RenderTarget;
  spare: THREE.RenderTarget;
  left: number;
  /** Where what it holds may still be seen: since the last turn, and in the one before. */
  recent: Lit;
  older: Lit;
  /** How many times what was there at the last turn has halved since. */
  halvings: number;
  /** The view `last` was drawn in. */
  view?: ViewSeen;
}

const nowhere = (): Lit => ({ left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
const both = (a: Lit, b: Lit): Lit => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), bottom: Math.min(a.bottom, b.bottom), top: Math.max(a.top, b.top) });
const wider = (a: Lit, by: number): Lit => ({ left: a.left - by, right: a.right + by, bottom: a.bottom - by, top: a.top + by });
/** How many pictures a browser may show in turn on one canvas: each may still hold what was drawn on it that many frames ago. */
const SCREENS = 4;

/**
 * Remembers where a target was drawn, the last `turns` times, and gives the
 * box to draw now: `box`, and all of those, so that nothing drawn there
 * before is left outside it.
 */
export function covering(turns: number): (box: Box) => Box {
  const before: Box[] = [];
  return (box) => {
    const all = before.reduce((a, b): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], box);
    before.push(box);
    if (before.length > turns) before.shift();
    return all;
  };
}

export function createPicture(renderer: THREE.WebGPURenderer): Picture {
  // Two pictures, turn about: each pass reads one and draws the other.
  const pictures = [picture(), picture()] as const;
  const { corner, size, seconds, passOf } = createPasses();
  const layers = createLayers(renderer);
  const chains = new Map<string, Chain>();
  /** Kept by the effect's name, not in its pass: another effect coming or going leaves the trails there. */
  const memories = new Map<string, Memory>();
  const pixels = new THREE.Vector2();
  /** Where each picture off screen was drawn last. */
  const covers = new WeakMap<THREE.RenderTarget, (box: Box) => Box>();
  const coverScreen = covering(SCREENS);
  /** With no effect, three draws the scene into a picture of its own, then copies that to the screen. */
  const coverPlain = covering(1);

  const chainOf = (kinds: readonly string[]): Chain => {
    const key = kinds.join(" ");
    let chain = chains.get(key);
    if (chain === undefined) {
      const passes = kinds.map((kind, i) => passOf(kind, pictures[i % 2]!.texture));
      const quads = passes.slice(0, -1).map((pass) => quadOf(pass.output));
      // The page's own background is black: the last picture covers the screen.
      // With no effect to do, a scene with something blended in it is shown as it was drawn.
      const last = new THREE.RenderPipeline(renderer, vec4((passes.at(-1)?.output ?? texture(pictures[0].texture)).rgb, 1));
      chains.set(key, (chain = { passes, quads, last }));
    }
    return chain;
  };

  const forget = (name: string) => {
    const memory = memories.get(name);
    memory?.last.dispose();
    memory?.spare.dispose();
    memories.delete(name);
  };
  const memoryOf = (name: string): Memory => {
    let memory = memories.get(name);
    if (memory === undefined) {
      memory = { last: picture(), spare: picture(), left: 0, recent: nowhere(), older: nowhere(), halvings: 0 };
      memory.last.setSize(pixels.x, pixels.y);
      memory.spare.setSize(pixels.x, pixels.y);
      renderer.setRenderTarget(memory.last);
      void renderer.clear();
      memories.set(name, memory);
    }
    return memory;
  };

  const it: Picture = {
    async ready(arrange) {
      for (let pass = 0; ; pass++) {
        let at = 0;
        let compiled: Promise<void> | undefined;
        // Every pass ends in the renderer's own `render`, so what each would draw is known by asking for it all.
        renderer.render = (scene, camera) => {
          // One that only empties a picture draws nothing.
          if ((scene as THREE.Object3D).children.length === 0 && !(scene instanceof THREE.Mesh)) return;
          if (at++ === pass) compiled = renderer.compileAsync(scene, camera);
        };
        try {
          const drawn = arrange();
          it.render(...drawn);
          // A bloom draws its blurs by itself, just before the pass that reads it, with what is made as that is compiled.
          for (const { blooms } of chainOf(drawn[2].map(({ kind }) => kind)).passes) for (const bloom of blooms) if (bloom.made) bloom.updateBefore({ renderer } as unknown as THREE.NodeFrame);
        } finally {
          delete (renderer as { render?: unknown }).render;
          renderer.setRenderTarget(null);
        }
        if (compiled === undefined) return;
        await compiled;
        // In a frame of its own, before the scene showing is drawn over it.
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    },
    render(stage, camera, effects, { lit: litThere, ops }, dt = 0, still = false) {
      // From here on, points are as the camera sees them: the scene's, turned as it is.
      const turn = camera.rotation.z;
      const lit = turnedBox(litThere, turn);
      // One not done now has nothing to remember when it is done again.
      for (const name of [...memories.keys()]) if (!effects.some((effect) => effect.name === name)) forget(name);
      const [width, height] = [camera.right - camera.left, camera.top - camera.bottom];
      renderer.getDrawingBufferSize(pixels);
      const ratio = renderer.getPixelRatio();
      /** A box as a rectangle of the picture's pixels, y down, whole pixels and two to spare. */
      const box = (a: Lit): Box => boxOn(camera, pixels.x, pixels.y, a);
      const onScreen = ([left, top, right, bottom]: Box) => {
        renderer.setScissor(left / ratio, top / ratio, (right - left) / ratio, (bottom - top) / ratio);
        renderer.setScissorTest(true);
        renderer.setRenderTarget(null);
      };
      const only = (target: THREE.RenderTarget, a: Lit) => {
        let cover = covers.get(target);
        if (cover === undefined) covers.set(target, (cover = covering(1)));
        const covered = cover(box(a));
        const [left, top, right, bottom] = covered;
        target.scissor.set(left, top, right - left, bottom - top);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        return covered;
      };
      const everywhere: Lit = { left: camera.left, right: camera.right, bottom: camera.bottom, top: camera.top };
      if (effects.length === 0 && ops === undefined) {
        onScreen(coverPlain(coverScreen(box(lit))));
        return renderer.render(stage, camera);
      }
      const resized = pictures[0].width !== pixels.x || pictures[0].height !== pixels.y;
      if (resized) for (const each of pictures) each.setSize(pixels.x, pixels.y);
      if (resized) for (const name of [...memories.keys()]) forget(name);
      corner.value.set(camera.left, camera.bottom);
      size.value.set(width, height);
      seconds.value = dt;
      const chain = chainOf(effects.map((effect) => effect.kind));
      chain.passes.forEach((pass, i) => setPass(pass, effects[i]!.values, effects[i]!.at, ratio, turn));
      /** The picture so far, and where it may be lit. */
      let shown: THREE.Texture = pictures[0].texture;
      let seen: Lit = lit;
      const drawnIn = only(pictures[0], lit);
      if (ops === undefined) renderer.render(stage, camera);
      else layers.draw(stage, ops, camera, pictures[0], drawnIn, dt, ratio, still);
      if (effects.length === 0) {
        onScreen(coverScreen(box(lit)));
        chain.last.render();
      }
      let spare = 1;
      chain.passes.forEach((pass, i) => {
        const { name, kind, values } = effects[i]!;
        const at = turnedAt(effects[i]!.at, turn);
        const last = i === chain.passes.length - 1;
        pass.source.value = shown;
        if (pass.remember !== undefined) {
          const memory = memoryOf(name);
          // What it remembers is where it was in the scene, however the view has moved since; turned, it may be anywhere.
          if (memory.view !== undefined && memory.view.turn !== turn) memory.recent = memory.older = everywhere;
          seeFrom(pass, memory.view, camera);
          pass.keep.value = DRAWN[kind]!.kept!.keep(values, dt);
          pass.last.value = memory.last.texture;
          pass.now.value = memory.spare.texture;
          // Where it was seen is carried by the drift, and forgotten once all of it has faded.
          const grown = Math.exp(Math.abs(values.drift ?? 0) * dt);
          const carry = (a: Lit): Lit => both(a, { left: at.x + (a.left - at.x) * grown, right: at.x + (a.right - at.x) * grown, bottom: -at.y + (a.bottom + at.y) * grown, top: -at.y + (a.top + at.y) * grown });
          memory.recent = both(carry(memory.recent), seen);
          memory.older = carry(memory.older);
          // Counted as it fades, since a link may change how fast that is.
          memory.halvings -= Math.log2(pass.keep.value);
          if (memory.halvings > Math.log2(BRIGHTEST / UNSEEN)) [memory.older, memory.recent, memory.halvings] = [memory.recent, seen, 0];
          seen = both(memory.recent, memory.older);
          only(memory.spare, seen);
          pass.remember.render(renderer);
          // Paused: shown, not remembered, so a shape dragged meanwhile leaves no smear.
          if (dt > 0) [memory.last, memory.spare, memory.view] = [memory.spare, memory.last, viewOf(camera)];
          memory.left = still ? memory.left * pass.keep.value : BRIGHTEST;
          // All trail: what it remembers is the picture, with no pass to copy it.
          if (!last && values.mix! >= 1) {
            shown = pass.now.value;
            return;
          }
        }
        if (pass.blooms.length > 0) seen = wider(seen, (GLOW_REACH * width * ratio) / pixels.x);
        else if (pass.remember === undefined) seen = everywhere;
        if (last) {
          onScreen(coverScreen(box(seen)));
          chain.last.render();
          return;
        }
        const target = pictures[spare]!;
        only(target, seen);
        chain.quads[i]!.render(renderer);
        shown = target.texture;
        spare = 1 - spare;
      });
      renderer.setRenderTarget(null);
    },
    get fading() {
      for (const memory of memories.values()) if (memory.left > UNSEEN) return true;
      return layers.fading;
    },
    dispose() {
      for (const each of pictures) each.dispose();
      layers.dispose();
      for (const name of [...memories.keys()]) forget(name);
      for (const chain of chains.values()) {
        for (const quad of chain.quads) (quad.material as THREE.Material).dispose();
        for (const { remember, blooms } of chain.passes) {
          (remember?.material as THREE.Material | undefined)?.dispose();
          for (const node of blooms) node.dispose();
        }
        chain.last.dispose();
      }
      chains.clear();
    },
  };
  return it;
}
