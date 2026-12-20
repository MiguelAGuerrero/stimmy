// Shapes: how the renderer draws each component kind, by the kind's name. What
// a kind's properties are is said once, by the kind (src/library/components.ts);
// a shape says how one component of that kind is drawn:
//
//   pack    writes the component's instance, from its values, into a row of
//           the instance buffer (draw.ts): where it is, how far it reaches,
//           its colour and four numbers of its own
//   shade   its colour at a point, from that row, in the one shader every
//           kind shares
//   layer   where it is drawn among the others: higher is drawn later, over
//           what is beneath. A component may set its own (`layer`)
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

import { abs, atan, clamp, cos, dot, exp, float, fract, length, max, min, PI, sin, smoothstep, TWO_PI, vec2, vec4 } from "three/tsl";
import type { Node } from "three/webgpu";

/**
 * The floats in one instance's row: where (x, y up, extent, kind), colour
 * (OKLCH l, c, h, and alpha: converted in the shader, colour-node.ts), and
 * four of the kind's own.
 */
export const ROW = 12;

/** A component's values as `pack` reads them: its own names, lengths scaled, its reach as laid out, its `angle`. */
export type Values = Readonly<Record<string, number>>;

type Num = Node<"float">;

export interface ShapeKind {
  /** Where it is drawn among the others, unless its component says. */
  readonly layer: number;
  /**
   * Write its row at `o` in `out`: x and y (scene pixels, y down: the row
   * holds y up), the extent of its square from its centre, colour and alpha,
   * and its own four numbers. The kind's number (out[o + 3]) is draw.ts's.
   */
  pack(values: Values, x: number, y: number, out: Float32Array, o: number): void;
  /** Its premultiplied colour at `p` (pixels from its centre, y up), from its colour (linear RGB and alpha) and own numbers. */
  shade(p: Node<"vec2">, colour: Node<"vec4">, own: Node<"vec4">): Node<"vec4">;
}

/** A row's place, its colour as three OKLCH values (`fill.l` ...), and alpha. */
function head(out: Float32Array, o: number, x: number, y: number, extent: number, values: Values, alpha: number): void {
  out[o] = x;
  out[o + 1] = -y;
  out[o + 2] = extent;
  out[o + 4] = values["fill.l"]!;
  out[o + 5] = values["fill.c"]!;
  out[o + 6] = values["fill.h"]!;
  out[o + 7] = alpha;
}

/** A body: its colour over what is beneath, by `cover` (0 to 1). */
const body = (colour: Node<"vec4">, cover: Num): Node<"vec4"> => vec4(colour.rgb.mul(cover), cover);
/** Light: added to what is beneath. */
const light = (rgb: Node<"vec3">): Node<"vec4"> => vec4(rgb, 0);
/** 1 inside a distance field's edge, 0 outside, soft over 2 pixels. */
const inside = (distance: Num): Num => smoothstep(float(1), float(-1), distance);

/** A filled circle with a soft edge. Own: radius. */
const disc: ShapeKind = {
  layer: 2,
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 2, values, 1);
    out[o + 8] = values.radius!;
  },
  shade(p, colour, own) {
    return body(colour, inside(length(p).sub(own.x)));
  },
};

/**
 * Soft light, added over what is beneath it: inside its radius it lightens
 * toward white (by 0.6 of its strength, at full); outside, its colour fades
 * by e every `spread` pixels. Laid over a disc of its own colour, it is the
 * disc's old look: a body whitened by glow, and a halo of glow around it.
 * Own: radius, spread; its alpha is its strength.
 */
const glow: ShapeKind = {
  layer: 3,
  pack(values, x, y, out, o) {
    // It fades to nothing within about nine spreads of its radius.
    head(out, o, x, y, values.radius! + values.spread! * 9.3, values, Math.min(1, Math.max(0, values.strength!)));
    out[o + 8] = values.radius!;
    out[o + 9] = values.spread!;
  },
  shade(p, colour, own) {
    const distance = length(p).sub(own.x);
    const within = inside(distance);
    const outward = colour.rgb.mul(exp(max(distance, 0).div(own.y).negate()));
    const lighten = colour.rgb.mul(-0.6).add(0.6);
    return light(outward.mul(within.oneMinus()).add(lighten.mul(within)).mul(colour.a));
  },
};

