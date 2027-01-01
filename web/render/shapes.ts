// Shapes: how the renderer draws each component kind, by the kind's name. What
// a kind's properties are is said once, by the kind (src/library/components.ts);
// a shape says how one component of that kind is drawn:
//
//   pack    writes the component's instance, from its values, into a row of
//           the instance buffer (draw.ts): where it is, how far it reaches,
//           its colour and four numbers of its own
//   shade   its colour at a point, from that row, in the one shader every
//           kind shares
//
// Every shape is a signed distance field in CSS pixels, on a square just large
// enough for it. Colours are premultiplied: a body (a disc, a polygon) gives
// its colour times its cover and its cover as alpha, and is laid over what is
// beneath; a light (a glow, a ring, a line) gives its colour and no alpha, so
// it adds. One blend, premultiplied "over", does both (draw.ts), so every
// kind is drawn in one call. Blending happens in linear light before the
// output's conversion to sRGB, so this is the same as blending each kind in
// its own way. A shape's `angle` is its turn in degrees, clockwise on the
// screen, as laid out (its parents' turns added).

import { abs, atan, clamp, cos, dot, exp, float, floor, fract, If, length, Loop, max, min, mix, PI, pow, sign as signs, sin, smoothstep, sqrt, step, texture, TWO_PI, uniform, vec2, vec4 } from "three/tsl";
import { cornerAt, cornerCount, CORNERS_MOST, FILMS, formPeak, IMAGE_FRAMES, IMAGES, RIBBON_POINTS, roundedCorners, sheetOf, SIDE_CURVES, sideOf, sideReach, SURFACES } from "../../src/library/index.ts";
import type { Node } from "three/webgpu";
import { IMAGE_SIZE, imageAt, imageTexture, layerOf } from "./images.ts";

/**
 * The floats in one instance's row: where (x, y up, extent, kind), colour
 * (OKLCH l, c, h, and alpha: converted in the shader, colour-node.ts), four
 * of the kind's own, its frame (its stretch, its turn's cosine and sine,
 * and how it is laid down, `laidAs`), which `packFrame` writes for every kind,
 * its edge (how round its corners are, how thick its stroke is, how far it is
 * blurred, and how tall the box it is drawn in is, for its width), and its
 * stroke's colour (OKLCH), and how hollow it is (0 filled, 1 only its stroke).
 */
export const ROW = 24;

/** The floats a kind with `corners` has besides its row: x and y of each, then the side that ends at each (`sideCode`). */
export const CORNER_ROW = CORNERS_MOST * 3;

/** A side as one float: its curve times 4, and its bend, from -1 to 1. */
const sideCode = (side: { curve: number; bend: number }): number => side.curve * 4 + side.bend;

/** A component's values as `pack` reads them: its own names, lengths scaled, its reach as laid out, its `angle`. */
export type Values = Readonly<Record<string, number>>;

type Num = Node<"float">;

/** A corner in the shader, and the side that ends at it, as `sideCode` writes it. */
export interface Corner {
  readonly at: Node<"vec2">;
  readonly side: Num;
}

/** What a body does at its edge, in the shader. */
export interface Edge {
  readonly rounding: Num;
  readonly stroke: Num;
  readonly blur: Num;
  /** How much of what is inside its stroke shows, 0 to 1. */
  readonly filled: Num;
  /** The stroke's colour, linear RGB. */
  readonly line: Node<"vec3">;
}

export interface ShapeKind {
  /**
   * Write its row at `o` in `out`: x and y (scene pixels, y down: the row
   * holds y up), the extent of its square from its centre, colour and alpha,
   * and its own four numbers. The kind's number (out[o + 3]) is draw.ts's.
   * One that may be long and thin says how far it goes by itself (`within`), and is drawn in a box no larger.
   */
  pack(values: Values, x: number, y: number, out: Float32Array, o: number): void;
  /**
   * For a kind whose shape is a list of corners, too many for its row: write
   * them at `o` in `out`, in pixels from its centre, y up, stretched but not
   * turned, then the side ending at each. Corners it does not use repeat its
   * last, their sides straight. draw.ts keeps them in
   * a buffer of their own, made only for a scene that has such a kind.
   */
  corners?(values: Values, out: Float32Array, o: number): void;
  /** It is drawn from the images (images.ts), which only a scene that has such a kind asks for: its shader reads them. */
  readonly imaged?: true;
  /**
   * Its premultiplied colour at `p`, from its colour (linear RGB and alpha),
   * its own numbers, its edge and, if it writes them, its corners. `p` is in its own
   * frame, unturned and unstretched: pixels from its centre, y up. One with a
   * `stretch` measures its distances with `apart`, so its edge is as soft and
   * its line as thick all the way round.
   */
  shade(p: Node<"vec2">, colour: Node<"vec4">, own: Node<"vec4">, stretch: Num, edge: Edge, corners: readonly Corner[]): Node<"vec4">;
}

/** Say how far a shape itself goes, across and down from its centre before its stretch: the rest of its extent is a margin round it. After `head`. */
function within(out: Float32Array, o: number, across: number, down: number): void {
  out[o + 23] = across;
  out[o + 19] = down;
}

/** Write the frame `shade` is given its point in, from a component's values: its stretch and turn; its square widened to hold it. */
export function packFrame(values: Values, out: Float32Array, o: number): void {
  const stretch = Math.max(0.01, values.stretch ?? 1);
  const turn = ((values.angle ?? 0) * Math.PI) / 180;
  // Its square, or a box as wide and as tall as it is: a long thin shape is not painted over a square of its length.
  if (out[o + 19]! >= 0) {
    const margin = out[o + 2]! - out[o + 23]!;
    const [wide, tall] = [out[o + 23]! * stretch + margin, out[o + 19]! + margin];
    out[o + 2] = Math.max(wide, tall);
    out[o + 19] = tall / wide;
  } else {
    out[o + 2]! *= Math.max(1, stretch);
    out[o + 19] = 1;
  }
  out[o + 23] = 1 - Math.min(1, Math.max(0, values.fillAmount ?? 1));
  out[o + 12] = stretch;
  out[o + 13] = Math.cos(turn);
  out[o + 14] = Math.sin(turn);
  out[o + 15] = laidAs(0, 1);
  out[o + 17] = Math.max(0, values.strokeWidth ?? 0);
  out[o + 18] = 0;
  if (values.strokeWidth! > 0) {
    out[o + 20] = values["stroke.l"]!;
    out[o + 21] = values["stroke.c"]!;
    out[o + 22] = wrap(values["stroke.h"]!, 360);
  }
}

