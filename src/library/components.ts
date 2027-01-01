// Component kinds: what an entity can be made of, as data (docs/model-review.md,
// point 7). Each kind lists every property it can render, with its type, its
// rest and its range. An entity names its components and changes only the
// rests and ranges it needs (`components` in src/scene/entity.ts); a component
// `disc` gives the entity properties `disc.radius`, `disc.fill.h` ...
//
// Every component also has a place relative to its entity: `x` and `y` in CSS
// pixels, a `scale` and an `angle` (degrees, clockwise); a component nested in
// another is placed, scaled and turned in its parent's frame. A kind also says what code outside it may ask about:
// its reach (how far it extends, for a touch, a frame or a nested component),
// its colours and its glyph, so nothing else names a kind or its properties.
// The engine knows nothing of drawing: the renderer (web/render/shapes.ts)
// draws each kind, by its name, from these properties.
//
// A `ribbon` is a band whose height and thickness may each be a formula along
// it, worked out at a few points (src/scene/curved.ts) and drawn as one smooth curve.
//
// A `form` is the superformula's shape (docs/components-plan.md): one kind
// for circles, flowers, stars, petals, squircles and gears, its presets the
// library's (FORMS, src/library/forms.ts).
//
// A `free` polygon has corners of its own, each moved from where an even shape
// has it (src/library/corners.ts): regular until one is.
//
// An `image` is a picture (src/library/images.ts) coloured by the component:
// smoke, and whatever else would take a thousand shapes to draw.
//
// A kind may be heard rather than seen: a `voice` is a sound that plays for
// as long as its entity is in the scene, its pitch, loudness and brightness
// properties like a disc's radius, so whatever moves the entity can move its
// sound, and one state can shape both (docs/sound-component-plan.md). The
// audio renderer (web/audio/voices.ts) plays it; the drawing leaves it out.
//
// A kind seen says how it is shaped in place, as formulas of its properties:
// its `box`, and the `handles` a finger drags (web/ui/shape-box.ts). A new kind
// that has them is moved, turned and shaped on the scene like the rest.
//
// Each property says which of the Inspector's sections it is in (Transform,
// Shape, Appearance, Sound; Shape when not said), and whether it is rare
// enough to fold under Advanced (docs/mockups/lanes.html).

import type { ComponentKind, PropertyKind, ShapeHandle } from "../scene/index.ts";
import { SOUNDS } from "./sounds.ts";
import { CORNERS_LEAST, CORNERS_MOST, SIDE_CURVES, SIDE_HOLDS } from "./corners.ts";
import { IMAGE_FRAMES, IMAGES } from "./images.ts";

/** What every component has: where it sits relative to its entity, and how large. */
export const PLACE: Readonly<Record<string, PropertyKind>> = {
  x: { type: "length", rest: 0, label: "across", section: "transform", about: "across from the entity's centre" },
  y: { type: "length", rest: 0, label: "down", section: "transform", about: "down from the entity's centre" },
  scale: { type: "number", rest: 1, range: { min: 0, max: 10 }, section: "transform", about: "its lengths, multiplied" },
  angle: { type: "angle", rest: 0, label: "turn", section: "transform", about: "its turn in degrees, clockwise; what is nested in it turns with it" },
  opacity: { type: "amount", rest: 1, range: { min: 0, max: 1 }, section: "appearance", about: "how much of it shows, with all that is nested in it, as one picture" },
};

/** What any shape may have that says when it sends, for others to answer (src/scene/sent.ts): only one that says so has it. */
export const SENDS: PropertyKind = { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "transform", advanced: true, about: "when it sends, and how strongly: each time this comes on, what every formula reads as sent" };

/** A colour in OKLCH, one property per channel: lightness, chroma, and hue in degrees (it wraps). */
const colour = (name: string, l: number, c: number, h: number): Record<string, PropertyKind> => ({
  [`${name}.l`]: { type: "amount", rest: l, range: { min: 0, max: 1 }, section: "appearance", about: `${name}: lightness` },
  [`${name}.c`]: { type: "number", rest: c, range: { min: 0, max: 0.37 }, section: "appearance", about: `${name}: chroma` },
  [`${name}.h`]: { type: "angle", rest: h, section: "appearance", about: `${name}: hue` },
});

