// A view's values as pictures, at the drawer's usual height (docs/mockups/value-pictures.html;
// the owner: "I'm not sure if pills are the most effective control to communicate
// the quality of the property"): each a small drawing of the shape doing what the
// value does, one row of them, swiped along. A turn is a dial round it, a scale the
// shape on its own outline. It is the same shape in each, in the middle and of one
// size (`sizeIn`), so the eye goes along what differs; only a place, which is where
// it is, has it elsewhere. Values that are one thing are one picture: across and
// down a place, width and height a size.
//
// A picture is dragged. Where the row is longer than the drawer a sideways
// stroke swipes it, and one that starts up or down takes hold of the picture;
// from there it goes any way. A touch that stays opens it.
//
// What a picture moves is its numbers' own controls (`Held`, ui/number.ts), as
// the dial and the pad do, so what an edit does is as it is on their sliders.

import { el } from "./dom.ts";
import { outline } from "./add-columns.ts";
import { imageFace, type Kept } from "./image-face.ts";
import { fromFraction, grab, toFraction, type Held, type Scale } from "./number.ts";
import { snapped, turned, type Point } from "./shape-box.ts";
import { TRAVEL } from "./value-tiles.ts";
import { wrapped, type Placing, type Standing } from "./visual-controls.ts";

export type PictureName = "turn" | "scale" | "place" | "size" | "points" | "shape" | "fill" | "stroke" | "drawn" | "shadow" | "falls" | "opacity" | "image";

/** The picture of a shape's property, by its name; undefined for one that has none. */
export function pictureName(key: string, label: string): PictureName | undefined {
  if (key === "x" || key === "y") return "place";
  if (label === "width" && key !== "width") return "size";
  if (label === "height") return "size";
  return Object.hasOwn(NAMES, key) ? NAMES[key] : undefined;
}
const NAMES: Readonly<Record<string, PictureName>> = {
  angle: "turn", scale: "scale",
  points: "points", sides: "points", corners: "points",
  pinch: "shape", round: "shape", star: "shape", width: "shape", rise: "shape", rounding: "shape",
  fillAmount: "fill", strokeWidth: "stroke", strokeStart: "drawn", strokeEnd: "drawn",
  shadowAmount: "shadow", shadowX: "shadow", shadowY: "shadow", shadowBlur: "shadow",
  alpha: "opacity", opacity: "opacity", strength: "opacity",
  dissolve: "image", shine: "image", plays: "image", frame: "image",
};
/** The pictures that need no shape to be drawn: what is moved may be a whole scene, or a layout. */
export const PLACED: ReadonlySet<PictureName> = new Set(["turn", "scale", "place"]);

/** What a picture is of: a shape, or what stands for a thing that is none (a layout's copies). */
export interface Subject {
  readonly shape?: { readonly kind: string; readonly values: Readonly<Record<string, number>>; readonly colours: Readonly<Record<string, string>> };
  readonly face?: () => SVGElement;
  /** Its outline alone, drawn as `look` says; one without has a box for it. */
  readonly edge?: (look: Readonly<Record<string, string | number>>) => SVGElement;
  /** The files its picture shows, where it is an image. */
  readonly files?: Kept;
  /** A layout's line, for what fills it and draws it. */
  readonly line?: readonly (readonly Point[])[];
  /** How that line is drawn: its stroke and its fill, as a shape's. */
  readonly drawn?: { readonly values: Readonly<Record<string, number>>; readonly colours: Readonly<Record<string, string>> };
  /** It is that line and no more: a curve with nothing along it. */
  readonly bare?: boolean;
}

/** A number in a picture: its property's name, and its control. */
export interface Part {
  readonly key: string;
  readonly held: Held;
}