/** Whether a component's values give it a shadow. */
export const casts = (values: Values): boolean => values.shadowAmount! > 0;

/** Make a row written for a component its shadow's: the same shape, moved, blurred and in the shadow's colour. After `pack`, before `packFrame`. */
export function packShadow(values: Values, out: Float32Array, o: number): void {
  out[o]! += values.shadowX!;
  out[o + 1]! -= values.shadowY!;
  out[o + 2]! += Math.max(0, values.shadowBlur!);
  out[o + 4] = values["shadow.l"]!;
  out[o + 5] = values["shadow.c"]!;
  out[o + 6] = wrap(values["shadow.h"]!, 360);
  out[o + 7]! *= Math.min(1, values.shadowAmount!);
}
/** The same, after `packFrame`: a shadow is all one colour, and soft; a hollow shape's is its stroke's, and what is left of its fill's. */
export function blurShadow(values: Values, out: Float32Array, o: number): void {
  if (out[o + 23]! > 0) for (let k = 0; k < 3; k++) out[o + 20 + k] = out[o + 4 + k]!;
  else out[o + 17] = 0;
  out[o + 18] = Math.max(0, values.shadowBlur!);
}

/** How a shape meets what is beneath it: as its kind does, as light whatever it is, or covering, a light by how bright it is. */
export type Cover = 0 | 1 | 2;
export const [AS_IT_IS, ADDS, COVERS] = [0, 1, 2] as const;
/** A row's last float: how it covers, and its opacity (0 to 1). */
export const laidAs = (cover: Cover, opacity: number): number => cover * 2 + opacity;

/**
 * An angle wrapped into one turn, [0, `turn`): angles that only grow (a
 * clock's) reach the GPU small, as 32-bit floats, where sine and cosine are
 * exact only near zero.
 */
const wrap = (angle: number, turn: number): number => ((angle % turn) + turn) % turn;

const clampTo1 = (v: number): number => Math.min(1, Math.max(0, v));

/** A row's place, its colour as three OKLCH values (`fill.l` ...), and alpha. */
function head(out: Float32Array, o: number, x: number, y: number, extent: number, values: Values, alpha: number): void {
  out[o] = x;
  out[o + 1] = -y;
  out[o + 2] = extent;
  // Not read of one with no fill.
  out[o + 4] = values["fill.l"] ?? 0;
  out[o + 5] = values["fill.c"] ?? 0;
  out[o + 6] = wrap(values["fill.h"] ?? 0, 360);
  out[o + 7] = alpha;
  // Sharp corners; a kind that rounds them says so after.
  out[o + 16] = 0;
  // A square, unless it says it needs less (`within`).
  out[o + 19] = -1;
}

/** Light: added to what is beneath. */
const light = (rgb: Node<"vec3">): Node<"vec4"> => vec4(rgb, 0);
/** How far an edge is soft either side, in scene pixels: 1, or less where the scene is drawn enlarged, so that it stays as sharp on the screen. */
export const softness = uniform(1);
/** 1 inside a distance field's edge, 0 outside, soft over 2 pixels. */
const inside = (distance: Num): Num => smoothstep(softness, softness.negate(), distance);
/**
 * A body: its colour over what is beneath, inside `distance` of its edge, as
 * far as `shown` (0 to 1); its stroke the band just inside, over its colour,
 * which may be fainter than it or not there.
 */
const body = (colour: Node<"vec4">, distance: Num, edge: Edge, shown: Num = float(1)): Node<"vec4"> => {
  const soft = max(softness, edge.blur);
  const cover = smoothstep(soft, soft.negate(), distance).mul(colour.a).mul(shown);
  const line = smoothstep(soft.negate(), soft, distance.add(edge.stroke)).mul(clamp(edge.stroke, 0, 1));
  const fill = line.oneMinus().mul(edge.filled);
  return vec4(colour.rgb.mul(fill).add(edge.line.mul(line)).mul(cover), fill.add(line).mul(cover));
};

/**
 * How far a point is from a shape's edge, on the screen, where it is `off`
 * pixels past it before the shape is stretched: `off` over how steeply that
 * changes there once it is. It changes by `out` along the ray from the centre
 * and by `lean` across it, clockwise: 1 and 0 on a circle.
 */
const apart = (off: Num, p: Node<"vec2">, stretch: Num, lean: Num = float(0), out: Num = float(1)): Num => {
  const ray = p.div(max(length(p), 1e-6));
  const steep = vec2(ray.x.mul(out).add(lean.mul(ray.y)).div(stretch), ray.y.mul(out).sub(lean.mul(ray.x)));
  return off.div(max(length(steep), 1e-3));
};

/** A filled circle with a soft edge. Own: radius. */
const disc: ShapeKind = {
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 2, values, 1);
    within(out, o, values.radius!, values.radius!);
    out[o + 8] = values.radius!;
  },
  shade(p, colour, own, stretch, edge) {
    return body(colour, apart(length(p).sub(own.x), p, stretch), edge);
  },
};

/**
 * Soft light, added over what is beneath it: inside its radius it lightens
 * toward white (by 0.6 of its strength, at full); outside, its colour fades
 * by e every `spread` pixels. Laid over a disc of its own colour, it is the
 * disc's old look: a body whitened by glow, and a halo of glow around it.
 * With lobes, how far a point is counts for less where it reaches out.
 * Own: radius, spread, lobes, how wavy; its alpha is its strength.
 */
