// Effects: the picture, once drawn, transformed before it is shown
// (docs/effects-plan.md). An effect sees pixels, never shapes, so what it
// costs depends on the screen, not on how much the scene holds.
//
// With no effect to do, the scene is drawn straight to the screen, as ever.
// Otherwise it is drawn into a picture off screen, in linear light that may
// go above 1 (half floats), and each effect in turn reads the last picture
// and gives the next; the last one gives the screen its colours.
//
// One entry a kind (`DRAWN`), named as the library names it
// (src/library/effects.ts): the numbers its shader takes, and the shader.

import * as THREE from "three/webgpu";
import { abs, atan, cos, float, Fn, length, max, mix, mod, round, sin, step, texture, uniform, uv, vec2, vec4 } from "three/tsl";
import { effectProperties, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

type Vec2 = THREE.Node<"vec2">;
type Vec4 = THREE.Node<"vec4">;
type Uniform = ReturnType<typeof uniform<"float", number>>;

/** An effect to do now: its kind, its knobs' values, and where its entity's centre is in the scene. */
export interface EffectNow {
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
  readonly knobs: Readonly<Record<string, Uniform>>;
}

/** How each kind is drawn. */
export const DRAWN: Readonly<Record<string, (given: Given) => Vec4>> = {
  kaleidoscope({ here, pictureAt, knobs }) {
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
};

/** The effects of `definition` that show, in order, from its exposed `values`: one switched off, or whose mix is 0, is left out. */
export function effectsNow(definition: EntityDefinition, values: Readonly<Record<string, number>>, at: EffectNow["at"], registry: Registry): EffectNow[] {
  const out: EffectNow[] = [];
  for (const [name, use] of Object.entries(definition.effects ?? {})) {
    if (use.off === true) continue;
    const own = Object.fromEntries(Object.keys(effectProperties(use, registry)).map((key) => [key, values[`${name}.${key}`]!]));
    if (own.mix! > 0) out.push({ kind: use.kind, values: own, at });
  }
  return out;
}

export interface Picture {
  /** Draw `stage`, and do `effects` to it in order, on the screen. */
  render(stage: THREE.Scene, camera: THREE.OrthographicCamera, effects: readonly EffectNow[]): void;
  dispose(): void;
}

/** One effect's pass: its knobs, and the picture it gives. */
interface Pass {
  readonly knobs: Readonly<Record<string, Uniform>>;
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

export function createPicture(renderer: THREE.WebGPURenderer): Picture {
  // Two pictures, turn about: each pass reads one and draws the other.
  const pictures = [0, 1].map(() => new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })) as [THREE.RenderTarget, THREE.RenderTarget];
  const corner = uniform(new THREE.Vector2());
  const size = uniform(new THREE.Vector2(1, 1));
  const chains = new Map<string, Chain>();
  const pixels = new THREE.Vector2();

  const passOf = (kind: string, from: THREE.RenderTarget): Pass => {
    const draw = Object.hasOwn(DRAWN, kind) ? DRAWN[kind] : undefined;
    if (draw === undefined) throw new Error(`no effect is drawn as "${kind}"`);
    const knobs: Record<string, Uniform> = new Proxy({} as Record<string, Uniform>, {
      get: (all, name) => (typeof name === "string" ? (all[name] ??= uniform(0)) : undefined),
    });
    const output = Fn(() => {
      // From the picture's top left, y down, to the scene's units, y up.
      const here = corner.add(vec2(uv().x, uv().y.oneMinus()).mul(size)) as unknown as Vec2;
      const pictureAt = (point: Vec2) => {
        const share = point.sub(corner).div(size);
        const at = vec2(share.x, share.y.oneMinus());
        const within = step(0, at.x).mul(step(at.x, 1)).mul(step(0, at.y)).mul(step(at.y, 1));
        return texture(from.texture, at).mul(within) as unknown as Vec4;
      };
      return draw({ here, pictureAt, knobs });
    })() as unknown as Vec4;
    return { knobs, output };
  };

  const chainOf = (kinds: readonly string[]): Chain => {
    const key = kinds.join(" ");
    let chain = chains.get(key);
    if (chain === undefined) {
      const passes = kinds.map((kind, i) => passOf(kind, pictures[i % 2]!));
      const quads = passes.slice(0, -1).map((pass) => {
        const material = new THREE.NodeMaterial();
        material.fragmentNode = pass.output;
        material.depthTest = material.depthWrite = false;
        return new THREE.QuadMesh(material);
      });
      // The page's own background is black: the last picture covers the screen.
      const last = new THREE.RenderPipeline(renderer, vec4(passes.at(-1)!.output.rgb, 1));
      chains.set(key, (chain = { passes, quads, last }));
    }
    return chain;
  };

  return {
    render(stage, camera, effects) {
      if (effects.length === 0) return renderer.render(stage, camera);
      renderer.getDrawingBufferSize(pixels);
      for (const picture of pictures) if (picture.width !== pixels.x || picture.height !== pixels.y) picture.setSize(pixels.x, pixels.y);
      corner.value.set(camera.left, camera.bottom);
      size.value.set(camera.right - camera.left, camera.top - camera.bottom);
      const chain = chainOf(effects.map((effect) => effect.kind));
      chain.passes.forEach(({ knobs }, i) => {
        const { values, at } = effects[i]!;
        for (const name in values) knobs[name]!.value = values[name]!;
        // Placed in the frame of what carries it.
        if ("x" in values) knobs.x!.value = values.x! + at.x;
        if ("y" in values) knobs.y!.value = values.y! + at.y;
      });
      renderer.setRenderTarget(pictures[0]);
      renderer.render(stage, camera);
      chain.quads.forEach((quad, i) => {
        renderer.setRenderTarget(pictures[(i + 1) % 2]!);
        quad.render(renderer);
      });
      renderer.setRenderTarget(null);
      chain.last.render();
    },
    dispose() {
      for (const picture of pictures) picture.dispose();
      for (const chain of chains.values()) {
        for (const quad of chain.quads) (quad.material as THREE.Material).dispose();
        chain.last.dispose();
      }
      chains.clear();
    },
  };
}
