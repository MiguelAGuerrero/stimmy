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

import { abs, atan, clamp, cos, dot, exp, float, floor, fract, If, length, max, min, PI, pow, sin, smoothstep, sqrt, TWO_PI, uniform, vec2, vec4 } from "three/tsl";
import { cornerAt, cornerCount, CORNERS_MOST, formPeak, SIDE_CURVES, sideOf, sideReach } from "../../src/library/index.ts";
import type { Node } from "three/webgpu";

/**
 * The floats in one instance's row: where (x, y up, extent, kind), colour
 * (OKLCH l, c, h, and alpha: converted in the shader, colour-node.ts), and
 * four of the kind's own.
 */
export const ROW = 12;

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

export interface ShapeKind {
  /** Where it is drawn among the others, unless its component says. */
  readonly layer: number;
  /**
   * Write its row at `o` in `out`: x and y (scene pixels, y down: the row
   * holds y up), the extent of its square from its centre, colour and alpha,
   * and its own four numbers. The kind's number (out[o + 3]) is draw.ts's.
   */
  pack(values: Values, x: number, y: number, out: Float32Array, o: number): void;
  /**
   * For a kind whose shape is a list of corners, too many for its row: write
   * them at `o` in `out`, in pixels from its centre, y up, as drawn (sized
   * and turned), then the side ending at each. Corners it does not
   * use repeat its last, their sides straight. draw.ts keeps them in
   * a buffer of their own, made only for a scene that has such a kind.
   */
  corners?(values: Values, out: Float32Array, o: number): void;
  /** Its premultiplied colour at `p` (pixels from its centre, y up), from its colour (linear RGB and alpha), own numbers and, if it writes them, its corners. */
  shade(p: Node<"vec2">, colour: Node<"vec4">, own: Node<"vec4">, corners: readonly Corner[]): Node<"vec4">;
}

/**
 * An angle wrapped into one turn, [0, `turn`): angles that only grow (a
 * clock's) reach the GPU small, as 32-bit floats, where sine and cosine are
 * exact only near zero.
 */
const wrap = (angle: number, turn: number): number => ((angle % turn) + turn) % turn;

/** A row's place, its colour as three OKLCH values (`fill.l` ...), and alpha. */
function head(out: Float32Array, o: number, x: number, y: number, extent: number, values: Values, alpha: number): void {
  out[o] = x;
  out[o + 1] = -y;
  out[o + 2] = extent;
  out[o + 4] = values["fill.l"]!;
  out[o + 5] = values["fill.c"]!;
  out[o + 6] = wrap(values["fill.h"]!, 360);
  out[o + 7] = alpha;
}

/** A body: its colour over what is beneath, by `cover` (0 to 1). */
const body = (colour: Node<"vec4">, cover: Num): Node<"vec4"> => vec4(colour.rgb.mul(cover), cover);
/** Light: added to what is beneath. */
const light = (rgb: Node<"vec3">): Node<"vec4"> => vec4(rgb, 0);
/** How far an edge is soft either side, in scene pixels: 1, or less where the scene is drawn enlarged, so that it stays as sharp on the screen. */
export const softness = uniform(1);
/** 1 inside a distance field's edge, 0 outside, soft over 2 pixels. */
const inside = (distance: Num): Num => smoothstep(softness, softness.negate(), distance);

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
    const stroke = smoothstep(softness.mul(0.75).add(1.25), softness.mul(-0.75).add(1.25), away).add(exp(away.mul(-1 / 10)).mul(0.35));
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
    out[o + 11] = wrap(((values.angle ?? 0) * Math.PI) / 180, 2 * Math.PI);
  },
  shade(p, colour, own) {
    // A polygon shrunk to nothing would divide nothing by nothing: work it
    // out a thousandth of a pixel across, and fade it out below a pixel
    // (`fade`), so that at 0 it covers nothing, soft edge and all.
    const [radius, sides, star, turn] = [max(own.x, 1e-3), own.y, own.z, own.w];
    const fade = clamp(own.x, 0, 1);
    // Clockwise from up, on a world whose y points up, less its own turn;
    // nudged off the very centre, where the angle is undefined.
    const theta = atan(p.x, p.y.add(1e-6)).sub(turn);
    const sector = TWO_PI.div(sides);
    const f = fract(theta.div(sector));
    // From the nearest corner, 0 to half a sector.
    const a = min(f, f.oneMinus()).mul(sector);
    const half = sector.mul(0.5);
    const inner = radius.mul(cos(PI.div(sides))).mul(star.oneMinus());
    // Where the ray at `a` meets the side from (radius, 0) to (inner, half), in the corner's frame.
    const across = inner.mul(sin(half));
    const edge = radius.mul(across).div(across.mul(cos(a)).sub(sin(a).mul(inner.mul(cos(half)).sub(radius))));
    // The distance along the ray, made the distance to the side: times the
    // cosine between the ray and the side's normal. Along a star's spike the
    // two differ most, and the soft edge would shrink below a pixel and
    // alias. (No derivatives: the shader branches by kind, and WGSL allows
    // them only where every pixel takes the same branch.)
    const side = vec2(inner.mul(cos(half)).sub(radius), inner.mul(sin(half)));
    const normal = vec2(side.y.negate(), side.x).div(max(length(side), 1e-6));
    const facing = abs(dot(vec2(cos(a), sin(a)), normal));
    const cover = inside(length(p).sub(edge).mul(facing)).mul(colour.a).mul(fade);
    return body(colour, cover);
  },
};