const glow: ShapeKind = {
  pack(values, x, y, out, o) {
    // It fades to nothing within about nine spreads of its radius.
    const wavy = Math.round(values.lobes ?? 0) > 0 ? Math.min(0.6, Math.max(0, values.wavy ?? 0)) : 0;
    head(out, o, x, y, (values.radius! + values.spread! * 9.3) * (1 + wavy), values, Math.min(1, Math.max(0, values.strength!)));
    out[o + 8] = values.radius!;
    out[o + 9] = values.spread!;
    out[o + 10] = Math.round(values.lobes ?? 0);
    out[o + 11] = wavy;
  },
  shade(p, colour, own, stretch) {
    const reaches = cos(atan(p.x, p.y.add(1e-6)).mul(own.z)).mul(own.w).add(1);
    const distance = apart(length(p).div(reaches).sub(own.x), p, stretch);
    const within = inside(distance);
    const outward = colour.rgb.mul(exp(max(distance, 0).div(own.y).negate()));
    const lighten = colour.rgb.mul(-0.6).add(0.6);
    return light(outward.mul(within.oneMinus()).add(lighten.mul(within)).mul(colour.a));
  },
};

/** Half a ring's line as it is at rest: how far past its radius the line goes, however thick. */
const RIM = 1.25;

/** A glowing outline: a line, thicker inward, plus a soft glow, faded by alpha. Own: radius, width. */
const ring: ShapeKind = {
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 60, values, values.alpha!);
    out[o + 8] = values.radius!;
    out[o + 9] = Math.max(0, values.width!);
    // What shows of it: from where, in turns from the top, for how much of one, and how thin it is there.
    const [start, end] = [clampTo1(values.strokeStart ?? 0), clampTo1(values.strokeEnd ?? 1)];
    out[o + 10] = wrap(start + (values.strokeShift ?? 0), 1);
    out[o + 11] = Math.max(0, end - start);
    out[o + 16] = clampTo1(values.strokeTaper ?? 0);
    if (end - start < 5e-4) out[o + 7] = 0;
  },
  shade(p, colour, own, stretch, edge) {
    const along = fract(atan(p.x, p.y.add(1e-6)).div(TWO_PI).sub(own.z));
    const past = along.greaterThan(own.w).select(min(along.sub(own.w), along.oneMinus()), float(0)).mul(TWO_PI).mul(own.x);
    const near = along.greaterThan(own.w).select(along.sub(own.w).lessThan(along.oneMinus()).select(float(1), float(0)), along.div(max(own.w, 1e-4)));
    const half = own.y.mul(0.5).mul(edge.rounding.mul(near.oneMinus()).oneMinus());
    // From the middle of the line, then from as far in from its edge as the middle of one at rest is; past where it ends, from there.
    const away = length(vec2(apart(length(p).sub(own.x), p, stretch).sub(half.negate().add(RIM)), past));
    const stroke = smoothstep(softness.mul(0.75).add(half), softness.mul(-0.75).add(half), away).add(exp(max(away.sub(max(half.sub(RIM), 0)), 0).mul(-1 / 10)).mul(0.35));
    return light(colour.rgb.mul(stroke.mul(colour.a)));
  },
};

/**
 * A filled shape with straight sides, a corner pointing up at turn 0: each
 * side runs from a corner (at `radius`) to the point between two corners,
 * which a polygon has at its apothem and a star draws in by `star`. Every
 * half of a corner is the same, so one side is all there is to measure; the
 * corners at its two ends are rounded by a circle that touches it (a star's
 * inner corners too), as large as the side has room for. Own: radius, sides, star.
 */
const polygon: ShapeKind = {
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 2, values, values.alpha!);
    within(out, o, values.radius!, values.radius!);
    out[o + 8] = values.radius!;
    out[o + 9] = Math.max(3, Math.round(values.sides!));
    out[o + 10] = Math.min(0.95, Math.max(0, values.star!));
    out[o + 16] = Math.max(0, values.rounding!);
  },
  shade(p, colour, own, stretch, edge) {
    // A polygon shrunk to nothing would divide nothing by nothing: work it
    // out a thousandth of a pixel across, and fade it out below a pixel
    // (`fade`), so that at 0 it covers nothing, soft edge and all.
    const [radius, sides, star] = [max(own.x, 1e-3), own.y, own.z];
    const fade = clamp(own.x, 0, 1);
    // Clockwise from up, on a world whose y points up; nudged off the very
    // centre, where the angle is undefined.
    const theta = atan(p.x, p.y.add(1e-6));
    const sector = TWO_PI.div(sides);
    const f = fract(theta.div(sector));
    // From the nearest corner, 0 to half a sector.
    const a = min(f, f.oneMinus()).mul(sector);
    const half = sector.mul(0.5);
    const inner = radius.mul(cos(PI.div(sides))).mul(star.oneMinus());
    // The point in the corner's frame, and the side there, from `tip` to `dent`.
    const ray = vec2(cos(a), sin(a));
    const at = ray.mul(length(p));
    const tip = vec2(radius, 0);
    const between = vec2(cos(half), sin(half));
    const dent = between.mul(inner);
    const long = max(length(dent.sub(tip)), 1e-6);
    const u = dent.sub(tip).div(long);
    const normal = vec2(u.y, u.x.negate());
    // How far along the side a circle of radius 1 touches it, at either end: none at the end of a polygon's half side, which is no corner.
    const lean = max(between.x.mul(u.y).sub(between.y.mul(u.x)), 1e-4);
    const [tipCot, dentCot] = [u.x.negate().div(u.y), max(dot(between, u).div(lean).negate(), 0)];
    const round = min(edge.rounding, long.div(tipCot.add(dentCot)));
    const along = dot(at.sub(tip), u);
    const fromTip = at.sub(vec2(radius.sub(round.div(u.y)), 0));
    const fromDent = at.sub(between.mul(inner.add(round.div(lean))));
    const [tipFar, dentFar] = [max(length(fromTip), 1e-6), max(length(fromDent), 1e-6)];
    // Beyond each circle's centre as well as past where it touches: on the line between two halves the one could be told either way.
    const far = length(p);
    const atTip = along.lessThan(round.mul(tipCot)).and(far.greaterThan(radius.sub(round.div(u.y))));
    const atDent = along.greaterThan(long.sub(round.mul(dentCot))).and(far.lessThan(inner.add(round.div(lean))));
    const distance = atTip.select(tipFar.sub(round), atDent.select(round.sub(dentFar), dot(at.sub(tip), normal)));
    // Which way the edge is from here: out along the ray, and across it, clockwise in the first half of a sector and back in the second.
    const way = atTip.select(fromTip.div(tipFar), atDent.select(fromDent.div(dentFar).negate(), normal));
    const across = dot(way, vec2(ray.y.negate(), ray.x)).mul(f.lessThan(0.5).select(float(1), float(-1)));
    return body(colour, apart(distance, p, stretch, across, dot(way, ray)), edge, fade);
  },
};