/** Properties that change nothing while `other` is 0. */
const onlyWith = (other: string, properties: Record<string, PropertyKind>): Record<string, PropertyKind> => Object.fromEntries(Object.entries(properties).map(([name, property]) => [name, { ...property, with: other }]));

/**
 * How much of a line is drawn: from `strokeStart` to `strokeEnd` of its length,
 * so a motion draws it on, wipes it away or sends a piece of it along
 * (docs/mockups/draw-lines.html). A line that is closed starts at the top and
 * goes clockwise; `strokeShift` takes where it starts round it, and `strokeTaper`
 * thins it toward its start.
 */
const DRAWN: Readonly<Record<string, PropertyKind>> = {
  strokeStart: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "stroke start", section: "appearance", spare: true, about: "how far along its line what shows of it starts: 0 at its start" },
  strokeEnd: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "stroke end", section: "appearance", spare: true, about: "how far along its line what shows of it ends: 1 at its end" },
  strokeShift: { type: "number", rest: 0, range: { min: 0, max: 1 }, wraps: true, label: "stroke shift", section: "appearance", spare: true, about: "how far along its line both are moved: 1 is once round" },
  strokeTaper: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "stroke taper", section: "appearance", spare: true, about: "how thin it is where it starts: 1 to nothing" },
};

/**
 * What every body (a shape that covers what is beneath it) has besides its
 * colour: how much of its fill shows, a stroke just inside its edge, so its
 * size stays (with no fill, a stroke is all there is: a circle is a ring), and a shadow
 * behind it. Light has neither: it has no edge, and casts none. The shadow
 * falls the same way on the screen however the shape is turned; it is a deep
 * violet, not black, as the canvas is black and would hide it.
 */
const EDGED: Readonly<Record<string, PropertyKind>> = {
  fillAmount: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "fill opacity", section: "appearance", about: "how much of its inside shows: 0 hollow, only its stroke" },
  strokeWidth: { type: "length", rest: 0, range: { min: 0, max: 40 }, label: "stroke width", section: "shape", about: "how thick a line runs just inside its edge: 0 none" },
  ...onlyWith("strokeWidth", { ...colour("stroke", 0.97, 0.02, 258.2), ...DRAWN }),
  shadowAmount: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "shadow opacity", section: "appearance", about: "how strong the shadow behind it is: 0 none" },
  ...onlyWith("shadowAmount", {
    ...colour("shadow", 0.3, 0.07, 285),
    shadowX: { type: "length", rest: 0, range: { min: -60, max: 60 }, label: "shadow x", section: "appearance", about: "how far across its shadow falls" },
    shadowY: { type: "length", rest: 8, range: { min: -60, max: 60 }, label: "shadow y", section: "appearance", about: "how far down its shadow falls" },
    shadowBlur: { type: "length", rest: 12, range: { min: 0, max: 60 }, label: "shadow blur", section: "appearance", about: "how soft its shadow's edge is" },
  }),
};
/** A body's own colour, which with no fill is nowhere. */
const FILL = onlyWith("fillAmount", colour("fill", 0.812, 0.086, 258.2));
const EDGED_COLOURS = { colours: ["fill", "stroke", "shadow"], colourLabels: { fill: "fill colour", stroke: "stroke colour", shadow: "shadow colour" } } as const;
/** How round a shape with corners has them, in pixels, as far as its sides leave room. */
const ROUNDING: PropertyKind = { type: "length", rest: 0, range: { min: 0, max: 100 }, label: "corner radius", section: "shape", about: "how round its corners are: 0 sharp" };

/**
 * A shape's width and its height, each alone: its size, multiplied. An editor
 * shows what they come to, in pixels (web/ui/measures.ts); the size stays one
 * property, so one link grows a shape evenly.
 */
