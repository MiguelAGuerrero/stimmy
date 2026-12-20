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

import type { ComponentKind, PropertyKind } from "../scene/index.ts";

/** What every component has: where it sits relative to its entity, and how large. */
export const PLACE: Readonly<Record<string, PropertyKind>> = {
  x: { type: "length", rest: 0, label: "across", about: "across from the entity's centre" },
  y: { type: "length", rest: 0, label: "down", about: "down from the entity's centre" },
  scale: { type: "number", rest: 1, range: { min: 0, max: 10 }, about: "its lengths, multiplied" },
  angle: { type: "angle", rest: 0, label: "turn", about: "its turn in degrees, clockwise; what is nested in it turns with it" },
};

/** A colour in OKLCH, one property per channel: lightness, chroma, and hue in degrees (it wraps). */
const colour = (name: string, l: number, c: number, h: number): Record<string, PropertyKind> => ({
  [`${name}.l`]: { type: "amount", rest: l, range: { min: 0, max: 1 }, about: `${name}: lightness` },
  [`${name}.c`]: { type: "number", rest: c, range: { min: 0, max: 0.37 }, about: `${name}: chroma` },
  [`${name}.h`]: { type: "angle", rest: h, about: `${name}: hue` },
});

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
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", about: "how visible it is" },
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
      radius: { type: "length", rest: 0, range: { min: 0, max: 1000 }, label: "starts at", about: "where its light starts to fade" },
      strength: { type: "amount", rest: 0, range: { min: 0, max: 1 }, label: "brightness", about: "how bright it is" },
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
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", about: "how visible it is" },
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
      alpha: { type: "amount", rest: 1, range: { min: 0, max: 1 }, label: "shows", about: "how visible it is" },
      ...colour("fill", 0.812, 0.086, 258.2),
    },
    reach: "radius",
    colours: ["fill"],
    colourLabels: { fill: "colour" },
    glyph: "⬡",
  },
};