/**
 * A straight stroke from its place, `length` along its turn (0 points right,
 * clockwise on the screen), `width` thick with round ends, and a soft glow
 * about it; its light adds, so crossing lines mix like lights. Its square is
 * centred on its middle, and reaches to where the glow is too faint to see. Own: direction (x, y up), length, width.
 */
const line: ShapeKind = {
  layer: 1,
  pack(values, x, y, out, o) {
    const turn = ((values.angle ?? 0) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    const half = values.length! / 2;
    head(out, o, x + dx * half, y + dy * half, half + values.width! / 2 + (values.width! * 2 + 4) * 6, values, values.alpha!);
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

/**
 * The superformula's shape (src/library/forms.ts): the edge's distance at
 * each angle, clockwise from up, less its own turn, normalised so its
 * farthest point is at `radius`. The distance to the edge is the distance
 * along the ray, divided by how steeply the edge runs across it there
 * (√(1 + (r′/r)²), r′ taken a little either side), so sharp points keep a
 * soft edge of about a pixel. Its numbers do not fit four floats with its
 * turn, so `points`, a whole number, carries the turn as its fraction.
 * Own: radius over the peak, points and turn, pinch, round.
 */
const form: ShapeKind = {
  layer: 2,
  pack(values, x, y, out, o) {
    const points = Math.min(24, Math.max(0, Math.round(values.points!)));
    const pinch = Math.max(0.2, values.pinch!);
    const round = Math.max(0.2, values.round!);
    head(out, o, x, y, values.radius! + 2, values, values.alpha!);
    out[o + 8] = values.radius! / formPeak(points, pinch, round);
    out[o + 9] = points + wrap(values.angle ?? 0, 360) / 360;
    out[o + 10] = pinch;
    out[o + 11] = round;
  },
  shade(p, colour, own) {
    const scale = max(own.x, 1e-3);
    const fade = clamp(own.x, 0, 1);
    const m = floor(own.y);
    const turn = fract(own.y).mul(TWO_PI);
    const [pinch, round] = [own.z, own.w];
    const theta = atan(p.x, p.y.add(1e-6)).sub(turn);
    const r = (at: Num): Num => {
      const q = m.mul(at).mul(0.25);
      const a = pow(max(abs(cos(q)), 1e-6), round);
      const b = pow(max(abs(sin(q)), 1e-6), round);
      // No points: a circle, 1 everywhere.
      return m.lessThan(0.5).select(float(1), pow(a.add(b), float(-1).div(pinch))).mul(scale);
    };
    const here = r(theta);
    const slope = r(theta.add(0.002)).sub(r(theta.sub(0.002))).div(0.004);
    const steep = sqrt(slope.div(max(here, 1e-3)).pow(2).add(1));
    const cover = inside(length(p).sub(here).div(steep)).mul(colour.a).mul(fade);
    return body(colour, cover);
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
 * crossed and no nearer than that corner. Own: radius.
 */
const free: ShapeKind = {
  layer: 2,
  pack(values, x, y, out, o) {
    const count = cornerCount(values.corners!);
    let far = 0;
    for (let n = 1; n <= count; n++) {
      const at = cornerAt(count, n, values[`x${n}`]!, values[`y${n}`]!);
      const m = (n % count) + 1;
      far = Math.max(far, sideReach(at, cornerAt(count, m, values[`x${m}`]!, values[`y${m}`]!), sideOf(values, n)));
    }
    head(out, o, x, y, values.radius! * far + 2, values, values.alpha!);
    out[o + 8] = values.radius!;
  },
  corners(values, out, o) {
    const count = cornerCount(values.corners!);
    const turn = ((values.angle ?? 0) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * values.radius!, Math.sin(turn) * values.radius!];
    for (let k = 0; k < CORNERS_MOST; k++) {
      const n = Math.min(k + 1, count);
      const at = cornerAt(count, n, values[`x${n}`]!, values[`y${n}`]!);
      out[o + k * 2] = at.x * cos - at.y * sin;
      // The world's y points up.
      out[o + k * 2 + 1] = -(at.x * sin + at.y * cos);
      // The side that ends here: the last, for the first corner; none for one that repeats.
      const side = k === 0 ? count : k < count ? k : 0;
      out[o + CORNERS_MOST * 2 + k] = side === 0 ? 0 : sideCode(sideOf(values, side));
    }
  },
  shade(p, colour, own, corners) {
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
    const cover = inside(sqrt(nearest).mul(sign)).mul(colour.a).mul(clamp(own.x, 0, 1));
    return body(colour, cover);
  },
};

/** How each component kind is drawn, by its name. */
export const SHAPES: Readonly<Record<string, ShapeKind>> = { disc, ring, glow, line, polygon, form, free };

/** The kinds in the shader's order: a row's fourth number is a kind's place here. */
export const KINDS: readonly string[] = Object.keys(SHAPES);