const NS = "http://www.w3.org/2000/svg";
const S = (tag: string, attributes: Record<string, string | number> = {}, ...children: SVGElement[]): SVGElement => {
  const it = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, String(value));
  it.append(...children);
  return it;
};
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** A line through `points`, with corners `rounding` in, as far as its sides leave room. */
export function pathOf(points: readonly Point[], closed: boolean, rounding = 0): string {
  const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  if (rounding <= 0 || !closed) return `M${points.map(at).join("L")}${closed ? "Z" : ""}`;
  const n = points.length;
  const toward = (from: Point, to: Point): Point => {
    const t = Math.min(0.5, rounding / Math.max(Math.hypot(to.x - from.x, to.y - from.y), 1e-6));
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  };
  return `${points.map((p, i) => `${i === 0 ? "M" : "L"}${at(toward(p, points[(i + n - 1) % n]!))}Q${at(p)} ${at(toward(p, points[(i + 1) % n]!))}`).join("")}Z`;
}

/** The colours of what is pictured, a shape's or a line's. */
const coloursOf = ({ shape, drawn }: Subject): Readonly<Record<string, string>> => shape?.colours ?? drawn?.colours ?? {};
/** How it looks as it is set, its fill and its stroke, `k` px a unit: one with neither is seen by its fill still. */
function asSet(values: Readonly<Record<string, number>>, colours: Readonly<Record<string, string>>, k: number): Record<string, string | number> {
  const { fillAmount = 1, strokeWidth = 0 } = values;
  return {
    fill: colours.fill ?? "#a9c4ff",
    ...(strokeWidth > 0 ? { "fill-opacity": fillAmount, stroke: colours.stroke ?? "#fff", "stroke-width": Math.max(strokeWidth * k, 1.5), "stroke-linejoin": "round" } : fillAmount > 0 ? { "fill-opacity": fillAmount } : {}),
  };
}
/** How many px a unit of a layout's line is, drawn `size` px at its longest. */
function lineScale(lines: readonly (readonly Point[])[], size: number): number {
  const [xs, ys] = [lines.flat().map((p) => p.x), lines.flat().map((p) => p.y)];
  return size / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1);
}