const ALONE: Readonly<Record<"stretch" | "tall", PropertyKind>> = {
  stretch: { type: "number", rest: 1, range: { min: 0.05, max: 20 }, label: "stretch across", about: "its width alone, for its size: 2 twice as wide" },
  tall: { type: "number", rest: 1, range: { min: 0.05, max: 20 }, label: "stretch up", about: "its height alone, for its size: 2 twice as tall" },
};

/**
 * The box and handles of a shape that reaches `edge * tall` up and down and
 * `edge * stretch` across: a corner keeps its proportions, a side changes its
 * width or its height alone. `sized` gives the property that makes its edge
 * so far out.
 */
function stretched(edge: string, sized: (edge: string) => Record<string, string>): Pick<ComponentKind, "box" | "handles"> {
  const corner = (name: string, x: 1 | -1, y: 1 | -1): ShapeHandle => ({
    name, x: `${x} * ${edge} * stretch`, y: `${y} * ${edge} * tall`,
    // The nearest point to the finger on the line from the middle out through the corner.
    set: sized(`(${x} * x * stretch + ${y} * y * tall) / (stretch * stretch + tall * tall)`),
  });
  const across = (name: string, x: 1 | -1): ShapeHandle => ({ name, x: `${x} * ${edge} * stretch`, y: 0, set: { stretch: `clamp(${x} * x / max(${edge}, 0.01), 0.05, 20)` } });
  const down = (name: string, y: 1 | -1): ShapeHandle => ({ name, x: 0, y: `${y} * ${edge} * tall`, set: { tall: `clamp(${y} * y / max(${edge}, 0.01), 0.05, 20)` } });
  return {
    box: { left: `-1 * ${edge} * stretch`, right: `${edge} * stretch`, top: `-1 * ${edge} * tall`, bottom: `${edge} * tall` },
    handles: [
      across("left", -1), across("right", 1), down("top", -1), down("bottom", 1),
      corner("top left", -1, -1), corner("top right", 1, -1), corner("bottom right", 1, 1), corner("bottom left", -1, 1),
    ],
  };
}
/** A shape as far out as its `radius`. */
const ROUND = stretched("radius", (edge) => ({ radius: `max(${edge}, 1)` }));
/** A free polygon's corners: how far each is moved from its even place, in shares of the shape's radius. */
const moved: Record<string, PropertyKind> = Object.fromEntries(
  Array.from({ length: CORNERS_MOST }, (_, k) => k + 1).flatMap((n) => [
    [`x${n}`, { type: "number", rest: 0, range: { min: -3, max: 3 }, label: `corner ${n} across`, advanced: true, about: `corner ${n}, moved across from its even place: 1 is the shape's size` }],
    [`y${n}`, { type: "number", rest: 0, range: { min: -3, max: 3 }, label: `corner ${n} down`, advanced: true, about: `corner ${n}, moved down from its even place: 1 is the shape's size` }],
  ] satisfies [string, PropertyKind][]),
);

/** What each of a free polygon's sides follows, if not what the shape says for all, and how much more or less it bends. */
const bent: Record<string, PropertyKind> = Object.fromEntries(
  Array.from({ length: CORNERS_MOST }, (_, k) => k + 1).flatMap((n) => [
    [`curve${n}`, { type: "number", rest: 0, range: { min: 0, max: SIDE_CURVES.length }, choices: ["same", ...SIDE_CURVES], label: `side ${n} curve`, advanced: true, about: `what side ${n}, from corner ${n} to the next, follows: the shape's curve, or one of its own` }],
    [`bend${n}`, { type: "number", rest: 0, range: { min: -2, max: 2 }, label: `side ${n} bend`, advanced: true, about: `added to the shape's bend, for side ${n}` }],
  ] satisfies [string, PropertyKind][]),
);

/** How many points a ribbon's height and its thickness are worked out at, from one end to the other: as many as the shader is given (web/render/shapes.ts). */
export const RIBBON_POINTS = { rise: 14, width: 6 } as const;
/** What each of them adds there. */
const ribboned: Record<string, PropertyKind> = Object.fromEntries(
  Object.entries(RIBBON_POINTS).flatMap(([name, points]) => Array.from({ length: points }, (_, k) => [`${name}${k + 1}`, { type: "length", rest: 0, advanced: true, inner: true, about: `added to its ${name === "rise" ? "height" : "thickness"} at point ${k + 1} of ${points}` }] satisfies [string, PropertyKind])),
);

