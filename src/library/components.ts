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
// A `form` is the superformula's shape (docs/components-plan.md): one kind
// for circles, flowers, stars, petals, squircles and gears, its presets the
// library's (FORMS, src/library/forms.ts).
//
// A `free` polygon has corners of its own, each moved from where an even shape
// has it (src/library/corners.ts): regular until one is.
//
// A kind may be heard rather than seen: a `voice` is a sound that plays for
// as long as its entity is in the scene, its pitch, loudness and brightness
// properties like a disc's radius, so whatever moves the entity can move its
// sound, and one state can shape both (docs/sound-component-plan.md). The
// audio renderer (web/audio/voices.ts) plays it; the drawing leaves it out.
//
// Each property says which of the Inspector's sections it is in (Transform,
// Shape, Appearance, Sound; Shape when not said), and whether it is rare
// enough to fold under Advanced (docs/mockups/lanes.html).

import type { ComponentKind, PropertyKind } from "../scene/index.ts";
import { CORNERS_LEAST, CORNERS_MOST, SIDE_CURVES } from "./corners.ts";

/** What every component has: where it sits relative to its entity, and how large. */
export const PLACE: Readonly<Record<string, PropertyKind>> = {
  x: { type: "length", rest: 0, label: "across", section: "transform", about: "across from the entity's centre" },
  y: { type: "length", rest: 0, label: "down", section: "transform", about: "down from the entity's centre" },
  scale: { type: "number", rest: 1, range: { min: 0, max: 10 }, section: "transform", about: "its lengths, multiplied" },
  angle: { type: "angle", rest: 0, label: "turn", section: "transform", about: "its turn in degrees, clockwise; what is nested in it turns with it" },
};

/** A colour in OKLCH, one property per channel: lightness, chroma, and hue in degrees (it wraps). */
const colour = (name: string, l: number, c: number, h: number): Record<string, PropertyKind> => ({
  [`${name}.l`]: { type: "amount", rest: l, range: { min: 0, max: 1 }, section: "appearance", about: `${name}: lightness` },
  [`${name}.c`]: { type: "number", rest: c, range: { min: 0, max: 0.37 }, section: "appearance", about: `${name}: chroma` },
  [`${name}.h`]: { type: "angle", rest: h, section: "appearance", about: `${name}: hue` },
});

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

