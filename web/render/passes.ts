// How each effect is drawn (src/library/effects.ts), and one pass of one: used
// for the finished picture (effects.ts) and for a layer that changes what is
// beneath it (layers.ts).

import * as THREE from "three/webgpu";
import { abs, atan, clamp, cos, dFdx, dFdy, dot, exp, float, fract, length, log, max, mix, mod, pow, round, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import BloomNode from "three/examples/jsm/tsl/display/BloomNode.js";
import { decoded, encoded } from "./blends.ts";

export type Vec2 = THREE.Node<"vec2">;
export type Vec3 = THREE.Node<"vec3">;
export type Vec4 = THREE.Node<"vec4">;
export type Read = THREE.TextureNode<"vec4">;
export type Float = THREE.Node<"float">;
export type Uniform = ReturnType<typeof uniform<"float", number>>;

/** What a kind's shader is given. Points are in the scene's units, y up, as the camera sees them. */
export interface Given {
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
export interface Kept {
  /** What it remembers now. `lastAt` is what it remembered, black beyond its edge; `keep`, the share left of it. */
  readonly draw: (given: Given & { readonly lastAt: (point: Vec2) => Vec4; readonly keep: Uniform }) => Vec4;
  /** The share of the last memory left after `dt` seconds. */
  readonly keep: (values: Readonly<Record<string, number>>, dt: number) => number;
}

export interface Drawn {
  readonly kept?: Kept;
  /** The picture it gives; `kept` is what it remembers here. */
  readonly output: (given: Given & { readonly kept: Vec4; readonly glow: (strength: Float, spread: Float, threshold: Float) => Vec4 }) => Vec4;
}

/** How each kind is drawn. */
export const DRAWN: Readonly<Record<string, Drawn>> = {
  adjust: {
    output({ here, pictureAt, knobs }) {
      const was = pictureAt(here).toVar();
      // A body's edge by the colour it has, not how much of it is there; light, which covers nothing, by how bright it is.
      const cover = mix(1, max(was.a, 1e-4), step(max(was.r, max(was.g, was.b)), was.a.add(1e-4))).toVar();
      const seen = clamp(encoded(was.rgb.div(cover) as unknown as Vec3).mul(knobs.brightness!), 0, 1).toVar();
      // An S that keeps black, middle grey and white: nothing stays nothing.
      const up = pow(seen, vec3(knobs.contrast!)).toVar();
      const apart = up.div(max(up.add(pow(seen.oneMinus(), vec3(knobs.contrast!))), 1e-5)).toVar();
      const grey = dot(apart, vec3(0.3, 0.59, 0.11));
      const vivid = mix(vec3(grey), apart, knobs.saturation!);
      // Turned about the greys, in the plane of the colour wheel (YIQ).
      const turn = knobs.hue!.mul(Math.PI / 180);
      const y = dot(vivid, vec3(0.299, 0.587, 0.114));
      const i = dot(vivid, vec3(0.595716, -0.274453, -0.321263));
      const q = dot(vivid, vec3(0.211456, -0.522591, 0.311135));
      const [a, b] = [i.mul(cos(turn)).sub(q.mul(sin(turn))), i.mul(sin(turn)).add(q.mul(cos(turn)))];
      const turned = vec3(y.add(a.mul(0.9563)).add(b.mul(0.621)), y.sub(a.mul(0.2721)).sub(b.mul(0.6474)), y.sub(a.mul(1.107)).add(b.mul(1.7046)));
      return mix(was, vec4(decoded(turned as unknown as Vec3).mul(cover), was.a), knobs.mix!) as unknown as Vec4;
    },
  },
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
  contour: {
    output({ here, pictureAt, knobs }) {
      const was = pictureAt(here).toVar();
      const light = dot(was.rgb, vec3(0.2126, 0.7152, 0.0722)).toVar();
      // As heights, how many times over the level it is, and under: what fades evenly has lines evenly apart,
      // and of two lights that add up, the lines round one become the lines round both.
      const high = log(max(light, 1e-7).div(max(knobs.level!, 1e-4))).toVar();
      const steep = max(length(vec2(dFdx(high), dFdy(high))), 1e-5).toVar();
      const inside = smoothstep(steep.negate(), steep, high).toVar();
      // Not where a light is cut off, its last too faint to see: a step there is no edge.
      const edge = smoothstep(1, 2.8, abs(high).div(steep)).oneMinus().mul(step(abs(high), 1.5));
      // Its colour, as bright whatever its height.
      const colour = was.rgb.div(max(light, 1e-7)).mul(0.36).toVar();
      const pale = mix(colour, vec3(0.8), 0.45);
      // A line about a point wide wherever it is; closer than they can be told apart, none.
      const apart = steep.mul(knobs.lines!).toVar();
      const near = abs(fract(high.mul(knobs.lines!).add(knobs.slide!)).sub(0.5)).mul(2);
      const line = smoothstep(0, max(apart.mul(2.8), 1e-4), near).oneMinus().mul(smoothstep(0.25, 0.8, apart).oneMinus()).mul(step(0.01, knobs.lines!)).mul(smoothstep(-6.3, -3.8, high)).toVar();
      const faint = exp(high.mul(0.5)).toVar();
      const outside = colour.mul(faint.mul(faint).mul(0.34).add(faint.mul(0.05))).add(colour.mul(line.mul(faint).mul(1.5)));
      const body = colour.mul(clamp(high, 0, 2.5).mul(0.42).add(0.42)).mul(knobs.filled!).add(pale.mul(line.mul(0.55)));
      const drawn = mix(outside, body, inside).add(pale.mul(edge));
      return mix(was, vec4(drawn, max(inside.mul(knobs.filled!), edge)), knobs.mix!) as unknown as Vec4;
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
    output: ({ here, pictureAt, glow, knobs }) => pictureAt(here).add(vec4(glow(knobs.amount!.mul(knobs.mix!) as unknown as Float, knobs.spread!, knobs.threshold!).rgb, 0)) as unknown as Vec4,
  },
};

/** One effect's pass: its knobs, and the picture it gives. */
export interface Pass {
  /** The picture it reads. */
  readonly source: { value: THREE.Texture };
  readonly knobs: Readonly<Record<string, Uniform>>;
  readonly centre: { readonly value: THREE.Vector2 };
  readonly keep: Uniform;
  /** Draws what it remembers, from what it did. */
  readonly remember?: THREE.QuadMesh;
  readonly last: { value: THREE.Texture };
  /** The view `last` was drawn in: its corner, its size, and how far it is turned from this one, as a cosine and a sine. */
  readonly was: { readonly corner: { readonly value: THREE.Vector2 }; readonly size: { readonly value: THREE.Vector2 }; readonly turn: { readonly value: THREE.Vector2 } };
  readonly now: { value: THREE.Texture };
  readonly blooms: readonly Glow[];
  readonly output: Vec4;
}

/** How far, in points of the screen, bloom's widest blur can be seen. */
export const GLOW_REACH = 420;

/** Pixels a point the glow is blurred at. A blur has no detail to lose, and at half it is a quarter of the pixels. */
export const GLOW_PIXELS = 0.5;

/**
 * three's bloom, made for one pixel a point: at fewer, each of its blurs
 * reaches as many fewer pixels, so the glow is as wide on the screen.
 */
class Glow extends BloomNode {
  /** Blurred each time it is drawn, not once a frame: several layers may each glow, of one pass. */
  readonly updateBeforeType = THREE.NodeUpdateType.RENDER;
  // Not in three's types: BloomNode.js makes each of its five blurs here.
  _getSeparableBlurMaterial(context: unknown, reach: number): THREE.NodeMaterial {
    const made = (BloomNode.prototype as unknown as { _getSeparableBlurMaterial(context: unknown, reach: number): THREE.NodeMaterial })._getSeparableBlurMaterial;
    return made.call(this, context, reach * GLOW_PIXELS);
  }
  /** Whether its blurs are made: as what reads it is first compiled. */
  get made(): boolean {
    return (this as unknown as { _highPassFilterMaterial: unknown })._highPassFilterMaterial !== null;
  }
}

/** The most light a picture is taken to hold, and the least that is seen: under one step of 8 bits, in linear light. */
export const BRIGHTEST = 4;
export const UNSEEN = 1 / 255 / 12.92;

/** A picture drawn over a whole target. */
export const quadOf = (output: Vec4) => {
  const material = new THREE.NodeMaterial();
  material.fragmentNode = output;
  material.depthTest = material.depthWrite = false;
  return new THREE.QuadMesh(material);
};
/** Where the pictures its passes read and draw are in the scene: all of them the same. */
export interface Passes {
  /** The scene's units at a picture's bottom left, y up, its size in them, and the seconds since the last. */
  readonly corner: { readonly value: THREE.Vector2 };
  readonly size: { readonly value: THREE.Vector2 };
  readonly seconds: { value: number };
  /** The passes of an effect of this kind, reading `from` until told otherwise. */
  passOf(kind: string, from: THREE.Texture): Pass;
}

/** A place in the scene, y down, as a camera turned by `turn` radians sees it. */
export function turnedAt(at: { readonly x: number; readonly y: number }, turn: number): { x: number; y: number } {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x: at.x * cos - at.y * sin, y: at.x * sin + at.y * cos };
}

/** The view a picture was drawn in: the scene's units at its corners, y up, and how far the camera was turned, in radians. */
export interface ViewSeen {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  readonly turn: number;
}
export const viewOf = (camera: THREE.OrthographicCamera): ViewSeen => ({ left: camera.left, bottom: camera.bottom, width: camera.right - camera.left, height: camera.top - camera.bottom, turn: camera.rotation.z });

/** Tell `pass` the view what it remembers was drawn in (`was`; none yet: as now), so it stays where it was in the scene as the camera moves. */
export function seeFrom({ was: { corner, size, turn } }: Pass, was: ViewSeen | undefined, camera: THREE.OrthographicCamera): void {
  const now = viewOf(camera);
  const { left, bottom, width, height, turn: turned } = was ?? now;
  corner.value.set(left, bottom);
  size.value.set(width, height);
  turn.value.set(Math.cos(now.turn - turned), Math.sin(now.turn - turned));
}

/** Give `pass` its knobs for now: `values`, centred at `at`, y down, on a screen of `ratio` pixels a point, seen by a camera turned by `turn` radians. */
export function setPass({ knobs, centre, blooms }: Pass, values: Readonly<Record<string, number>>, at: { readonly x: number; readonly y: number }, ratio: number, turn = 0): void {
  for (const name in values) knobs[name]!.value = values[name]!;
  // Placed in the frame of what carries it.
  if ("x" in values && "y" in values) {
    const { x, y } = turnedAt({ x: values.x! + at.x, y: values.y! + at.y }, turn);
    [knobs.x!.value, knobs.y!.value] = [x, y];
    if ("angle" in values) knobs.angle!.value = values.angle! + (turn * 180) / Math.PI;
  }
  const { x, y } = turnedAt(at, turn);
  centre.value.set(x, -y);
  // As wide on any screen: blurred at so many pixels a point.
  for (const node of blooms) node.setResolutionScale(GLOW_PIXELS / ratio);
}

export function createPasses(): Passes {
  const corner = uniform(new THREE.Vector2());
  const size = uniform(new THREE.Vector2(1, 1));
  const seconds = uniform(0) as Uniform;
  // From a picture's top left, y down, to the scene's units, y up.
  const here = corner.add(vec2(uv().x, uv().y.oneMinus()).mul(size)) as unknown as Vec2;
  const at = (from: Read, itsCorner: THREE.Node<"vec2"> = corner, itsSize: THREE.Node<"vec2"> = size) => (point: Vec2) => {
    const share = point.sub(itsCorner).div(itsSize);
    const place = vec2(share.x, share.y.oneMinus());
    const within = step(0, place.x).mul(step(place.x, 1)).mul(step(0, place.y)).mul(step(place.y, 1));
    return from.sample(place).mul(within) as unknown as Vec4;
  };

  const passOf = (kind: string, from: THREE.Texture): Pass => {
    const draw = Object.hasOwn(DRAWN, kind) ? DRAWN[kind] : undefined;
    if (draw === undefined) throw new Error(`no effect is drawn as "${kind}"`);
    const knobs: Record<string, Uniform> = new Proxy({} as Record<string, Uniform>, {
      get: (all, name) => (typeof name === "string" ? (all[name] ??= uniform(0) as Uniform) : undefined),
    });
    const centre = uniform(new THREE.Vector2());
    const keep = uniform(0) as Uniform;
    const source: Read = texture(from);
    // Which of its memory's two pictures each reads is set as it is drawn.
    const last: Read = texture(from);
    const now: Read = texture(from);
    const was = { corner: uniform(new THREE.Vector2()), size: uniform(new THREE.Vector2(1, 1)), turn: uniform(new THREE.Vector2(1, 0)) };
    const lastIn = at(last, was.corner, was.size);
    /** What it remembers of a point of this view: where that point was in the view it was drawn in. */
    const lastAt = (point: Vec2) => lastIn(vec2(point.x.mul(was.turn.x).sub(point.y.mul(was.turn.y)), point.x.mul(was.turn.y).add(point.y.mul(was.turn.x))) as unknown as Vec2);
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
      source, knobs, centre, keep, last, was, now, blooms, output,
      ...(draw.kept === undefined ? {} : { remember: quadOf(draw.kept.draw({ ...given, lastAt, keep })) }),
    };
  };
  return { corner, size, seconds, passOf };
}