/** A free polygon's box, round all its corners, and its handles: each corner its own, and the box's to size it whole. */
const CORNERED = ((): Pick<ComponentKind, "box" | "handles"> => {
  const all = Array.from({ length: CORNERS_MOST }, (_, k) => k + 1);
  const count = `round(clamp(corners, ${CORNERS_LEAST}, ${CORNERS_MOST}))`;
  // Where an even shape has it (src/library/corners.ts, evenCorner).
  const at = (n: number) => `(pi + pi * ${2 * n - 1} / ${count})`;
  const even = (n: number) => ({ x: `sin(${at(n)})`, y: `(-1 * cos(${at(n)}))` });
  const there = (n: number) => `${count} >= ${n}`;
  // How far the farthest corner is that way, in shares of its radius: never less than its centre.
  const far = (axis: "x" | "y", sign: 1 | -1) => all.reduce((most, n) => `max(${most}, (${there(n)}) * ${sign} * (${even(n)[axis]} + ${axis}${n}))`, "0.05");
  const reach = { left: far("x", -1), right: far("x", 1), top: far("y", -1), bottom: far("y", 1) };
  const sideAt = { left: `(-1 * radius * stretch * ${reach.left})`, right: `(radius * stretch * ${reach.right})`, top: `(-1 * radius * tall * ${reach.top})`, bottom: `(radius * tall * ${reach.bottom})` };
  const { left, right, top, bottom } = sideAt;
  /** How far the finger is that way. */
  const out = (axis: "x" | "y", sign: 1 | -1) => `max(${sign} * ${axis}, 1)`;
  const across = (name: "left" | "right", sign: 1 | -1): ShapeHandle => ({ name, x: sideAt[name], y: `(${top} + ${bottom}) / 2`, set: { stretch: `clamp(${out("x", sign)} / max(radius * ${reach[name]}, 1), 0.05, 20)` } });
  const down = (name: "top" | "bottom", sign: 1 | -1): ShapeHandle => ({ name, x: `(${left} + ${right}) / 2`, y: sideAt[name], set: { tall: `clamp(${out("y", sign)} / max(radius * ${reach[name]}, 1), 0.05, 20)` } });
  const whole = (v: "top" | "bottom", h: "left" | "right"): ShapeHandle => {
    const [w, t] = [`(stretch * ${reach[h]})`, `(tall * ${reach[v]})`];
    return { name: `${v} ${h}`, x: sideAt[h], y: sideAt[v], set: { radius: `max((${out("x", h === "left" ? -1 : 1)} * ${w} + ${out("y", v === "top" ? -1 : 1)} * ${t}) / (${w} * ${w} + ${t} * ${t}), 1)` } };
  };
  const corner = (n: number) => ({ x: `radius * stretch * (${even(n).x} + x${n})`, y: `radius * tall * (${even(n).y} + y${n})` });
  /** A side, held where its curve is out from the straight one (SIDE_HOLDS): out bends it out, in bends it in, and near straight is straight. */
  const bend = (n: number): ShapeHandle => {
    const from = corner(n);
    // The next corner, or for the last side, the first.
    const next = corner((n % CORNERS_MOST) + 1);
    const first = corner(1);
    const last = `(${count} == ${n})`;
    const to = n === CORNERS_MOST ? first : { x: `(${last} * ${first.x} + (1 - ${last}) * ${next.x})`, y: `(${last} * ${first.y} + (1 - ${last}) * ${next.y})` };
    const [ex, ey] = [`(${to.x} - ${from.x})`, `(${to.y} - ${from.y})`];
    // What it follows: its own curve, or the shape's.
    const own = `round(clamp(curve${n}, 0, ${SIDE_CURVES.length}))`;
    const curve = `((${own} > 0) * (${own} - 1) + (${own} == 0) * round(clamp(curve, 0, ${SIDE_CURVES.length - 1})))`;
    // A straight side's, and what each curve that differs has more: worked out every frame, so kept short.
    const held = (what: "along" | "out") => `(${[SIDE_HOLDS[0]![what], ...SIDE_HOLDS.flatMap((hold, k) => (hold[what] === SIDE_HOLDS[0]![what] ? [] : [`(${curve} == ${k}) * (${hold[what] - SIDE_HOLDS[0]![what]})`]))].join(" + ")})`;
    // The shape's bend is in it only if it follows a curve.
    const every = `(${curve} > 0) * bend`;
    const height = `${held("out")} * clamp(${every} + bend${n}, -1, 1)`;
    const [ax, ay] = [`(${from.x} + ${ex} * ${held("along")})`, `(${from.y} + ${ey} * ${held("along")})`];
    const asked = `clamp(((x - ${ax}) * ${ey} - (y - ${ay}) * ${ex}) / max(${ex} * ${ex} + ${ey} * ${ey}, 0.01) / ${held("out")}, -1, 1)`;
    return {
      name: `side ${n}`, when: there(n), own: true, between: true,
      x: `${ax} + ${ey} * ${height}`, y: `${ay} - ${ex} * ${height}`,
      set: { [`bend${n}`]: `(abs(${asked}) > 0.05) * ${asked} - ${every}` },
    };
  };
  return {
    box: { left, right, top, bottom },
    handles: [
      across("left", -1), across("right", 1), down("top", -1), down("bottom", 1),
      whole("top", "left"), whole("top", "right"), whole("bottom", "right"), whole("bottom", "left"),
      ...all.map(bend),
      ...all.map((n): ShapeHandle => ({
        name: `corner ${n}`, when: there(n), own: true,
        ...corner(n),
        set: { [`x${n}`]: `clamp(x / max(radius * stretch, 0.01) - ${even(n).x}, -3, 3)`, [`y${n}`]: `clamp(y / max(radius * tall, 0.01) - ${even(n).y}, -3, 3)` },
      })),
    ],
  };
})();

