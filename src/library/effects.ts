// Effect kinds: what can be done to a picture once it is drawn, as data
// (docs/effects-plan.md). Each lists its knobs as a component kind lists its
// properties, so an effect named `mirror` gives its entity `mirror.angle`,
// `mirror.folds` ..., moved by links and mappings like any property.
//
// The engine knows nothing of pictures: the renderer (web/render/effects.ts)
// draws each kind, by its name, from these properties. Every kind has `mix`:
// at 0 it is not drawn at all.

import type { ComponentKind, EffectKind, LibraryEntry, PropertyKind } from "../scene/index.ts";

export const EFFECTS: Readonly<Record<string, EffectKind>> = {
  camera: {
    about: "where the scene is seen from: moved, closer or farther, and turned",
    view: true,
    properties: {
      x: { type: "length", rest: 0, label: "across", about: "what is in the middle of the view, across from the scene's" },
      y: { type: "length", rest: 0, label: "down", about: "what is in the middle of the view, down from the scene's" },
      zoom: { type: "number", rest: 1, range: { min: 0.25, max: 5 }, about: "how near: 2, everything twice as large" },
      angle: { type: "angle", rest: 0, label: "turn", about: "how far the scene is turned about the middle of the view, in degrees, clockwise" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how far all of it is from the scene as it stands: 0, not at all" },
    },
  },
  adjust: {
    about: "the picture's contrast, brightness and colours changed",
    properties: {
      contrast: { type: "number", rest: 1, range: { min: 0, max: 4 }, about: "how far light and dark are apart: 1 as it was; black, white and middle grey stay" },
      brightness: { type: "number", rest: 1, range: { min: 0, max: 3 }, about: "its light, multiplied: 1 as it was" },
      saturation: { type: "number", rest: 1, range: { min: 0, max: 3 }, about: "how much colour: 1 as it was, 0 grey" },
      hue: { type: "angle", rest: 0, about: "every colour turned round the wheel, in degrees" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of it shows over the picture as it was: 0, none" },
    },
  },
  kaleidoscope: {
    about: "one wedge of the picture, mirrored and repeated all the way round its centre; what lies outside the wedge is not seen",
    properties: {
      folds: { type: "number", rest: 6, range: { min: 2, max: 24 }, whole: true, about: "how many times the wedge and its mirror go round: rounded to a whole number" },
      angle: { type: "angle", rest: 0, label: "turn", about: "where the wedge is, in degrees, clockwise from the right: turning it sweeps the wedge over the scene, and shapes come and go" },
      zoom: { type: "number", rest: 1, range: { min: 0.2, max: 5 }, about: "how large the picture is drawn, from its centre" },
      x: { type: "length", rest: 0, label: "across", about: "its centre, across from the entity's" },
      y: { type: "length", rest: 0, label: "down", about: "its centre, down from the entity's" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of it shows over the picture as it was: 0, none" },
    },
  },
  contour: {
    about: "the picture as a map, its brightness the height: lines run where it is as bright, and what is above a level is one body with one edge, so lights near each other join",
    properties: {
      level: { type: "number", rest: 0.12, range: { min: 0.005, max: 1 }, about: "how bright it is at the edge: lower, and bodies are larger and join sooner" },
      lines: { type: "number", rest: 2.6, range: { min: 0, max: 8 }, about: "how close together the lines are: 0, none" },
      slide: { type: "number", rest: 0, range: { min: 0, max: 1 }, wraps: true, about: "how far the lines have moved outward: 1, each where the next one was" },
      filled: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of the inside of a body shows" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of it shows over the picture as it was: 0, none" },
    },
  },
  trails: {
    about: "what moves leaves its light behind it, fading",
    properties: {
      length: { type: "number", rest: 0.4, range: { min: 0.05, max: 3 }, about: "how long they last: the seconds in which half their light goes" },
      drift: { type: "number", rest: 0, range: { min: -2, max: 2 }, about: "where they go as they fade: above 0 outward from the centre, below 0 in to it" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of them shows over the picture as it was: 0, none" },
    },
  },
  bloom: {
    about: "what is bright shines past its edges, as a light does to the eye",
    properties: {
      amount: { type: "number", rest: 0.35, range: { min: 0, max: 3 }, about: "how much light is added" },
      spread: { type: "number", rest: 0.35, range: { min: 0, max: 1 }, about: "how far it reaches: 0 close to the edge, 1 wide" },
      threshold: { type: "number", rest: 0.1, range: { min: 0, max: 1 }, label: "only above", about: "how bright a thing must be to shine: 0, everything does" },
      mix: { type: "amount", rest: 1, range: { min: 0, max: 1 }, about: "how much of it shows over the picture as it was: 0, none" },
    },
  },
};

/**
 * The same as layers (docs/layers-plan.md): a component that draws nothing
 * and changes what is beneath it, all of it or, clipped, one layer. Its
 * opacity is its mix, and the kaleidoscope's centre, turn and zoom are its
 * place, turn and scale.
 */
export const FILTERS: Readonly<Record<string, ComponentKind>> = Object.fromEntries(Object.entries(EFFECTS).filter(([, { view }]) => view !== true).map(([name, { about, properties }]) => {
  const placed = "x" in properties;
  const own = Object.entries(properties).filter(([key]) => key !== "mix" && !(placed && ["x", "y", "angle", "zoom"].includes(key)));
  return [name, {
    about,
    properties: Object.fromEntries(own.map(([key, property]): [string, PropertyKind] => [key, { ...property, section: "appearance" }])),
    unseen: true,
    filter: true,
    ...(placed || name === "trails" ? {} : { nowhere: true as const }),
    glyph: "✦",
  }];
}));

const layer = (kind: string, about: string, properties: Readonly<Record<string, number>> = {}, label?: string): LibraryEntry => ({ group: "shape", about, ...(label === undefined ? {} : { label }), makes: { kind, properties } });
/** The layers to add: `adjust` by what it is for, then each other effect. */
export const FILTER_ENTRIES: Readonly<Record<string, LibraryEntry>> = {
  contrast: layer("adjust", "light and dark drawn apart", { contrast: 1.8 }),
  brighten: layer("adjust", "more light", { brightness: 1.4 }),
  vivid: layer("adjust", "more colour", { saturation: 1.8 }),
  "hue shift": layer("adjust", "every colour turned round the wheel", { hue: 90 }),
  "bloom light": layer("bloom", EFFECTS.bloom!.about, {}, "bloom"),
  contour: layer("contour", EFFECTS.contour!.about),
  trails: layer("trails", EFFECTS.trails!.about),
  kaleidoscope: layer("kaleidoscope", EFFECTS.kaleidoscope!.about),
};