/**
 * A straight stroke from its place, `length` along its turn (0 points right,
 * clockwise on the screen), `width` thick with round ends, and a soft glow
 * about it; its light adds, so crossing lines mix like lights. Its square is
 * centred on its middle, and reaches to where the glow is too faint to see. Own: length, width.
 */
const line: ShapeKind = {
  pack(values, x, y, out, o) {
    const turn = ((values.angle ?? 0) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    // What shows of it, and how thick it is where that starts.
    const [start, end] = [clampTo1(values.strokeStart ?? 0), clampTo1(values.strokeEnd ?? 1)];
    const long = Math.max(0, end - start) * values.length!;
    const half = long / 2;
    const middle = start * values.length! + half;
    head(out, o, x + dx * middle, y + dy * middle, half + values.width! / 2 + (values.width! * 2 + 4) * 6, values, end - start < 5e-4 ? 0 : values.alpha!);
    within(out, o, half, 0);
    out[o + 8] = long;
    out[o + 9] = values.width!;
    out[o + 10] = values.width! * (1 - clampTo1(values.strokeTaper ?? 0));
  },
  shade(p, colour, own) {
    // It runs across, half its length either side of the middle.
    const half = own.x.mul(0.5);
    const thick = mix(own.z, own.y, clamp(p.x.div(max(own.x, 1e-3)).add(0.5), 0, 1));
    const away = length(vec2(p.x.sub(clamp(p.x, half.negate(), half)), p.y)).sub(thick.mul(0.5));
    const stroke = inside(away).add(exp(max(away, 0).div(thick.mul(2).add(4)).negate()).mul(0.35));
    return light(colour.rgb.mul(stroke.mul(colour.a)));
  },
};

/**
 * A stretch of a path's stroke (draw.ts lays one from each point of the path
 * to the next): a line half its length either side of its place, covering
 * what is beneath it. Where the path goes smoothly on at a point, the two
 * stretches are cut hard along the line half way between them, so each pixel
 * of its edge is one's: laid over each other there, their soft edges added up
 * to a bump at every point, and a ring looked like a polygon. At a corner, or
 * where the path ends, a stretch has a round end, half its thickness past.
 * Own: its length, its thickness, and how each end is cut (`from`, `to`): the
 * tangent of half the turn there, or `ROUND_END`. Its colour is its stroke's.
 * One that is thinner at its start (`thins`, by how much) is as its thickness at its end.
 */
export const ROUND_END = 9;
const path: ShapeKind = {
  pack(values, x, y, out, o) {
    const half = values.length! / 2;
    head(out, o, x, y, half + values.strokeWidth! / 2 + 2, values, 1);
    within(out, o, half, 0);
    out[o + 4] = values["stroke.l"]!;
    out[o + 5] = values["stroke.c"]!;
    out[o + 6] = wrap(values["stroke.h"]!, 360);
    out[o + 8] = values.length!;
    out[o + 9] = values.strokeWidth!;
    out[o + 10] = values.from ?? ROUND_END;
    out[o + 11] = values.to ?? ROUND_END;
    out[o + 16] = values.thins ?? 0;
  },
  shade(p, colour, own, _stretch, edge) {
    const half = own.x.mul(0.5);
    const thick = own.y.sub(edge.rounding.mul(clamp(p.x.div(max(own.x, 1e-3)).add(0.5), 0, 1).oneMinus()));
    const soft = max(softness, edge.blur);
    // How far past each end it is, and whether that end is round.
    const [before, past] = [half.negate().sub(p.x), p.x.sub(half)];
    const [roundFrom, roundTo] = [step(ROUND_END / 2, own.z), step(ROUND_END / 2, own.w)];
    const over = max(before, 0).mul(roundFrom).add(max(past, 0).mul(roundTo));
    // Cut a hair past the line they share, so no seam shows.
    const cut = max(roundFrom, step(before, p.y.mul(own.z).add(0.02))).mul(max(roundTo, step(past, p.y.mul(own.w).add(0.02))));
    // Thinner than a pixel, it is fainter instead.
    const cover = smoothstep(soft, soft.negate(), length(vec2(over, p.y)).sub(thick.mul(0.5))).mul(cut).mul(clamp(thick, 0, 1)).mul(colour.a);
    return vec4(colour.rgb.mul(cover), cover);
  },
};

/**
 * A slice of what a path goes round, filled: from a point inside it (its
 * apex) out to one piece of its line. Its row is centred half way between,
 * turned so the piece runs across. Soft only at the piece: the sides, which
 * the slices beside it share, are cut hard, a little past, so no seam shows.
 * Own: half the piece's length, and where its middle is.
 */
const wedge: ShapeKind = {
  pack(values, x, y, out, o) {
    const [half, mx, my] = [values.half!, values.mx!, values.my!];
    head(out, o, x, y, Math.hypot(Math.abs(mx) + half, my) + 2, values, 1);
    within(out, o, Math.abs(mx) + half, Math.abs(my));
    out[o + 4] = values["inside.l"]!;
    out[o + 5] = values["inside.c"]!;
    out[o + 6] = wrap(values["inside.h"]!, 360);
    out[o + 8] = half;
    out[o + 9] = mx;
    out[o + 10] = my;
  },
  shade(p, colour, own) {
    const middle = vec2(own.y, own.z);
    const apex = middle.negate();
    const [left, right] = [middle.sub(vec2(own.x, 0)), middle.add(vec2(own.x, 0))];
    const side = signs(apex.y.sub(middle.y));
    const cross = (a: Node<"vec2">, b: Node<"vec2">): Num => a.x.mul(b.y).sub(a.y.mul(b.x));
    const [toLeft, toRight, to] = [left.sub(apex), right.sub(apex), p.sub(apex)];
    const within = step(-0.3, cross(toLeft, to).mul(side).div(max(length(toLeft), 0.001))).mul(step(-0.3, cross(to, toRight).mul(side).div(max(length(toRight), 0.001))));
    const cover = inside(middle.y.sub(p.y).mul(side)).mul(within).mul(colour.a);
    return vec4(colour.rgb.mul(cover), cover);
  },
};

/** The lines half a lobe's edge is measured to as. */
const FORM_LINES = 20;

/**
 * The superformula's shape (src/library/forms.ts): the edge's distance at
 * each angle, clockwise from up, normalised so its
 * farthest point is at `radius`. The distance to the edge is the distance
 * along the ray, divided by how steeply the edge runs across it there
 * (√(1 + (r′/r)²), r′ taken a little either side), so sharp points keep a
 * soft edge of about a pixel. That is true only near the edge: a stroke or a
 * blur, which reach farther, measure to the edge drawn as short lines.
 * Own: radius over the peak, points, pinch, round.
 */
const form: ShapeKind = {
  pack(values, x, y, out, o) {
    const points = Math.min(24, Math.max(0, Math.round(values.points!)));
    const pinch = Math.max(0.2, values.pinch!);
    const round = Math.max(0.2, values.round!);
    head(out, o, x, y, values.radius! + 2, values, values.alpha!);
    within(out, o, values.radius!, values.radius!);
    out[o + 8] = values.radius! / formPeak(points, pinch, round);
    out[o + 9] = points;
    out[o + 10] = pinch;
    out[o + 11] = round;
  },
  shade(p, colour, own, stretch, edge) {
    const scale = max(own.x, 1e-3);
    const fade = clamp(own.x, 0, 1);
    const m = own.y;
    const [pinch, round] = [own.z, own.w];
    const theta = atan(p.x, p.y.add(1e-6));
    const r = (at: Num): Num => {
      const q = m.mul(at).mul(0.25);
      const a = pow(max(abs(cos(q)), 1e-6), round);
      const b = pow(max(abs(sin(q)), 1e-6), round);
      // No points: a circle, 1 everywhere.
      return m.lessThan(0.5).select(float(1), pow(a.add(b), float(-1).div(pinch))).mul(scale);
    };
    const here = r(theta);
    const slope = r(theta.add(0.002)).sub(r(theta.sub(0.002))).div(0.004);
    const lean = slope.div(max(here, 1e-3)).negate();
    const distance = apart(length(p).sub(here), p, stretch, lean).toVar();
    If(edge.stroke.add(edge.blur).greaterThan(0).and(edge.blur.greaterThan(0).or(distance.lessThan(-1.5))), () => {
      // Every half lobe is the same, so the nearest of the edge is in this one.
      const half = PI.div(max(m, 1));
      const f = fract(theta.div(half.mul(2)));
      const a = min(f, f.oneMinus()).mul(half).mul(2);
      const at = vec2(cos(a), sin(a)).mul(length(p));
      const nearest = vec2(1e6, 0).toVar();
      const from = vec2(r(float(0)), 0).toVar();
      Loop({ start: 1, end: FORM_LINES, condition: "<=" }, ({ i }) => {
        // Closer together toward the point and the dip, where it turns most.
        const t = smoothstep(0, 1, float(i as unknown as Node<"int">).div(FORM_LINES)).mul(half);
        const to = vec2(cos(t), sin(t)).mul(r(t)).toVar();
        const [side, off] = [to.sub(from), at.sub(from)];
        const away = off.sub(side.mul(clamp(dot(off, side).div(max(dot(side, side), 1e-9)), 0, 1))).toVar();
        nearest.assign(dot(away, away).lessThan(dot(nearest, nearest)).select(away, nearest));
        from.assign(to);
      });
      const far = max(length(nearest), 1e-4);
      const sign = length(p).lessThan(here).select(float(-1), float(1));
      const way = nearest.div(far);
      const across = dot(way, vec2(sin(a).negate(), cos(a))).mul(f.lessThan(0.5).select(float(1), float(-1)));
      distance.assign(apart(far.mul(sign), p, stretch, across, dot(way, vec2(cos(a), sin(a)))));
    });
    return body(colour, distance, edge, fade);
  },
};

/** The curve numbered `kind` in SIDE_CURVES at `t`, 0 to 1: CURVES (src/core/graph.ts), in the shader. */
function eased(kind: Num, t: Num): Num {
  const back = t.sub(1);
  const at: Record<string, Num> = {
    easeIn: t.mul(t).mul(t),
    easeOut: back.mul(back).mul(back).add(1),
    easeInOut: t.lessThan(0.5).select(t.mul(t).mul(t).mul(4), back.mul(back).mul(back).mul(4).add(1)),
    backOut: back.mul(back).mul(back).mul(2.70158).add(back.mul(back).mul(1.70158)).add(1),
    elasticOut: t.lessThanEqual(0).select(float(0), t.greaterThanEqual(1).select(float(1), exp(t.mul(-10 * Math.LN2)).mul(sin(t.mul(10).sub(0.75).mul((2 * Math.PI) / 3))).add(1))),
  };
  return SIDE_CURVES.reduce<Num>((rest, name, i) => (at[name] === undefined ? rest : kind.greaterThan(i - 0.5).select(at[name], rest)), t);
}

/**
 * A filled shape with corners of its own (src/library/corners.ts), any way
 * round, dented or crossing itself: the distance to its nearest side, signed
 * by how many sides a ray crosses (Inigo Quilez's polygon distance). A bent
 * side is an arc, or a curve drawn as a graph over the straight side: the
 * distance is to it, and the piece between it and the straight side is turned
 * inside out, which adds what is outside and takes away what is inside. A corner
 * that repeats the one before makes a side of no length, which is never
 * crossed and no nearer than that corner. With round corners it is a smaller
 * shape, and all that is within their radius of it. Own: radius.
 */
const free: ShapeKind = {
  pack(values, x, y, out, o) {
    const count = cornerCount(values.corners!);
    const stretch = Math.max(0.01, values.stretch ?? 1);
    // Where it is drawn: its sides bend out from the stretched corners.
    const at = (n: number) => {
      const corner = cornerAt(count, n, values[`x${n}`]!, values[`y${n}`]!);
      return { x: corner.x * stretch, y: corner.y };
    };
    let far = 0;
    for (let n = 1; n <= count; n++) far = Math.max(far, sideReach(at(n), at((n % count) + 1), sideOf(values, n)));
    // `packFrame` widens every square by its stretch, and this one has it.
    head(out, o, x, y, (values.radius! * far + 2) / Math.max(1, stretch), values, values.alpha!);
    out[o + 8] = values.radius!;
    out[o + 16] = values.rounding! > 0 ? roundedCorners(values).rounding : 0;
  },
  corners(values, out, o) {
    const count = cornerCount(values.corners!);
    const round = values.rounding! > 0 ? roundedCorners(values) : undefined;
    const down = values.radius!;
    const across = down * Math.max(0.01, values.stretch ?? 1);
    for (let k = 0; k < CORNERS_MOST; k++) {
      const n = Math.min(k + 1, count);
      const at = cornerAt(count, n, values[`x${n}`]!, values[`y${n}`]!);
      const drawn = round?.corners[n - 1] ?? { x: at.x * across, y: at.y * down };
      out[o + k * 2] = drawn.x;
      // The world's y points up.
      out[o + k * 2 + 1] = -drawn.y;
      // The side that ends here: the last, for the first corner; none for one that repeats.
      const side = k === 0 ? count : k < count ? k : 0;
      out[o + CORNERS_MOST * 2 + k] = side === 0 ? 0 : sideCode(round?.sides[side - 1] ?? sideOf(values, side));
    }
  },
  shade(framed, colour, own, stretch, edge, corners) {
    // Its corners are stretched already, so its sides' curves and distances are the screen's.
    const p = vec2(framed.x.mul(stretch), framed.y);
    const nearest = dot(p.sub(corners[0]!.at), p.sub(corners[0]!.at)).toVar();
    const sign = float(1).toVar();
    // Which side of a line a point is on is asked a hair off it: a pixel exactly on a straight side that is bent would be told two answers.
    const q = p.add(vec2(0.00131, 0.00173));
    corners.forEach(({ at: from, side: code }, k) => {
      const to = corners[(k + corners.length - 1) % corners.length]!.at;
      const side = to.sub(from);
      const off = p.sub(from);
      const long = max(dot(side, side), 1e-9);
      // Crossed when the ray meets it: all three hold, or none does.
      const above = q.y.greaterThanEqual(from.y);
      const below = q.y.lessThan(to.y);
      const left = side.x.mul(q.y.sub(from.y)).greaterThan(side.y.mul(q.x.sub(from.x)));
      const crossed = above.and(below).and(left).or(above.or(below).or(left).not());
      sign.assign(crossed.select(sign.negate(), sign));
      const kind = floor(code.div(4).add(0.5));
      const bend = code.sub(kind.mul(4));
      const half = sqrt(long).mul(0.5);
      const rise = abs(bend).mul(half);
      const ends = min(dot(off, off), dot(p.sub(to), p.sub(to)));
      If(kind.lessThan(0.5).or(rise.lessThan(0.05)), () => {
        const straight = off.sub(side.mul(clamp(dot(off, side).div(long), 0, 1)));
        nearest.assign(min(nearest, dot(straight, straight)));
      })
        .ElseIf(kind.lessThan(1.5), () => {
          // An arc: a circle through both ends, `rise` out at the middle, its centre behind.
          const round = half.mul(half).add(rise.mul(rise)).div(rise.mul(2));
          const outward = vec2(side.y, side.x.negate()).div(half.mul(2)).mul(bend.lessThan(0).select(float(-1), float(1)));
          const fromCentre = off.sub(side.mul(0.5)).sub(outward.mul(rise.sub(round)));
          const beside = abs(dot(fromCentre, side)).div(half.mul(2));
          const reach = length(fromCentre).sub(round);
          // Beside the arc, the nearest of it is an end.
          const facing = beside.mul(round.sub(rise)).lessThanEqual(dot(fromCentre, outward).mul(half));
          nearest.assign(min(nearest, facing.select(reach.mul(reach), ends)));
          const beyond = bend.lessThan(0).select(left, left.not());
          sign.assign(beyond.and(reach.lessThan(0)).select(sign.negate(), sign));
        })
        .Else(() => {
          // A graph over the side, from the corner it starts at (`to`): how far along, and how far out, in its lengths.
          const along = dot(p.sub(to), side).div(long).negate();
          const out = side.y.mul(off.x).sub(side.x.mul(off.y)).div(long);
          const t = clamp(along, 0, 1);
          const step = 0.002;
          const before = eased(kind, clamp(t.sub(step), 0, 1));
          const after = eased(kind, clamp(t.add(step), 0, 1));
          const height = eased(kind, t).sub(t).mul(bend);
          const slope = after.sub(before).div(clamp(t.add(step), 0, 1).sub(clamp(t.sub(step), 0, 1))).sub(1).mul(bend);
          // The distance straight out, made the distance to the curve by how steep it is there.
          const reach = out.sub(height).div(sqrt(slope.mul(slope).add(1))).mul(half.mul(2));
          const over = along.greaterThan(0).and(along.lessThan(1));
          nearest.assign(min(nearest, over.select(min(ends, reach.mul(reach)), ends)));
          // Between the straight side and the curve: past one and not the other.
          const within = out.lessThan(height);
          const between = over.and(left.select(within.not(), within));
          sign.assign(between.select(sign.negate(), sign));
        });
    });
    // Its corners are drawn in by as much as they are round (`roundedCorners`), so a line that far out from it is the edge.
    return body(colour, sqrt(nearest).mul(sign).sub(edge.rounding), edge, clamp(own.x, 0, 1));
  },
};

/** A ribbon's value `name` at its point `k`, from 1. */
const ribbonAt = (values: Values, name: "rise" | "width", k: number): number => values[name]! + values[`${name}${k}`]!;
/** Where its two curves are in what is written of it: each its points, and one more past either end, going on as the curve was. */
const CURVES = { rise: { from: 0, points: RIBBON_POINTS.rise }, width: { from: RIBBON_POINTS.rise + 2, points: RIBBON_POINTS.width } } as const;

/**
 * A band across, `radius` either side of its middle: its height and its
 * thickness are each a smooth curve through points evenly apart (Catmull and
 * Rom's), written where a free polygon's corners are. The distance to it is
 * straight up or down to its edge, by how steep that is there: its edges are
 * as soft, and its stroke as thick, on a slope as on the level. Own: radius.
 */
const ribbon: ShapeKind = {
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 2, values, values.alpha!);
    let [far, step, thick] = [0, 0, 0];
    for (let k = 1; k <= RIBBON_POINTS.rise; k++) {
      const rise = ribbonAt(values, "rise", k);
      far = Math.max(far, Math.abs(rise));
      if (k > 1) step = Math.max(step, Math.abs(rise - ribbonAt(values, "rise", k - 1)));
    }
    for (let k = 1; k <= RIBBON_POINTS.width; k++) thick = Math.max(thick, ribbonAt(values, "width", k));
    // Between two points a curve goes a little past them: at most an eighth of the steps beside it.
    within(out, o, values.radius!, far + step / 4 + thick * 0.625);
    out[o + 8] = values.radius!;
  },
  corners(values, out, o) {
    for (const name of ["rise", "width"] as const) {
      const { from, points } = CURVES[name];
      const at = o + from;
      // Down is up in the world.
      const way = name === "rise" ? -1 : 1;
      for (let k = 1; k <= points; k++) out[at + k] = way * ribbonAt(values, name, k);
      out[at] = 2 * out[at + 1]! - out[at + 2]!;
      out[at + points + 1] = 2 * out[at + points]! - out[at + points - 1]!;
    }
  },
  shade(p, colour, own, _stretch, edge, corners) {
    const half = max(own.x, 1e-3);
    const along = clamp(p.x.div(half), -1, 1).add(1).div(2).toVar();
    const floats = [...corners.flatMap(({ at }) => [at.x, at.y]), ...corners.map(({ side }) => side)];
    /** A curve where the point is, and how steep it is there. */
    const curve = ({ from, points }: { readonly from: number; readonly points: number }): readonly [value: Num, slope: Num] => {
      // Where between its points, counted from the one before the first.
      const s = along.mul(points - 1).add(1);
      let [value, slope]: [Num, Num] = [float(0), float(0)];
      for (let k = 0; k < points + 2; k += 4) {
        const [a, b, c, d] = floats.slice(from + k, from + k + 4) as [Num, Num, Num, Num];
        // How much each point counts here: by one cubic within one of it, by another within two, not at all past that.
        const off = vec4(s, s, s, s).sub(vec4(k, k + 1, k + 2, k + 3)).toVar();
        const away = abs(off).toVar();
        const [close, about] = [step(away, vec4(1)), step(away, vec4(2))];
        value = value.add(dot(vec4(a, b, c, d), mix(away.mul(-0.5).add(2.5).mul(away).sub(4).mul(away).add(2).mul(about), away.mul(1.5).sub(2.5).mul(away).mul(away).add(1), close)));
        slope = slope.add(dot(vec4(a, b, c, d), mix(away.mul(-1.5).add(5).mul(away).sub(4).mul(about), away.mul(4.5).sub(5).mul(away), close).mul(signs(off))));
      }
      return [value.toVar(), slope.mul((points - 1) / 2).div(half).toVar()];
    };
    const [rise, lean] = curve(CURVES.rise);
    const [width, widens] = curve(CURVES.width);
    const thick = max(width, 0);
    const over = p.y.sub(rise);
    // To its upper edge, and to its lower.
    const upper = over.sub(thick.div(2)).div(length(vec2(1, lean.add(widens.div(2)))));
    const lower = over.negate().sub(thick.div(2)).div(length(vec2(1, lean.sub(widens.div(2)))));
    // Thinner than a pixel, it is fainter instead.
    return body(colour, max(max(upper, lower), abs(p.x).sub(half)), edge, clamp(thick, 0, 1));
  },
};

