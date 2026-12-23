// Effects: the picture, once drawn, transformed before it is shown
// (docs/effects-plan.md). An effect sees pixels, never shapes, so what it
// costs depends on the screen, not on how much the scene holds.
//
// With no effect to do, and nothing blended in it (layers.ts), the scene is drawn straight to the screen.
// Otherwise it is drawn into a picture off screen, in linear light that may
// go above 1 (half floats), and each effect in turn reads the last picture
// and gives the next; the last one gives the screen its colours.
//
// One entry a kind (`DRAWN`), named as the library names it
// (src/library/effects.ts): the numbers its shader takes, and the shader.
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
import { abs, atan, cos, exp, float, length, max, mix, mod, round, sin, step, texture, uniform, uv, vec2, vec4 } from "three/tsl";
import BloomNode from "three/examples/jsm/tsl/display/BloomNode.js";
import type { Lit, SceneDrawing } from "./draw.ts";
import { boxOn, createLayers, picture, type Box } from "./layers.ts";
export type { Box } from "./layers.ts";
import { effectProperties, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

type Vec2 = THREE.Node<"vec2">;
type Vec4 = THREE.Node<"vec4">;
type Read = THREE.TextureNode<"vec4">;
type Float = THREE.Node<"float">;
type Uniform = ReturnType<typeof uniform<"float", number>>;

/** An effect to do now: its name on its entity, its kind, its knobs' values, and where its entity's centre is in the scene. */
export interface EffectNow {
  readonly name: string;
  readonly kind: string;
  readonly values: Readonly<Record<string, number>>;
  readonly at: { readonly x: number; readonly y: number };
}

/** What a kind's shader is given. Points are in the scene's units, y up, as the camera sees them. */
interface Given {
  /** The point this pixel shows. */
  readonly here: Vec2;
  /** The picture at a point: black and clear beyond its edge. */
  readonly pictureAt: (point: Vec2) => Vec4;
  /** The picture, for a node of three's that reads one. */
  readonly picture: Vec4;
  readonly knobs: Readonly<Record<string, Uniform>>;
  /** Where the entity's centre is. */
  readonly centre: Vec2;
  /** Seconds since the last picture. */
  readonly dt: Uniform;
}

/** A kind with a memory: a picture of its own, drawn again each time from the last one. */
interface Kept {
  /** What it remembers now. `lastAt` is what it remembered, black beyond its edge; `keep`, the share left of it. */
  readonly draw: (given: Given & { readonly lastAt: (point: Vec2) => Vec4; readonly keep: Uniform }) => Vec4;
  /** The share of the last memory left after `dt` seconds. */
  readonly keep: (values: Readonly<Record<string, number>>, dt: number) => number;
}

interface Drawn {
  readonly kept?: Kept;
  /** The picture it gives; `kept` is what it remembers here. */
  readonly output: (given: Given & { readonly kept: Vec4; readonly glow: (strength: Float, spread: Float, threshold: Float) => Vec4 }) => Vec4;
}

/** How each kind is drawn. */
export const DRAWN: Readonly<Record<string, Drawn>> = {
  kaleidoscope: {
    output({ here, pictureAt, knobs }) {
      // Each pixel's angle, folded back into half a wedge: the other half is its mirror, so wedges meet without a
      // seam. The half it is folded into is shown where it is, so a shape in it is still under the finger.
      const down = vec2(1, -1);
      const centre = vec2(knobs.x!, knobs.y!).mul(down);
      const from = here.sub(centre).mul(down);
      const half = float(Math.PI).div(max(round(knobs.folds!), 1));
      const turn = knobs.angle!.mul(Math.PI / 180);
      const folded = abs(mod(atan(from.y, from.x).sub(turn).add(half), half.mul(2)).sub(half)).add(turn);
      const source = vec2(cos(folded), sin(folded)).mul(length(from).div(max(knobs.zoom!, 0.001))).mul(down).add(centre);
      return mix(pictureAt(here), pictureAt(source), knobs.mix!) as unknown as Vec4;
    },
  },
  trails: {
    kept: {
      // The brighter of what is there now and what was, faded, and carried out from the centre (or in) by the drift.
      draw: ({ here, pictureAt, lastAt, keep, knobs, centre, dt }) =>
        max(pictureAt(here), lastAt(here.sub(centre).div(exp(knobs.drift!.mul(dt))).add(centre) as unknown as Vec2).mul(keep)) as unknown as Vec4,
      // Half gone every `length` seconds, however many pictures were drawn in them.
      keep: (values, dt) => 0.5 ** (dt / Math.max(values.length!, 0.001)),
    },
    output: ({ here, pictureAt, kept, knobs }) => mix(pictureAt(here), kept, knobs.mix!) as unknown as Vec4,
  },
  bloom: {
    output: ({ here, pictureAt, glow, knobs }) => pictureAt(here).add(glow(knobs.amount!.mul(knobs.mix!) as unknown as Float, knobs.spread!, knobs.threshold!)) as unknown as Vec4,
  },
};

/** The effects of `definition` that show, in order, from its exposed `values`: one switched off, or whose mix is 0, is left out. */
export function effectsNow(definition: EntityDefinition, values: Readonly<Record<string, number>>, at: EffectNow["at"], registry: Registry): EffectNow[] {
  const out: EffectNow[] = [];
  for (const [name, use] of Object.entries(definition.effects ?? {})) {
    if (use.off === true) continue;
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
  /** Whether something remembered would still be seen to change, though the scene is still. */
  readonly fading: boolean;
  dispose(): void;
}

/** One effect's pass: its knobs, and the picture it gives. */
interface Pass {
  /** The picture it reads. */
  readonly source: { value: THREE.Texture };
  readonly knobs: Readonly<Record<string, Uniform>>;
  readonly centre: { readonly value: THREE.Vector2 };
  readonly keep: Uniform;
  /** Draws what it remembers, from what it did. */
  readonly remember?: THREE.QuadMesh;
  readonly last: { value: THREE.Texture };
  readonly now: { value: THREE.Texture };
  readonly blooms: readonly Glow[];
  readonly output: Vec4;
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
}

const nowhere = (): Lit => ({ left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
const both = (a: Lit, b: Lit): Lit => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), bottom: Math.min(a.bottom, b.bottom), top: Math.max(a.top, b.top) });
const wider = (a: Lit, by: number): Lit => ({ left: a.left - by, right: a.right + by, bottom: a.bottom - by, top: a.top + by });
/** How far, in points of the screen, bloom's widest blur can be seen. */
const GLOW_REACH = 420;

/** Pixels a point the glow is blurred at. A blur has no detail to lose, and at half it is a quarter of the pixels. */
const GLOW_PIXELS = 0.5;

/**
 * three's bloom, made for one pixel a point: at fewer, each of its blurs
 * reaches as many fewer pixels, so the glow is as wide on the screen.
 */
class Glow extends BloomNode {
  // Not in three's types: BloomNode.js makes each of its five blurs here.
  _getSeparableBlurMaterial(context: unknown, reach: number): THREE.NodeMaterial {
    const made = (BloomNode.prototype as unknown as { _getSeparableBlurMaterial(context: unknown, reach: number): THREE.NodeMaterial })._getSeparableBlurMaterial;
    return made.call(this, context, reach * GLOW_PIXELS);
  }
}

/** The most light a picture is taken to hold, and the least that is seen: under one step of 8 bits, in linear light. */
const BRIGHTEST = 4;
const UNSEEN = 1 / 255 / 12.92;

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
  const layers = createLayers(renderer);
  const corner = uniform(new THREE.Vector2());
  const size = uniform(new THREE.Vector2(1, 1));
  const seconds = uniform(0) as Uniform;
  const chains = new Map<string, Chain>();
  /** Kept by the effect's name, not in its pass: another effect coming or going leaves the trails there. */
  const memories = new Map<string, Memory>();
  const pixels = new THREE.Vector2();
  /** Where each picture off screen was drawn last. */
  const covers = new WeakMap<THREE.RenderTarget, (box: Box) => Box>();
  const coverScreen = covering(SCREENS);
  /** With no effect, three draws the scene into a picture of its own, then copies that to the screen. */
  const coverPlain = covering(1);

  const quadOf = (output: Vec4) => {
    const material = new THREE.NodeMaterial();
    material.fragmentNode = output;
    material.depthTest = material.depthWrite = false;
    return new THREE.QuadMesh(material);
  };
  // From a picture's top left, y down, to the scene's units, y up.
  const here = corner.add(vec2(uv().x, uv().y.oneMinus()).mul(size)) as unknown as Vec2;
  const at = (from: Read) => (point: Vec2) => {
    const share = point.sub(corner).div(size);
    const place = vec2(share.x, share.y.oneMinus());
    const within = step(0, place.x).mul(step(place.x, 1)).mul(step(0, place.y)).mul(step(place.y, 1));
    return from.sample(place).mul(within) as unknown as Vec4;
  };

  const passOf = (kind: string, from: THREE.RenderTarget): Pass => {
    const draw = Object.hasOwn(DRAWN, kind) ? DRAWN[kind] : undefined;
    if (draw === undefined) throw new Error(`no effect is drawn as "${kind}"`);
    const knobs: Record<string, Uniform> = new Proxy({} as Record<string, Uniform>, {
      get: (all, name) => (typeof name === "string" ? (all[name] ??= uniform(0) as Uniform) : undefined),
    });
    const centre = uniform(new THREE.Vector2());
    const keep = uniform(0) as Uniform;
    const source: Read = texture(from.texture);
    // Which of its memory's two pictures each reads is set as it is drawn.
    const last: Read = texture(from.texture);
    const now: Read = texture(from.texture);
    const blooms: Glow[] = [];
    const given: Given = { here, pictureAt: at(source), picture: source as unknown as Vec4, knobs, centre: centre as unknown as Vec2, dt: seconds };
    const glow = (strength: Float, spread: Float, threshold: Float) => {
      const node = new Glow(given.picture, strength as unknown as number, spread as unknown as number, threshold as unknown as number);
      // Eased in over the threshold, so a shape brightening past it does not pop.
      node.smoothWidth.value = 0.2;
      blooms.push(node);
      return node as unknown as Vec4;
    };
    const output = draw.output({ ...given, kept: now as unknown as Vec4, glow });
    return {
      source, knobs, centre, keep, last, now, blooms, output,
      ...(draw.kept === undefined ? {} : { remember: quadOf(draw.kept.draw({ ...given, lastAt: at(last), keep })) }),
    };
  };

  const chainOf = (kinds: readonly string[]): Chain => {
    const key = kinds.join(" ");
    let chain = chains.get(key);
    if (chain === undefined) {
      const passes = kinds.map((kind, i) => passOf(kind, pictures[i % 2]!));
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

  return {
    render(stage, camera, effects, { lit, ops }, dt = 0, still = false) {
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
      // What is remembered is where it was on the screen: with the view changed, it is nowhere.
      if (resized || corner.value.x !== camera.left || corner.value.y !== camera.bottom || size.value.x !== width || size.value.y !== height) for (const name of [...memories.keys()]) forget(name);
      corner.value.set(camera.left, camera.bottom);
      size.value.set(width, height);
      seconds.value = dt;
      const chain = chainOf(effects.map((effect) => effect.kind));
      chain.passes.forEach(({ knobs, centre, blooms }, i) => {
        const { values, at } = effects[i]!;
        for (const name in values) knobs[name]!.value = values[name]!;
        // Placed in the frame of what carries it.
        if ("x" in values) knobs.x!.value = values.x! + at.x;
        if ("y" in values) knobs.y!.value = values.y! + at.y;
        centre.value.set(at.x, -at.y);
        // As wide on any screen: blurred at so many pixels a point.
        for (const node of blooms) node.setResolutionScale(GLOW_PIXELS / renderer.getPixelRatio());
      });
      /** The picture so far, and where it may be lit. */
      let shown: THREE.Texture = pictures[0].texture;
      let seen: Lit = lit;
      const drawnIn = only(pictures[0], lit);
      if (ops === undefined) renderer.render(stage, camera);
      else layers.draw(stage, ops, camera, pictures[0], drawnIn);
      if (effects.length === 0) {
        onScreen(coverScreen(box(lit)));
        chain.last.render();
      }
      let spare = 1;
      chain.passes.forEach((pass, i) => {
        const { name, kind, values, at } = effects[i]!;
        const last = i === chain.passes.length - 1;
        pass.source.value = shown;
        if (pass.remember !== undefined) {
          const memory = memoryOf(name);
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
          if (dt > 0) [memory.last, memory.spare] = [memory.spare, memory.last];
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
      return false;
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
}
