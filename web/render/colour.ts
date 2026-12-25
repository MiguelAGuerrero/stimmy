// Colour for the renderer: patches work in OKLCH, a perceptual space where
// lightness, chroma (how vivid) and hue are separate channels, so each can be
// modulated on its own and mixes stay vivid. The renderer converts to the
// linear RGB the shader works in.
//
//   l: lightness, 0 (black) to 1 (white)
//   c: chroma, 0 (grey) up to about 0.37 for the most vivid displayable colours
//   h: hue in degrees; any number, read around the circle (370 is 10)

export interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** Linear RGB, each 0 to 1: what the shader receives. */
export type LinearRgb = [number, number, number];

function oklabToLinear(l: number, a: number, b: number): LinearRgb {
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

function linearToOklch([r, g, b]: LinearRgb): Oklch {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

const inGamut = (rgb: LinearRgb) => rgb.every((v) => v >= -1e-6 && v <= 1 + 1e-6);

function atChroma(l: number, c: number, h: number): LinearRgb {
  const radians = (h * Math.PI) / 180;
  return oklabToLinear(l, c * Math.cos(radians), c * Math.sin(radians));
}

/**
 * The linear RGB for an OKLCH colour. A colour too vivid for the screen keeps
 * its lightness and hue and loses chroma until it fits, so any channel values
 * a patch produces give a valid colour.
 */
export function oklchToLinear(colour: Oklch): LinearRgb {
  const l = Math.min(1, Math.max(0, colour.l));
  let c = Math.max(0, colour.c);
  let rgb = atChroma(l, c, colour.h);
  if (!inGamut(rgb)) {
    let low = 0;
    for (let i = 0; i < 20; i++) {
      const mid = (low + c) / 2;
      if (inGamut(atChroma(l, mid, colour.h))) low = mid;
      else c = mid;
    }
    rgb = atChroma(l, low, colour.h);
  }
  return rgb.map((v) => Math.min(1, Math.max(0, v))) as LinearRgb;
}

/** A CSS hex colour such as "#ff0000" as OKLCH: how named colours enter a patch. */
export function hexToOklch(hex: string): Oklch {
  const n = parseInt(hex.replace("#", ""), 16);
  const channel = (shift: number) => {
    const v = ((n >> shift) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return linearToOklch([channel(16), channel(8), channel(0)]);
}

/**
 * How far to turn hue `from` to reach hue `to` the short way round, from -180
 * to 180 degrees. Adding it to `from` gives a hue equal to `to` on the circle,
 * so a straight-line mix between them never sweeps through every other colour.
 */
export function hueTowards(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Where `from` must move to reach `to` in each channel, hue the short way round. */
export function colourChange(from: Oklch, to: Oklch): Oklch {
  return { l: to.l - from.l, c: to.c - from.c, h: hueTowards(from.h, to.h) };
}

/** A linear channel as the screen is given it, 0 to 1. */
export const linearToScreen = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** An OKLCH colour as a CSS hex colour, brought into the screen's gamut: how a colour input shows one. */
export function oklchToHex(colour: Oklch): string {
  const byte = (v: number) => Math.round(255 * linearToScreen(v));
  return `#${oklchToLinear(colour).map((v) => byte(v).toString(16).padStart(2, "0")).join("")}`;
}