/** How far inside its own edge a frame is read, in the layer's points: never the one beside it. */
const INSET = 1;
/** Frames on a layer are numbered below this, and a layer has fewer across. */
const [MOST_FRAMES, MOST_ACROSS] = [64, 16];

interface FramePlace {
  readonly across: number;
  readonly down: number;
  readonly at: number;
  readonly next: number;
  readonly on: number;
}
/** Where a picture is in its layer: how many frames across and down, the frame it is at, the next, and how far on toward that. */
export function frameOf(picture: number, version: number, plays: number): FramePlace {
  const film = FILMS[IMAGES[picture]!];
  const { across, down } = sheetOf(IMAGES[picture]!);
  const count = across * down;
  if (film === undefined) {
    const at = Math.min(count - 1, IMAGE_FRAMES - 1, Math.max(0, Math.floor(version)));
    return { across, down, at, next: at, on: 0 };
  }
  const place = film.once === true ? Math.min(1, Math.max(0, plays)) * (count - 1) : (((plays % 1) + 1) % 1) * count;
  const at = Math.min(count - 1, Math.floor(place));
  return { across, down, at, next: film.once === true ? Math.min(count - 1, at + 1) : (at + 1) % count, on: place - at };
}

/** That as two numbers, as a shape is given it: its layer and both frames, then the sheet and how far on. */
export const framePacked = (layer: number, { across, down, at, next, on }: FramePlace): [number, number] =>
  [(layer * MOST_FRAMES + at) * MOST_FRAMES + next, across * MOST_ACROSS + down + Math.min(0.99, on)];