/** The shape, `size` px at its longest, or `per` px a unit, round its middle; and how many px a unit is. */
function shapeAt({ shape, face, edge, line: lines, drawn, bare, files }: Subject, size: number, change: Readonly<Record<string, number>> = {}, look: Record<string, string | number> = {}, per?: number): SVGElement {
  if (shape === undefined) {
    if (lines !== undefined && (bare === true || look.stroke !== undefined || look["fill-opacity"] !== undefined)) {
      const [xs, ys] = [lines.flat().map((p) => p.x), lines.flat().map((p) => p.y)];
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = lineScale(lines, size);
      return S("path", { d: lines.map((line) => pathOf(line.map((p) => ({ x: (p.x - (left + right) / 2) * k, y: (p.y - (top + bottom) / 2) * k })), false)).join(""), ...asSet(drawn?.values ?? {}, drawn?.colours ?? {}, k), ...look });
    }
    const its = look.fill === "none" && edge !== undefined ? edge(look) : face?.();
    if (its === undefined || (look.fill === "none" && edge === undefined)) return S("rect", { x: -size * 0.36, y: -size * 0.36, width: size * 0.72, height: size * 0.72, rx: size * 0.12, fill: "#a9c4ff", ...look });
    for (const [name, value] of Object.entries({ x: -size / 2, y: -size / 2, width: size, height: size, ...look })) its.setAttribute(name, String(value));
    return its;
  }
  const values = { ...shape.values, ...change };
  const glow = shape.kind === "glow";
  const { line, closed, hollow } = outline(shape.kind === "glow" ? "disc" : shape.kind, glow ? { ...values, radius: (values.radius ?? 0) + (values.spread ?? 1) } : values, 72);
  const [xs, ys] = [line.map((p) => p.x), line.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = per ?? size / Math.max(right - left, bottom - top, 1);
  if (shape.kind === "image") {
    // Its edge is its frame's, which is what it is moved and sized by.
    const [w, h] = [(right - left) * k, (bottom - top) * k];
    if (look.fill === "none" || look["fill-opacity"] !== undefined) return S("rect", { x: -w / 2, y: -h / 2, width: w, height: h, fill: "none", ...look });
    const its = imageFace(values, shape.colours, k, look, files);
    if (its !== undefined) return its;
  }
  const moved = line.map((p) => ({ x: (p.x - (left + right) / 2) * k, y: (p.y - (top + bottom) / 2) * k }));
  const d = pathOf(moved, closed, (values.rounding ?? 0) * k);
  const own = shape.colours.fill ?? "#a9c4ff";
  const seen = asSet(values, shape.colours, k);
  if (look.fill === "none") return S("path", { d, ...look });
  // What is only a line is as thick as it is.
  if (!closed || hollow === true) return S("path", { d, fill: "none", stroke: own, "stroke-width": clamp((values.width ?? 2) * k, 1.5, size / 2), "stroke-linecap": "round", ...look });
  return S("path", { d, ...seen, ...(glow ? { style: `filter:blur(${(size / 9).toFixed(1)}px)` } : {}), ...look });
}

/** A shape among others, where it is. */
export interface PlacedShape {
  readonly kind: string;
  readonly values: Readonly<Record<string, number>>;
  readonly colours: Readonly<Record<string, string>>;
  readonly place: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number };
}
/** Several shapes as they are together, back to front: a component's; with `look`, their outlines alone. */
export function shapesFace(shapes: readonly PlacedShape[], look?: Readonly<Record<string, string | number>>): SVGElement {
  const reach: Point[] = [];
  const drawn = shapes.map(({ kind, values, colours, place }) => {
    const it = outline(kind === "glow" ? "disc" : kind, kind === "glow" ? { ...values, radius: (values.radius ?? 0) + (values.spread ?? 1) } : values, 72).line;
    const [xs, ys] = [it.map((p) => p.x), it.map((p) => p.y)];
    reach.push(...it.map((p) => turned(p, place.angle, place.scale)).map((p) => ({ x: p.x + place.x, y: p.y + place.y })));
    // Drawn round its own middle: put back where that is.
    const middle = `${(Math.min(...xs) + Math.max(...xs)) / 2} ${(Math.min(...ys) + Math.max(...ys)) / 2}`;
    return S("g", { transform: `translate(${place.x} ${place.y}) rotate(${place.angle}) scale(${place.scale}) translate(${middle})`, opacity: look === undefined ? values.opacity ?? 1 : 1 }, shapeAt({ shape: { kind, values, colours } }, 1, {}, look === undefined ? {} : { ...look, "vector-effect": "non-scaling-stroke" }, 1));
  });
  const [xs, ys] = [reach.map((p) => p.x), reach.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(right - left, bottom - top, 1);
  return S("svg", { viewBox: `${(left + right - size) / 2} ${(top + bottom - size) / 2} ${size} ${size}`, overflow: "visible" }, ...drawn);
}

/** As far as one stroke counts on what doubles every 110 px: four times what it was. */
const DOUBLED = 220;

/** `from` after a finger has gone `px` toward more: the whole track is `TRAVEL` px. */
export function pulled(from: number, px: number, scale: Scale): number {
  // One that spans many times its least (a star's pinch) goes by how many times itself, as a scale does.
  if (scale.min > 0 && scale.max / scale.min >= 50) return clamp(from * 2 ** (px / 110), scale.min, scale.max);
  return fromFraction(clamp(toFraction(from, scale) + px / TRAVEL, 0, 1), scale);
}

/** What a picture is drawn from: the numbers as set, those moved now, and the room there is. */
interface Drawing {
  readonly subject: Subject;
  readonly width: number;
  readonly height: number;
  readonly set: Readonly<Record<string, number>>;
  readonly now: Readonly<Record<string, number>>;
  readonly standing?: Standing | undefined;
  /** Its numbers when the picture was made. */
  readonly first: Readonly<Record<string, number>>;
  /** Where a middle is met, as it is dragged. */
  readonly met: readonly ("x" | "y")[];
}
/** What moves is drawn in the colour of what moves it. */
const LIVE = { fill: "none", stroke: "var(--c, #ffab5e)", "stroke-width": 2 };
const DASHED = { fill: "none", stroke: "#fff", "stroke-opacity": 0.7, "stroke-dasharray": "3 3" };

/** How large the shape is in every picture, at its longest. */
const sizeIn = ({ width, height }: Pick<Drawing, "width" | "height">): number => Math.min(width, height) * 0.62;

const DRAWN: Readonly<Record<PictureName, (on: Drawing) => SVGElement[]>> = {
  turn({ subject, width, height, set, now }) {
    const size = sizeIn({ width, height });
    const r = size / 2 + 6;
    const [at, a] = [set.angle!, ((((set.angle! % 360) + 540) % 360) - 180) * (Math.PI / 180)];
    return [
      ...Array.from({ length: 24 }, (_, i) => S("line", { y1: -r - 2, y2: -r - (i % 6 === 0 ? 8 : 5), stroke: i % 6 === 0 ? "#8b91ab" : "#3a3f5e", transform: `rotate(${i * 15})` })),
      S("path", { d: `M0 0V${-r}A${r} ${r} 0 0 ${a > 0 ? 1 : 0} ${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}Z`, fill: "#7f95ff33" }),
      S("g", { transform: `rotate(${at})` }, shapeAt(subject, size), S("circle", { cy: -r, r: 5, fill: "#fff" })),
      ...(now.angle === undefined ? [] : [S("g", { transform: `rotate(${now.angle})` }, S("circle", { cy: -r, r: 4, fill: "var(--c, #ffab5e)" }))]),
    ];
  },
  scale({ subject, width, height, set, now }) {
    const room = Math.min(width, height);
    const most = Math.max(set.scale!, now.scale ?? 0, 0.01);
    const one = Math.min(sizeIn({ width, height }), room / most);
    return [
      ...(set.scale! > 0 ? [shapeAt(subject, one * set.scale!)] : []),
      shapeAt(subject, one, {}, DASHED),
      ...(now.scale === undefined || now.scale <= 0 ? [] : [shapeAt(subject, one * now.scale, {}, LIVE)]),
    ];
  },
  place({ subject, width, height, set, now, standing, met }) {
    const { canvas, origin, angle, scale } = standing ?? { canvas: { width: 390, height: 390 }, origin: { x: 0, y: 0 }, angle: 0, scale: 1 };
    const k = Math.min(width / canvas.width, height / canvas.height);
    const [w, h] = [canvas.width * k, canvas.height * k];
    const on = (values: Readonly<Record<string, number>>): Point => {
      const by = turned({ x: values.x ?? set.x ?? 0, y: values.y ?? set.y ?? 0 }, angle, scale);
      return { x: (origin.x + by.x) * k, y: (origin.y + by.y) * k };
    };
    const spot = ({ x, y }: Point, live: boolean): SVGElement => {
      const edge = { x: clamp(x, -w / 2 + 5, w / 2 - 5), y: clamp(y, -h / 2 + 5, h / 2 - 5) };
      // Off the canvas, which way it went.
      if (Math.abs(x) > w / 2 || Math.abs(y) > h / 2) return S("path", { d: "M7 0L-4 -6V6Z", fill: live ? "var(--c, #ffab5e)" : "#ffd27a", transform: `translate(${edge.x} ${edge.y}) rotate(${(Math.atan2(y - edge.y, x - edge.x) * 180) / Math.PI})` });
      return S("g", { transform: `translate(${x} ${y})` }, live ? S("circle", { r: 4, fill: "var(--c, #ffab5e)" }) : shapeAt(subject, clamp(standing === undefined ? 0 : Math.max(standing.box.right - standing.box.left, standing.box.bottom - standing.box.top) * k, 12, Math.min(w, h))));
    };
    const at = on(set);
    const line = (axis: "x" | "y", d: string) => S("path", { d, stroke: met.includes(axis) ? "#ffd27a" : "#2b2f45" });
    const from = { x: origin.x * k, y: origin.y * k };
    return [
      S("rect", { x: -w / 2, y: -h / 2, width: w, height: h, fill: "#000", stroke: "#3a3f5e" }),
      line("x", `M0 ${-h / 2}V${h / 2}`), line("y", `M${-w / 2} 0H${w / 2}`),
      S("line", { x1: from.x, y1: from.y, x2: clamp(at.x, -w / 2, w / 2), y2: clamp(at.y, -h / 2, h / 2), stroke: "#7f95ff", "stroke-dasharray": "2 3" }),
      spot(at, false),
      ...(now.x === undefined && now.y === undefined ? [] : [spot(on({ ...set, ...now }), true)]),
    ];
  },
  size({ subject, width, height, set, now, first }) {
    const values = subject.shape?.values ?? {};
    const { stretch = 1, tall = 1 } = values;
    const flat = outline(subject.shape?.kind === "glow" ? "disc" : subject.shape?.kind ?? "disc", { ...values, radius: 1, stretch, tall }, 72).line;
    const span = (axis: "x" | "y") => Math.max(...flat.map((p) => p[axis])) - Math.min(...flat.map((p) => p[axis]));
    // Locked, it has one of them, and the other goes with it.
    const wide = subject.shape === undefined ? 1 : span("x") / span("y") || 1;
    const both = (it: Readonly<Record<string, number>>) => [it.width ?? (it.height === undefined ? undefined : it.height * wide), it.height ?? (it.width === undefined ? undefined : it.width / wide)] as const;
    // A size linked below nothing is drawn as none.
    const [w, h] = both(set).map((it) => Math.max(0, it ?? 0)) as [number, number];
    const [nw = w, nh = h] = set.width === undefined || set.height === undefined ? both(now) : [now.width, now.height];
    const [lw, lh] = [Math.max(0, nw), Math.max(0, nh)];
    // As large as in the others at the size it was; dragged, it grows from there as far as there is room.
    const [fw = 0, fh = 0] = both(first);
    const k = Math.min(sizeIn({ width, height }) / (Math.max(fw, fh) || 1), (width - 8) / Math.max(w, lw, 1e-6), (height - 8) / Math.max(h, lh, 1e-6));
    // As it is, stretched to the two: its own middle is the picture's.
    const it = shapeAt(subject, 100, { stretch: 1, tall: 1 });
    const long = Math.max(span("x") / stretch, span("y") / tall);
    return [
      S("g", { transform: `scale(${(w * k) / ((100 * span("x")) / stretch / long)} ${(h * k) / ((100 * span("y")) / tall / long)})` }, it),
      S("rect", { x: (-w * k) / 2, y: (-h * k) / 2, width: w * k, height: h * k, fill: "none", stroke: "#7f95ff" }),
      ...(now.width === undefined && now.height === undefined ? [] : [S("rect", { x: (-lw * k) / 2, y: (-lh * k) / 2, width: lw * k, height: lh * k, ...LIVE })]),
      S("circle", { cx: (w * k) / 2, cy: (-h * k) / 2, r: 5, fill: "#fff" }),
    ];
  },
  points({ subject, width, height, set, now }) {
    const [key, n] = Object.entries(set)[0]!;
    const room = sizeIn({ width, height });
    const count = Math.round(now[key] ?? n);
    // A dot over each, unless its corners were moved from their even places.
    const even = subject.shape?.kind !== "free";
    const { stretch = 1, tall = 1 } = subject.shape?.values ?? {};
    const dots = even && stretch === tall && count <= 24 ? Array.from({ length: count }, (_, i) => S("circle", { r: count > 12 ? 2 : 3, cy: -room / 2 - 6, fill: "#fff", transform: `rotate(${(i * 360) / count})` })) : [];
    return [shapeAt(subject, room, { ...set, ...now }), ...dots];
  },
  shape({ subject, width, height, set, now }) {
    const room = sizeIn({ width, height });
    return [shapeAt(subject, room, set), ...(Object.keys(now).length === 0 ? [] : [shapeAt(subject, room, { ...set, ...now }, LIVE)])];
  },
  fill({ subject, width, height, set, now }) {
    const colours = coloursOf(subject);
    // Its edge in the colour it is seen by, so one with no fill has its own still.
    const own = (subject.shape?.values ?? subject.drawn?.values)?.strokeWidth! > 0 ? colours.stroke ?? "#a9c4ff" : colours.fill ?? "#a9c4ff";
    return [shapeAt(subject, sizeIn({ width, height }), {}, { "fill-opacity": now.fillAmount ?? set.fillAmount!, stroke: own, "stroke-width": 1.5 })];
  },
  stroke({ subject, width, height, set, now }) {
    // As thick as it is for the shape's size, and seen however thin.
    const size = sizeIn({ width, height });
    const { radius = 40, stretch = 1, tall = 1 } = subject.shape?.values ?? {};
    const k = subject.shape === undefined && subject.line !== undefined ? lineScale(subject.line, size) : size / Math.max(2 * radius * Math.max(stretch, tall), 1);
    const thick = (now.strokeWidth ?? set.strokeWidth!) * k;
    const { fillAmount = subject.shape === undefined ? 0 : 1 } = subject.shape?.values ?? subject.drawn?.values ?? {};
    const edge = thick > 0 ? { fill: "none", stroke: coloursOf(subject).stroke ?? "#fff", "stroke-width": clamp(thick, 1.5, size / 2), "stroke-linejoin": "round" } : DASHED;
    return [shapeAt(subject, size, {}, { "fill-opacity": 0.4 * fillAmount, stroke: "none" }), shapeAt(subject, size, {}, edge)];
  },
  // What shows of its line, over all of it.
  drawn({ subject, width, height, set, now }) {
    const size = sizeIn({ width, height });
    const part = (values: Readonly<Record<string, number>>, look: Record<string, string | number>) => {
      const { strokeStart: start = 0, strokeEnd: end = 1 } = values;
      const long = clamp(end, 0, 1) - clamp(start, 0, 1);
      return long < 0.003 ? [] : [shapeAt(subject, size, {}, { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 1, "stroke-dasharray": `${long.toFixed(4)} ${(1 - long + 0.001).toFixed(4)}`, "stroke-dashoffset": (-start).toFixed(4), ...look })];
    };
    const colours = coloursOf(subject);
    return [
      shapeAt(subject, size, {}, { fill: "none", stroke: "#6a7099", "stroke-width": 1 }),
      ...part(set, { stroke: colours.stroke ?? colours.fill ?? "#fff", "stroke-width": 4 }),
      ...(Object.keys(now).length === 0 ? [] : part({ ...set, ...now }, { stroke: "var(--c, #ffab5e)", "stroke-width": 2 })),
    ];
  },
  shadow({ subject, width, height, set, now }) {
    const values = { shadowX: 0, shadowY: 8, shadowBlur: 12, shadowAmount: 1, ...subject.shape?.values, ...set, ...now };
    const size = sizeIn({ width, height });
    return [
      shapeAt(subject, size, {}, {
        // None, only where it would be.
        ...(values.shadowAmount > 0 ? { fill: subject.shape?.colours.shadow ?? "#10132a", "fill-opacity": 1, stroke: "none", opacity: clamp(values.shadowAmount, 0, 1), style: `filter:blur(${clamp(values.shadowBlur * 0.35, 0, 14).toFixed(1)}px)` } : DASHED),
        transform: `translate(${clamp(values.shadowX * 0.6, -30, 30)} ${clamp(values.shadowY * 0.6, -30, 30)})`,
      }),
      shapeAt(subject, size),
    ];
  },
  // Where it falls, its shadow in its own colour, off or on, on a ground it shows on: it is dragged by its middle.
  falls({ subject, width, height, set, now }) {
    const { shadowX: x, shadowY: y } = { ...set, ...now } as { shadowX: number; shadowY: number };
    const values = subject.shape?.values ?? {};
    const k = Math.min(width, height) / 170;
    const size = Math.min(width, height) * 0.42;
    const own = subject.shape?.colours.shadow ?? "#10132a";
    const [cx, cy] = [clamp(x * k, 8 - width / 2, width / 2 - 8), clamp(y * k, 8 - height / 2, height / 2 - 8)];
    return [
      S("path", { d: `M0 ${-height / 2}V${height / 2}M${-width / 2} 0H${width / 2}`, stroke: "#6a7099" }),
      shapeAt(subject, size, {}, { fill: own, "fill-opacity": 1, stroke: "none", opacity: Math.max(values.shadowAmount ?? 0, 0.35), transform: `translate(${cx} ${cy})`, style: `filter:blur(${((values.shadowBlur ?? 12) * k * 0.5).toFixed(1)}px)` }),
      shapeAt(subject, size),
      S("line", { x2: cx, y2: cy, stroke: "#fff", "stroke-width": 1.5 }),
      S("circle", { cx, cy, r: 6, fill: own, stroke: "#fff", "stroke-width": 2 }),
    ];
  },
  image: ({ subject, width, height, set, now }) => [shapeAt(subject, sizeIn({ width, height }), { ...set, ...now })],
  opacity({ subject, width, height, set, now }) {
    const [key, value] = Object.entries(set)[0]!;
    return [shapeAt(subject, sizeIn({ width, height }), {}, { opacity: clamp(now[key] ?? value, 0, 1) })];
  },
};

export interface PictureOptions {
  readonly name: PictureName;
  readonly parts: readonly Part[];
  readonly subject: Subject;
  readonly standing?: () => Standing | undefined;
  readonly placing?: () => Placing | undefined;
}
export interface ValuePicture {
  readonly element: HTMLElement;
  /** Draw it again, if something has moved it since. */
  readonly now: () => void;
  /** Its numbers from where they are, for a finger `dx` and `dy` px from where it began, the px of it from the picture's middle. */
  readonly take: () => { move(dx: number, dy: number, from: Point): void; done(): void };
}

/** A picture of `parts`, in the room its element has. */
export function valuePicture({ name, parts, subject, standing, placing }: PictureOptions): ValuePicture {
  const element = el("span", `value-picture of-${name}`);
  // Its own, however many pictures the subject has.
  const files: Kept = { files: [], next: 0 };
  let met: ("x" | "y")[] = [];
  const read = (of: (held: Held) => number | undefined) => Object.fromEntries(parts.flatMap(({ key, held }) => {
    const value = of(held);
    return value === undefined ? [] : [[key, value]];
  }));
  /** What moves it now, where that shows. */
  const moving = (held: Held) => (held.now === undefined || Math.abs(held.now - held.value) <= (held.scale.max - held.scale.min) / 400 ? undefined : held.now);
  const first = read((held) => held.value);
  const paint = () => {
    const [width, height] = [element.clientWidth, element.clientHeight];
    if (width === 0 || height === 0) return;
    files.next = 0;
    const svg = S("svg", { viewBox: `${-width / 2} ${-height / 2} ${width} ${height}`, "aria-hidden": "true" });
    svg.append(...DRAWN[name]({ subject: { ...subject, files }, width: width - 4, height: height - 4, first, set: read((held) => held.value), now: read(moving), standing: standing?.(), met }));
    element.replaceChildren(svg);
  };
  let was = "";
  const now = () => {
    const is = parts.map(({ held }) => moving(held)?.toPrecision(3)).join();
    if (is === was) return;
    was = is;
    paint();
  };
  // Known once it is on the page; and a slider beside it moves it too.
  new ResizeObserver(paint).observe(element);
  for (const { held } of parts) held.moved = held.settled = paint;
  const take = () => {
    const from = parts.map(({ held }) => held.value);
    const at = (key: string) => parts.findIndex((part) => part.key === key);
    const put = (i: number, to: number) => void (i >= 0 && parts[i]!.held.drag(to));
    const catching = name === "place" ? placing?.() : undefined;
    const on = name === "place" ? standing?.() : undefined;
    let [turn, last] = [from[0]!, undefined as number | undefined];
    return {
      move(dx: number, dy: number, { x, y }: Point) {
        if (name === "turn") {
          const a = (Math.atan2(x, -y) * 180) / Math.PI;
          // By how far round the finger goes, from wherever it took hold.
          if (Math.hypot(x, y) > 6) {
            turn += last === undefined ? 0 : ((a - last + 540) % 360) - 180;
            last = a;
          }
          put(0, wrapped(snapped(turn), parts[0]!.held.scale));
        } else if (name === "place") {
          // As far on the canvas as the finger goes, in the place's own numbers.
          const asked = turned({ x: dx, y: dy }, -(on?.angle ?? 0), 1 / (on?.scale ?? 1));
          const [i, j] = [at("x"), at("y")];
          const free = { x: i < 0 ? 0 : asked.x, y: j < 0 ? 0 : asked.y };
          const to = catching?.move(free, 7 / (on?.scale ?? 1));
          met = (to?.lines ?? []).filter((line) => line.met).map((line) => line.axis);
          put(i, from[i]! + (to ?? free).x);
          put(j, from[j]! + (to ?? free).y);
        } else if (name === "falls") {
          // Never past where its slider goes.
          for (const [i, by] of [[0, dx], [1, dy]] as const) put(i, clamp(from[i]! + by, parts[i]!.held.scale.min, parts[i]!.held.scale.max));
        } else if (name === "scale") put(0, Math.max(from[0]!, 0.05) * 2 ** (clamp(dx - dy, -DOUBLED, DOUBLED) / 110));
        else if (name === "size") {
          // A layout's are how many times its own.
          if (subject.shape === undefined) {
            put(at("width"), Math.max(from[at("width")] ?? 1, 0.05) * 2 ** (clamp(dx, -DOUBLED, DOUBLED) / 110));
            put(at("height"), Math.max(from[at("height")] ?? 1, 0.05) * 2 ** (clamp(-dy, -DOUBLED, DOUBLED) / 110));
          }
          // Locked, they are one number.
          else if (parts.length === 1) put(0, from[0]! + (at("height") === 0 ? -dy : dx - dy));
          else {
            put(at("width"), from[at("width")]! + dx);
            put(at("height"), from[at("height")]! - dy);
          }
        } else if (name === "drawn") {
          // Where it ends, never before it starts.
          const i = at("strokeEnd");
          if (i >= 0) put(i, Math.max(from[at("strokeStart")] ?? 0, pulled(from[i]!, dx - dy, parts[i]!.held.scale)));
        } else {
          put(0, pulled(from[0]!, dx - dy, parts[0]!.held.scale));
        }
        paint();
      },
      done() {
        met = [];
        catching?.done();
        parts.forEach(({ held }, i) => {
          if (held.value !== from[i]) held.drop();
        });
        paint();
      },
    };
  };
  return { element, now, take };
}

/**
 * A finger on `surface`: what `take` gives is moved by it, once it has gone far enough to be a drag. The panels hold
 * still meanwhile. When it was last dragged is given, so that the click after it is not taken for a touch.
 */
export function dragsPicture(surface: HTMLElement, middle: HTMLElement, take: () => ReturnType<ValuePicture["take"]>): { readonly at: number } {
  const last = { at: -Infinity };
  surface.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const box = middle.getBoundingClientRect();
    let [x0, y0] = [event.clientX, event.clientY];
    let going: { readonly taken: ReturnType<ValuePicture["take"]>; readonly release: () => void } | undefined;
    const ended = new AbortController();
    const { signal } = ended;
    surface.addEventListener("pointermove", (e) => {
      if (e.pointerId !== event.pointerId) return;
      if (going === undefined) {
        const [dx, dy] = [e.clientX - x0, e.clientY - y0];
        if (Math.hypot(dx, dy) < 6) return;
        // Sideways along a row that goes on is the row's own; a mouse has its wheel for that.
        if (e.pointerType !== "mouse" && surface.closest(".value-pictures.long") !== null && Math.abs(dx) > Math.abs(dy)) return ended.abort();
        // Beside its sliders the list goes up and down.
        if (e.pointerType !== "mouse" && surface.closest(".value-set, .value-room .value-card, .part-tabs") !== null && !surface.classList.contains("free") && Math.abs(dy) > Math.abs(dx)) return ended.abort();
        [x0, y0] = [e.clientX, e.clientY];
        going = { taken: take(), release: grab() };
        surface.setPointerCapture(e.pointerId);
        surface.classList.add("drag");
      }
      going.taken.move(e.clientX - x0, e.clientY - y0, { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 });
    }, { signal });
    const done = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      ended.abort();
      if (going === undefined) return;
      last.at = e.timeStamp;
      surface.classList.remove("drag");
      going.taken.done();
      going.release();
    };
    surface.addEventListener("pointerup", done, { signal });
    surface.addEventListener("pointercancel", done, { signal });
  });
  return last;
}
