// How each blend mode is worked out (docs/layers-plan.md), named as the
// library names it (src/library/blends.ts): the layer's colour and the colour
// beneath it, both as the screen holds them (sRGB, 0 to 1), as photo editors
// do, so Overlay turns at the grey the eye calls middle.
//
// Written twice: for the shader, and in plain numbers as the reference its
// tests hold (test/layers.test.ts) and the shader is checked against.

import type * as THREE from "three/webgpu";
import { abs, clamp, dot, float, Fn, If, max, min, mix, pow, sqrt, step, vec3, vec4 } from "three/tsl";
import { BLENDS } from "../../src/library/index.ts";

type Vec3 = THREE.Node<"vec3">;
type Vec4 = THREE.Node<"vec4">;
type Num = THREE.Node<"float">;
export type Rgb = readonly [number, number, number];

/** The modes in the shader's order: covering and adding need no shader, the rest are worked out against what is beneath. */
export const MODES: readonly string[] = Object.keys(BLENDS);

// ---------------------------------------------------------------- the reference

const by = (b: Rgb, s: Rgb, one: (b: number, s: number) => number): Rgb => [one(b[0], s[0]), one(b[1], s[1]), one(b[2], s[2])];
const hardOf = (b: number, s: number) => (s < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s));
const lumOf = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const satOf = (c: Rgb) => Math.max(...c) - Math.min(...c);
const litTo = (c: Rgb, to: number): Rgb => {
  const d = to - lumOf(c);
  let out = c.map((v) => v + d);
  const [least, most] = [Math.min(...out), Math.max(...out)];
  if (least < 0) out = out.map((v) => to + ((v - to) * to) / (to - least));
  if (most > 1) out = out.map((v) => to + ((v - to) * (1 - to)) / (most - to));
  return out as unknown as Rgb;
};
const vividTo = (c: Rgb, to: number): Rgb => {
  const [least, most] = [Math.min(...c), Math.max(...c)];
  return (most > least ? c.map((v) => ((v - least) * to) / (most - least)) : [0, 0, 0]) as unknown as Rgb;
};

/** `s` over `b` in each mode, opaque, both encoded: the W3C's formulas (Compositing and Blending), and Photoshop's Subtract. */
export const REFERENCE: Readonly<Record<string, (b: Rgb, s: Rgb) => Rgb>> = {
  normal: (_, s) => s,
  darken: (b, s) => by(b, s, Math.min),
  multiply: (b, s) => by(b, s, (x, y) => x * y),
  burn: (b, s) => by(b, s, (x, y) => (x >= 1 ? 1 : y <= 0 ? 0 : 1 - Math.min(1, (1 - x) / y))),
  lighten: (b, s) => by(b, s, Math.max),
  screen: (b, s) => by(b, s, (x, y) => x + y - x * y),
  add: (b, s) => by(b, s, (x, y) => Math.min(1, x + y)),
  dodge: (b, s) => by(b, s, (x, y) => (x <= 0 ? 0 : y >= 1 ? 1 : Math.min(1, x / (1 - y)))),
  overlay: (b, s) => by(b, s, (x, y) => hardOf(y, x)),
  soft: (b, s) => by(b, s, (x, y) => (y <= 0.5 ? x - (1 - 2 * y) * x * (1 - x) : x + (2 * y - 1) * ((x <= 0.25 ? ((16 * x - 12) * x + 4) * x : Math.sqrt(x)) - x))),
  hard: (b, s) => by(b, s, hardOf),
  difference: (b, s) => by(b, s, (x, y) => Math.abs(x - y)),
  exclusion: (b, s) => by(b, s, (x, y) => x + y - 2 * x * y),
  subtract: (b, s) => by(b, s, (x, y) => Math.max(0, x - y)),
  hue: (b, s) => litTo(vividTo(s, satOf(b)), lumOf(b)),
  saturation: (b, s) => litTo(vividTo(b, satOf(s)), lumOf(b)),
  colour: (b, s) => litTo(s, lumOf(b)),
  luminosity: (b, s) => litTo(b, lumOf(s)),
};

// ---------------------------------------------------------------- the shader

export const encoded = (c: Vec3): Vec3 => {
  const v = clamp(c, 0, 1);
  return mix(v.mul(12.92), pow(v, vec3(1 / 2.4)).mul(1.055).sub(0.055), step(0.0031308, v)) as unknown as Vec3;
};
export const decoded = (c: Vec3): Vec3 => {
  const v = clamp(c, 0, 1);
  return mix(v.div(12.92), pow(v.add(0.055).div(1.055), vec3(2.4)), step(0.04045, v)) as unknown as Vec3;
};
const least = (c: Vec3): Num => min(c.x, min(c.y, c.z)) as unknown as Num;
const most = (c: Vec3): Num => max(c.x, max(c.y, c.z)) as unknown as Num;
const lum = (c: Vec3): Num => dot(c, vec3(0.3, 0.59, 0.11)) as unknown as Num;
const sat = (c: Vec3): Num => most(c).sub(least(c)) as unknown as Num;
const lit = (from: Vec3, to: Num): Vec3 => {
  const c = from.add(to.sub(lum(from))).toVar() as unknown as Vec3;
  const [low, high] = [least(c).toVar(), most(c).toVar()];
  If(low.lessThan(0), () => {
    (c as unknown as { assign(v: unknown): void }).assign(vec3(to).add(c.sub(vec3(to)).mul(to.div(to.sub(low)))));
  });
  If(high.greaterThan(1), () => {
    (c as unknown as { assign(v: unknown): void }).assign(vec3(to).add(c.sub(vec3(to)).mul(float(1).sub(to).div(high.sub(to)))));
  });
  return c;
};
const vivid = (c: Vec3, to: Num): Vec3 => c.sub(vec3(least(c))).mul(to.div(max(sat(c), 1e-5))) as unknown as Vec3;
const hard = (b: Vec3, s: Vec3): Vec3 => mix(b.mul(s).mul(2), vec3(1).sub(vec3(1).sub(b).mul(vec3(1).sub(s)).mul(2)), step(0.5, s)) as unknown as Vec3;