/** Below nothing, what others have for their rounding is a surface's: how wide a repeat is, and past this one that shines, by how many turns. */
const SHINES = 1e4;
/** A surface's numbers, where others have their edge's: its repeat, how far it has slid (as parts of one) and its shine. After `packFrame`. */
export function packSurface(values: Values, out: Float32Array, o: number): void {
  const surface = SURFACES[IMAGES[imageAt(values.picture!)]!];
  if (surface === undefined) return;
  const repeat = Math.min(SHINES - 1, Math.max(1, values.repeat!));
  // Tenths of a turn, above the repeat.
  out[o + 16] = -(repeat + SHINES * Math.round(10 * (surface.shines ?? 0)));
  out[o + 17] = wrap(-values.slideX! / repeat, 1);
  out[o + 18] = wrap(-values.slideY! / repeat, 1);
  out[o + 23] = wrap(values.shine!, 1);
  out[o + 11] = Math.max(0, Math.log2(IMAGE_SIZE / (2 * repeat)));
}

/**
 * A picture (images.ts), in two colours: its fill where light falls on it and
 * its shade, which is where others have their stroke's, where none does. As it
 * dissolves it is eaten from its thinnest parts. A film is
 * drawn between two of its frames. Own: radius, its layer and those two frames
 * as one number, dissolve, how small it is drawn (`level`). Where others have
 * how round their corners are: frames across and down, and how far on it is.
 * A surface is read by where a point is, over and over, in place of all this (`packSurface`).
 */