/** A thin glowing outline: a 2 px line plus a soft glow, faded by alpha. Own: radius. */
const ring: ShapeKind = {
  layer: 1,
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 60, values, values.alpha!);
    out[o + 8] = values.radius!;
  },
  shade(p, colour, own) {
    const away = abs(length(p).sub(own.x));
    const stroke = smoothstep(float(2), float(0.5), away).add(exp(away.mul(-1 / 10)).mul(0.35));
    return light(colour.rgb.mul(stroke.mul(colour.a)));
  },
};

/**
 * A filled shape with straight sides, a corner pointing up at turn 0: each
 * side runs from a corner (at `radius`) to the point between two corners,
 * which a polygon has at its apothem and a star draws in by `star`. The
 * distance is measured along the ray from the centre: exact on the edge,
 * which is all a soft 1 px edge needs. Own: radius, sides, star, turn.
 */
const polygon: ShapeKind = {
  layer: 2,
  pack(values, x, y, out, o) {
    head(out, o, x, y, values.radius! + 2, values, values.alpha!);
    out[o + 8] = values.radius!;
    out[o + 9] = Math.max(3, Math.round(values.sides!));
    out[o + 10] = Math.min(0.95, Math.max(0, values.star!));
    out[o + 11] = ((values.angle ?? 0) * Math.PI) / 180;
  },
  shade(p, colour, own) {
    const [radius, sides, star, turn] = [own.x, own.y, own.z, own.w];
    // Clockwise from up, on a world whose y points up, less its own turn.
    const theta = atan(p.x, p.y).sub(turn);
    const sector = TWO_PI.div(sides);
    const f = fract(theta.div(sector));
    // From the nearest corner, 0 to half a sector.
    const a = min(f, f.oneMinus()).mul(sector);
    const half = sector.mul(0.5);
    const inner = radius.mul(cos(PI.div(sides))).mul(star.oneMinus());
    // Where the ray at `a` meets the side from (radius, 0) to (inner, half), in the corner's frame.
    const across = inner.mul(sin(half));
    const edge = radius.mul(across).div(across.mul(cos(a)).sub(sin(a).mul(inner.mul(cos(half)).sub(radius))));
    const cover = inside(length(p).sub(edge)).mul(colour.a);
    return body(colour, cover);
  },
};

/**
 * A straight stroke from its place, `length` along its turn (0 points right,
 * clockwise on the screen), `width` thick with round ends, and a soft glow
 * about it; its light adds, so crossing lines mix like lights. Its square is
 * centred on its middle. Own: direction (x, y up), length, width.
 */
const line: ShapeKind = {
  layer: 1,
  pack(values, x, y, out, o) {
    const turn = ((values.angle ?? 0) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    const half = values.length! / 2;
    head(out, o, x + dx * half, y + dy * half, half + values.width! * 2 + 40, values, values.alpha!);
    // The world's y points up.
    out[o + 8] = dx;
    out[o + 9] = -dy;
    out[o + 10] = values.length!;
    out[o + 11] = values.width!;
  },
  shade(p, colour, own) {
    const direction = vec2(own.x, own.y);
    // From its start, half its length behind the middle.
    const from = p.add(direction.mul(own.z.mul(0.5)));
    const along = clamp(dot(from, direction), 0, own.z);
    const away = length(from.sub(direction.mul(along))).sub(own.w.mul(0.5));
    const stroke = inside(away).add(exp(max(away, 0).div(own.w.mul(2).add(4)).negate()).mul(0.35));
    return light(colour.rgb.mul(stroke.mul(colour.a)));
  },
};

/** How each component kind is drawn, by its name. Its place in this list is its number in the shader. */
export const SHAPES: Readonly<Record<string, ShapeKind>> = { disc, ring, glow, line, polygon };