export const COMPONENTS: Readonly<Record<string, ComponentKind>> = {
  disc: {
    about: "a filled circle with a soft edge",
    properties: {
      radius: { type: "length", rest: 80, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to its edge" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "●",
  },
  ring: {
    about: "a thin glowing outline",
    properties: {
      radius: { type: "length", rest: 80, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to the line" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "○",
  },
  glow: {
    about: "soft light: it lightens what is inside its reach, and fades outward from there",
    properties: {
      radius: { type: "length", rest: 0, range: { min: 0, max: 1000 }, label: "starts at", advanced: true, about: "where its light starts to fade" },
      strength: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "brightness", section: "appearance", about: "how bright it is" },
      spread: { type: "length", rest: 27, range: { min: 1, max: 500 }, about: "how far out it fades to a third" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "✺",
  },
  line: {
    about: "a straight stroke with a soft glow: from its place, `length` along its turn (0 points right), `width` thick; where lines cross, their light adds",
    properties: {
      length: { type: "length", rest: 80, range: { min: 0, max: 2000 }, about: "from its place to its end, along its turn" },
      width: { type: "length", rest: 2, range: { min: 0.5, max: 200 }, about: "how thick it is" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "length",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "╱",
  },
  polygon: {
    about: "a filled shape with straight sides: a triangle, a hexagon …; a star when its points are drawn in; at turn 0 a corner points up",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to a corner" },
      sides: { type: "number", rest: 6, range: { min: 3, max: 12 }, about: "how many sides (corners, for a star): rounded to a whole number" },
      star: { type: "amount", rest: 0, range: { min: 0, max: 0.95 }, about: "how far between the corners are drawn in: 0 a polygon, toward 1 a sharp star" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "⬡",
  },
  free: {
    about: "a filled shape with corners of its own and sides that may curve: even and straight until one is moved, sitting on a flat side at turn 0; a triangle, a square, a rectangle, an arrow, a leaf",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to a corner, when even: what its corners are moved in shares of" },
      corners: { type: "number", rest: 5, range: { min: CORNERS_LEAST, max: CORNERS_MOST }, about: "how many corners: rounded to a whole number" },
      curve: { type: "number", rest: 0, range: { min: 0, max: SIDE_CURVES.length - 1 }, choices: SIDE_CURVES, about: "what every side follows from one corner to the next" },
      bend: { type: "number", rest: 0.5, range: { min: -1, max: 1 }, about: "how far a curved side leaves the straight one: 0 not at all, below 0 the other way" },
      ...moved,
      ...bent,
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "◆",
  },
  form: {
    about: "a filled shape drawn from one formula, the superformula (Gielis): its edge's distance at each angle. Its points, pinch and roundness make a circle, a flower, a star, a petal, a squircle, a gear and everything between; at turn 0 a point is up",
    properties: {
      radius: { type: "length", rest: 40, range: { min: 0, max: 1000 }, label: "size", about: "from its centre to its farthest point" },
      points: { type: "number", rest: 6, range: { min: 0, max: 24 }, about: "how many lobes or corners: 0 a circle; rounded to a whole number" },
      pinch: { type: "number", rest: 1, range: { min: 0.2, max: 20 }, about: "low draws its points in sharp, high fills it out" },
      round: { type: "number", rest: 3, range: { min: 0.2, max: 20 }, about: "how round each lobe is: low pointed, high square" },
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", section: "appearance", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "✿",
  },
  voice: {
    about: "a sound that plays while its entity is in the scene: a tone (or noise) through a low-pass filter, silent at rest, and a note plucked at each event that strikes it; move its loudness, pitch and brightness as you would a disc's size",
    properties: {
      level: { type: "amount", rest: 0, range: { min: 0, max: 1 }, section: "sound", label: "loudness", about: "how loud it is: 0 silent" },
      note: { type: "number", rest: 57, range: { min: 24, max: 96 }, section: "sound", label: "pitch", about: "its pitch, as a MIDI note (60 is middle C, 69 is A4); between notes it glides" },
      bright: { type: "number", rest: 1200, range: { min: 100, max: 12000 }, section: "sound", label: "brightness", about: "the filter's cutoff, in hertz: low is dark and soft, high is bright" },
      edge: { type: "number", rest: 1, range: { min: 0.5, max: 15 }, section: "sound", advanced: true, about: "the filter's resonance: a ring at the cutoff" },
      wobble: { type: "number", rest: 0, range: { min: 0, max: 2 }, section: "sound", advanced: true, about: "a wobble of the pitch, ± semitones: 0, none" },
      rate: { type: "number", rest: 5, range: { min: 0.2, max: 24 }, section: "sound", advanced: true, label: "wobble speed", about: "the wobble's speed, in hertz" },
      wave: { type: "number", rest: 1, range: { min: 0, max: 4 }, section: "sound", advanced: true, about: "its tone: 0 sine, 1 triangle, 2 square, 3 sawtooth, 4 noise; rounded to a whole number" },
      strike: { type: "amount", rest: 0.8, range: { min: 0, max: 1 }, section: "sound", advanced: true, label: "pluck", about: "how loud a struck note is: the voice is struck by the events its use names (`strikes`), at its pitch and brightness" },
      ring: { type: "number", rest: 0.6, range: { min: 0.05, max: 4 }, section: "sound", advanced: true, about: "seconds a struck note takes to fade" },
    },
    heard: true,
    glyph: "♪",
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
    about: "the path an arrangement lays its copies along: unseen but for its guide; move, turn or scale it and every copy follows",
    properties: {},
    unseen: true,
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