const image: ShapeKind = {
  imaged: true,
  pack(values, x, y, out, o) {
    // Never quite nothing: how tall its box is for its width is worked out from it.
    const radius = Math.max(1e-3, values.radius!);
    head(out, o, x, y, radius, values, Math.min(1, Math.max(0, values.alpha!)));
    within(out, o, radius, radius);
    const picture = imageAt(values.picture!);
    const layer = layerOf(picture);
    const place = frameOf(picture, values.frame!, values.plays!);
    // Not here yet.
    if (layer < 0) out[o + 7] = 0;
    out[o + 8] = radius;
    [out[o + 9], out[o + 16]] = framePacked(Math.max(0, layer), place);
    out[o + 10] = Math.min(1, Math.max(0, values.dissolve!));
    // Points of the picture for a point of a phone's screen, two to a scene pixel.
    out[o + 11] = Math.max(0, Math.log2(IMAGE_SIZE / place.down / Math.max(1, 4 * radius)));
    out[o + 20] = values["shade.l"]!;
    out[o + 21] = values["shade.c"]!;
    out[o + 22] = wrap(values["shade.h"]!, 360);
  },
  shade(p, colour, own, stretch, edge) {
    // Whole numbers, a hair over as they are divided, so none is read as the one below.
    const next = floor(own.y.mod(MOST_FRAMES).add(0.01));
    const both = floor(own.y.div(MOST_FRAMES).add(0.001));
    const frame = floor(both.mod(MOST_FRAMES).add(0.01));
    const layer = floor(both.div(MOST_FRAMES).add(0.001)).toInt();
    const across = floor(edge.rounding.div(MOST_ACROSS).add(0.0001));
    const down = floor(edge.rounding.sub(across.mul(MOST_ACROSS)).add(0.0001));
    const on = edge.rounding.lessThan(0).select(0, fract(edge.rounding));
    const cells = vec2(across, down);
    // The picture's own top is its first row.
    const part = clamp(vec2(p.x, p.y.negate()).div(max(own.x, 1e-3)).mul(0.5).add(0.5), 0, 1);
    const inset = cells.mul(INSET / IMAGE_SIZE);
    // Its level is said, not worked out from the pixels beside: this is read in a branch, where that is not allowed.
    const readAt = (which: Num) => {
      const row = floor(which.div(across).add(0.001));
      const at = part.mul(inset.mul(2).oneMinus()).add(inset).add(vec2(which.sub(row.mul(across)), row)).div(cells);
      return texture(imageTexture(), at).depth(layer).level(own.w).rg;
    };
    const read = vec2(0).toVar();
    If(edge.rounding.lessThan(0), () => {
      const said = edge.rounding.negate();
      const turns = floor(said.div(SHINES)).toVar();
      const at = vec2(p.x.mul(stretch), p.y.negate()).div(said.sub(turns.mul(SHINES))).add(vec2(edge.stroke, edge.blur));
      read.assign(texture(imageTexture(), at).depth(layer).level(own.w).rg);
      If(turns.greaterThan(0), () => {
        const shine = edge.filled.oneMinus();
        read.x.assign(cos(read.x.div(max(read.y, 1e-3)).mul(turns.div(10)).add(shine).mul(TWO_PI)).mul(-0.5).add(0.5).mul(read.y));
      });
    }).Else(() => {
      read.assign(readAt(frame));
    });
    If(on.greaterThan(0.001), () => {
      read.assign(mix(read, readAt(next), on));
    });
    const [lit, cover] = [read.x, read.y];
    const gone = own.z;
    // Whole at 0, and from there on eaten.
    const kept = mix(1, smoothstep(gone.sub(0.45), gone.add(0.4), cover).mul(gone.mul(0.4).add(1)), min(gone.mul(6), 1));
    const rgb = edge.line.mul(cover).add(colour.rgb.sub(edge.line).mul(lit));
    return vec4(rgb, cover).mul(min(kept, max(cover, 1e-3).reciprocal())).mul(colour.a);
  },
};

/** How each component kind is drawn, by its name. */
export const SHAPES: Readonly<Record<string, ShapeKind>> = { disc, ring, glow, line, polygon, form, free, ribbon, path, wedge, image };

/** The kinds in the shader's order: a row's fourth number is a kind's place here. */
export const KINDS: readonly string[] = Object.keys(SHAPES);