export const COMPONENTS: Readonly<Record<string, ComponentKind>> = {
  disc: {
    about: "a filled circle with a soft edge",
    properties: {
      radius: { type: "length", rest: 80, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to its edge" },
      ...ALONE,
      ...FILL,
      ...EDGED,
    },
    reach: "radius",
    ...EDGED_COLOURS,
    ...ROUND,
    glyph: "●",
  },
  ring: {
    about: "a glowing outline, thin until its line is made thicker",
    properties: {
      radius: { type: "length", rest: 80, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to the line" },
      width: { type: "length", rest: 2.5, range: { min: 0.5, max: 200 }, label: "thickness", about: "how thick its line is: it grows inward, so the ring's size stays" },
      ...DRAWN,
      ...ALONE,
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    ...ROUND,
    light: true,
    glyph: "○",
  },
  glow: {
    about: "soft light: it lightens what is inside its reach, and fades outward from there",
    properties: {
      radius: { type: "length", rest: 0, range: { min: 0, max: 1000 }, label: "starts at", advanced: true, about: "where its light starts to fade" },
      strength: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "brightness", section: "appearance", about: "how bright it is" },
      spread: { type: "length", rest: 27, range: { min: 1, max: 500 }, about: "how far out it fades to a third" },
      lobes: { type: "number", rest: 0, range: { min: 0, max: 12 }, whole: true, advanced: true, about: "how many times its light reaches out and draws in, going round" },
      wavy: { type: "amount", rest: 0, range: { min: 0, max: 0.6 }, advanced: true, about: "how far it does: 0, it is round" },
      ...ALONE,
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    // Its light has no edge: its box is where it has faded to a third.
    sized: "spread",
    ...stretched("(radius + spread)", (edge) => ({ spread: `max(${edge} - radius, 1)` })),
    light: true,
    glyph: "✺",
  },
  line: {
    about: "a straight stroke with a soft glow: from its place, `length` along its turn (0 points right), `width` thick; where lines cross, their light adds",
    properties: {
      length: { type: "length", rest: 80, range: { min: 0, max: 2000 }, about: "from its place to its end, along its turn" },
      width: { type: "length", rest: 2, range: { min: 0.5, max: 200 }, label: "thickness", about: "how thick it is" },
      ...DRAWN,
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "length",
    thick: "width",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    box: { left: 0, right: "length", top: "-0.5 * width", bottom: "0.5 * width" },
    handles: [
      // Either end goes to the finger, the other staying where it is.
      { name: "start", x: 0, y: 0, move: { x: "x", y: "y" }, set: { length: "sqrt(pow(length - x, 2) + y * y)" }, turn: "deg(atan2(-1 * y, length - x))" },
      { name: "end", x: "length", y: 0, set: { length: "sqrt(x * x + y * y)" }, turn: "deg(atan2(y, x))" },
      { name: "thickness", x: "length / 2", y: "0.5 * width", set: { width: "clamp(2 * abs(y), 0.5, 200)" } },
    ],
    light: true,
    glyph: "╱",
  },
  polygon: {
    about: "a filled shape with straight sides: a triangle, a hexagon …; a star when its points are drawn in; at turn 0 a corner points up",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to a corner" },
      ...ALONE,
      sides: { type: "number", rest: 6, range: { min: 3, max: 12 }, whole: true, about: "how many sides (corners, for a star): rounded to a whole number" },
      star: { type: "amount", rest: 0, range: { min: 0, max: 0.95 }, about: "how far between the corners are drawn in: 0 a polygon, toward 1 a sharp star" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...FILL,
      rounding: ROUNDING,
      ...EDGED,
    },
    reach: "radius",
    ...EDGED_COLOURS,
    ...ROUND,
    glyph: "⬡",
  },
  free: {
    about: "a filled shape with corners of its own and sides that may curve: even and straight until one is moved, sitting on a flat side at turn 0; a triangle, a square, a rectangle, an arrow, a leaf",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to a corner, when even: what its corners are moved in shares of" },
      ...ALONE,
      corners: { type: "number", rest: 5, range: { min: CORNERS_LEAST, max: CORNERS_MOST }, whole: true, about: "how many corners: rounded to a whole number" },
      curve: { type: "number", rest: 0, range: { min: 0, max: SIDE_CURVES.length - 1 }, choices: SIDE_CURVES, about: "what every side follows from one corner to the next" },
      bend: { type: "number", rest: 0.5, range: { min: -1, max: 1 }, about: "how far a curved side leaves the straight one: 0 not at all, below 0 the other way" },
      ...moved,
      ...bent,
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...FILL,
      rounding: ROUNDING,
      ...EDGED,
    },
    reach: "radius",
    ...EDGED_COLOURS,
    ...CORNERED,
    glyph: "◆",
  },
  ribbon: {
    about: "a band from side to side that curves: how high it runs and how thick it is, each one number, or a formula of `along`, 0 at its left end and 1 at its right",
    properties: {
      radius: { type: "length", rest: 80, range: { min: 0, max: 1000 }, label: "size", about: "from its middle to either end" },
      rise: { type: "length", rest: 0, range: { min: -300, max: 300 }, about: "how far down from its place it runs: less than 0 up; a formula of `along` curves it" },
      width: { type: "length", rest: 16, range: { min: 0, max: 300 }, label: "thickness", about: "how thick it is: a formula of `along` tapers it" },
      ...ribboned,
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...FILL,
      ...EDGED,
    },
    curves: RIBBON_POINTS,
    reach: "radius",
    ...EDGED_COLOURS,
    box: { left: "-1 * radius", right: "radius", top: "rise - width / 2", bottom: "rise + width / 2" },
    handles: [
      { name: "left", x: "-1 * radius", y: "rise", set: { radius: "max(-1 * x, 1)" } },
      { name: "right", x: "radius", y: "rise", set: { radius: "max(x, 1)" } },
      { name: "thickness", x: 0, y: "rise + width / 2", set: { width: "clamp(2 * abs(y - rise), 0.5, 300)" } },
    ],
    glyph: "≋",
  },
  form: {
    about: "a filled shape drawn from one formula, the superformula (Gielis): its edge's distance at each angle. Its points, pinch and roundness make a circle, a flower, a star, a petal, a squircle, a gear and everything between; at turn 0 a point is up",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to its farthest point" },
      ...ALONE,
      points: { type: "number", rest: 6, range: { min: 0, max: 24 }, whole: true, about: "how many lobes or corners: 0 a circle; rounded to a whole number" },
      pinch: { type: "number", rest: 1, range: { min: 0.2, max: 20 }, about: "low draws its points in sharp, high fills it out" },
      round: { type: "number", rest: 3, range: { min: 0.2, max: 20 }, about: "how round each lobe is: low pointed, high square" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...FILL,
      ...EDGED,
    },
    reach: "radius",
    ...EDGED_COLOURS,
    ...ROUND,
    glyph: "✿",
  },
  voice: {
    about: "a sound that plays while its entity is in the scene: a tone (or noise) through a low-pass filter, silent at rest, and a note plucked at each event that strikes it; move its loudness, pitch and brightness as you would a disc's size",
    properties: {
      level: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "sound", label: "loudness", about: "how loud it is: 0 silent" },
      note: { type: "number", rest: 57, range: { min: 24, max: 96 }, section: "sound", label: "pitch", about: "its pitch, as a MIDI note (60 is middle C, 69 is A4); between notes it glides; a sound is as it was recorded at 57" },
      bright: { type: "number", rest: 1200, range: { min: 100, max: 12000 }, section: "sound", label: "brightness", about: "the filter's cutoff, in hertz: low is dark and soft, high is bright" },
      edge: { type: "number", rest: 1, range: { min: 0.5, max: 15 }, section: "sound", advanced: true, about: "the filter's resonance: a ring at the cutoff" },
      wobble: { type: "number", rest: 0, range: { min: 0, max: 2 }, section: "sound", advanced: true, about: "a wobble of the pitch, ± semitones: 0, none" },
      rate: { type: "number", rest: 5, range: { min: 0.2, max: 24 }, section: "sound", advanced: true, label: "wobble speed", about: "the wobble's speed, in hertz" },
      wave: { type: "number", rest: 1, range: { min: 0, max: SOUNDS.length - 1 }, whole: true, choices: SOUNDS, section: "sound", label: "tone", about: "what it sounds like, of the sounds a voice has of its own: a plain wave, a note, something of nature or a hit" },
      strike: { type: "amount", rest: 0.8, range: { min: 0, max: 1 }, section: "sound", advanced: true, label: "pluck", about: "how loud a struck note is: the voice is struck by the events its use names (`strikes`), at its pitch and brightness" },
      space: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "sound", about: "how much of it sounds in the scene's room, ringing on after it: 0, dry" },
      echo: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "sound", about: "how much of it is repeated, each time quieter, darker and further off: 0, none" },
      ring: { type: "number", rest: 0.6, range: { min: 0.05, max: 4 }, section: "sound", advanced: true, about: "seconds a struck note takes to fade" },
      // Read by one that is played by touch (`ComponentUse.plays`), as each of its steps is made.
      part: { type: "number", rest: 0, range: { min: 0, max: 15 }, whole: true, section: "sound", advanced: true, about: "which of the tunes it knows it plays, from 0, for one that knows several" },
      place: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "sound", advanced: true, about: "how much further into its sound a touch plays from" },
      tempo: { type: "number", rest: 1, range: { min: 0.25, max: 4 }, section: "sound", advanced: true, about: "how fast its steps come: 2, twice as fast" },
      length: { type: "number", rest: 1, range: { min: 0.1, max: 4 }, section: "sound", advanced: true, about: "how long each of its steps sounds" },
    },
    heard: true,
    glyph: "♪",
  },
  bend: {
    about: "how the person's own sounds are bent as they play, all of them: at rest they are as they were recorded; move its pitch, brightness and roughness by what moves the picture, and both change as one",
    properties: {
      pitch: { type: "number", rest: 0, range: { min: -24, max: 24 }, section: "sound", about: "semitones up or down, by its speed, as tape: 12 is twice as fast" },
      bright: { type: "number", rest: 0, range: { min: -1, max: 1 }, section: "sound", label: "brightness", about: "its top taken off below 0, lifted above" },
      rough: { type: "number", rest: 0, range: { min: -1, max: 1 }, section: "sound", label: "roughness", about: "driven until it rasps above 0, smoothed below" },
    },
    heard: true,
    bends: true,
    glyph: "≈",
  },
  image: {
    about: "a picture that holds only light and cover, smoke or a wisp of it, in two colours of its own: one where light falls on it, one where it does not",
    properties: {
      radius: { type: "length", rest: 100, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to the edge of its picture" },
      ...ALONE,
      picture: { type: "number", rest: 0, range: { min: 0, max: IMAGES.length - 1 }, whole: true, choices: IMAGES, about: "which picture it is" },
      frame: { type: "number", rest: 0, range: { min: 0, max: IMAGE_FRAMES - 1 }, whole: true, label: "version", about: "which of the picture's versions, for one that is no film" },
      plays: { type: "number", rest: 0, range: { min: 0, max: 1 }, wraps: true, about: "how far through its film it is, for one that is a film: 1 is once through" },
      repeat: { type: "length", rest: 300, range: { min: 20, max: 2000 }, about: "how wide one repeat of it is, for a surface" },
      slideX: { type: "length", rest: 0, range: { min: -2000, max: 2000 }, label: "slides across", about: "how far across a surface has slid under its edge" },
      slideY: { type: "length", rest: 0, range: { min: -2000, max: 2000 }, label: "slides down", about: "how far down a surface has slid under its edge" },
      shine: { type: "number", rest: 0, range: { min: 0, max: 1 }, wraps: true, section: "appearance", about: "where the light falls from on a surface that glitters: 1 is once round" },
      dissolve: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "appearance", about: "how far it has come apart, its thinnest parts first" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.8, 0.035, 60),
      ...colour("shade", 0.22, 0.03, 290),
    },
    reach: "radius",
    colours: ["fill", "shade"],
    colourLabels: { fill: "light side", shade: "dark side" },
    ...ROUND,
    glyph: "▨",
  },
  // A copy of an arrangement whose place moves (docs/stack-plan.md): what it holds is nested in it.
  pivot: {
    about: "an unseen point that what is nested in it moves, turns and scales with: made for a copy of an arrangement whose place moves",
    properties: {},
    unseen: true,
    glyph: "·",
  },
  // An arrangement's path (docs/path-plan.md): what its copies are laid along, a thing of its own. Its place, turn and
  // scale carry every copy; touching its guide selects it.
  path: {
    about: "the path an arrangement lays its copies along: unseen but for its guide, unless it has a stroke, a line drawn along it, or a fill; move, turn or scale it and every copy follows",
    properties: {
      strokeWidth: { type: "length", rest: 0, range: { min: 0, max: 40 }, label: "stroke width", section: "appearance", about: "how thick a line is drawn along it: 0 none" },
      ...onlyWith("strokeWidth", { ...colour("stroke", 0.812, 0.086, 258.2), ...DRAWN }),
      fillAmount: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "fill opacity", section: "appearance", about: "how much of what it goes round is filled, where its ends meet: 0 none" },
      // Not `fill`, a shape's own colour: what leans a thing's colours leaves a path's, which most have none of, alone.
      ...onlyWith("fillAmount", colour("inside", 0.812, 0.086, 258.2)),
    },
    colours: ["stroke", "inside"],
    colourLabels: { stroke: "stroke colour", inside: "fill colour" },
    unseen: true,
    seenBy: ["strokeWidth", "fillAmount"],
    glyph: "∿",
  },
  // What a path's copies hold (docs/path-plan.md, stage 2): the shape's own properties, one set for every copy.
  each: {
    about: "what each copy of a path holds: a change or a link here is every copy's",
    properties: {},
    unseen: true,
    glyph: "∷",
  },
};