const SHADED: Readonly<Record<string, (b: Vec3, s: Vec3) => Vec3>> = {
  normal: (_, s) => s,
  darken: (b, s) => min(b, s) as unknown as Vec3,
  multiply: (b, s) => b.mul(s) as unknown as Vec3,
  burn: (b, s) => mix(vec3(1).sub(min(vec3(1), vec3(1).sub(b).div(max(s, 1e-5)))), vec3(1), step(1, b)) as unknown as Vec3,
  lighten: (b, s) => max(b, s) as unknown as Vec3,
  screen: (b, s) => b.add(s).sub(b.mul(s)) as unknown as Vec3,
  add: (b, s) => min(vec3(1), b.add(s)) as unknown as Vec3,
  dodge: (b, s) => min(vec3(1), b.div(max(vec3(1).sub(s), 1e-5))) as unknown as Vec3,
  overlay: (b, s) => hard(s, b),
  soft: (b, s) => {
    const deep = mix(b.mul(16).sub(12).mul(b).add(4).mul(b), sqrt(b), step(0.25, b));
    return mix(b.sub(vec3(1).sub(s.mul(2)).mul(b).mul(vec3(1).sub(b))), b.add(s.mul(2).sub(1).mul(deep.sub(b))), step(0.5, s)) as unknown as Vec3;
  },
  hard,
  difference: (b, s) => abs(b.sub(s)) as unknown as Vec3,
  exclusion: (b, s) => b.add(s).sub(b.mul(s).mul(2)) as unknown as Vec3,
  subtract: (b, s) => max(vec3(0), b.sub(s)) as unknown as Vec3,
  hue: (b, s) => lit(vivid(s, sat(b)), lum(b)),
  saturation: (b, s) => lit(vivid(b, sat(s)), lum(b)),
  colour: (b, s) => lit(s, lum(b)),
  luminosity: (b, s) => lit(b, lum(s)),
};

/** Light has no cover of its own: it is there by how bright it is. */
export const there = (c: Vec4): Vec4 => vec4(c.rgb, clamp(max(c.a, most(c.rgb as unknown as Vec3)), 0, 1)) as unknown as Vec4;

/**
 * The layer `source` (premultiplied, linear, already faded) blended with what is `beneath` it by the
 * mode numbered `mode` in `MODES`: where only one of them is, that one's own colour.
 */
export const blended = Fn(([source, beneath, mode]: [Vec4, Vec4, Num]) => {
  const s = there(source).toVar();
  const b = there(beneath).toVar();
  const over = encoded(b.rgb.div(max(b.a, 1e-4)) as unknown as Vec3).toVar() as unknown as Vec3;
  const with_ = encoded(s.rgb.div(max(s.a, 1e-4)) as unknown as Vec3).toVar() as unknown as Vec3;
  const met = vec3(0).toVar();
  let chain: ReturnType<typeof If> | undefined;
  MODES.forEach((name, i) => {
    const draw = () => {
      met.assign(SHADED[name]!(over, with_));
    };
    const is = mode.lessThan(i + 0.5);
    chain = chain === undefined ? If(is, draw) : chain.ElseIf(is, draw);
  });
  const both = decoded(met as unknown as Vec3);
  return vec4(s.rgb.mul(b.a.oneMinus()).add(both.mul(s.a).mul(b.a)).add(b.rgb.mul(s.a.oneMinus())), s.a.add(b.a).sub(s.a.mul(b.a)));
}) as unknown as (source: Vec4, beneath: Vec4, mode: Num) => Vec4;

/**
 * `source` laid on what is `beneath` it and nowhere else: a layer clipped
 * inside another. What is beneath is taken as whole where it is, so the edge
 * and the cover stay its own.
 */
export const blendedInside = Fn(([source, beneath, mode]: [Vec4, Vec4, Num]) => {
  const cover = there(beneath).a.toVar();
  const met = blended(source, vec4(beneath.rgb.div(max(cover, 1e-4)), 1) as unknown as Vec4, mode);
  return vec4(met.rgb.mul(cover), beneath.a);
}) as unknown as (source: Vec4, beneath: Vec4, mode: Num) => Vec4;
