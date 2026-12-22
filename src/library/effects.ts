// Effect kinds: what can be done to a picture once it is drawn, as data
// (docs/effects-plan.md). Each lists its knobs as a component kind lists its
// properties, so an effect named `mirror` gives its entity `mirror.angle`,
// `mirror.folds` ..., moved by links and mappings like any property.
//
// The engine knows nothing of pictures: the renderer (web/render/effects.ts)
// draws each kind, by its name, from these properties. Every kind has `mix`:
// at 0 it is not drawn at all.

import type { EffectKind } from "../scene/index.ts";

export const EFFECTS: Readonly<Record<string, EffectKind>> = {
  kaleidoscope: {
    about: "one wedge of the picture, mirrored and repeated all the way round its centre; what lies outside the wedge is not seen",
    properties: {
      folds: { type: "number", rest: 6, range: { min: 2, max: 24 }, about: "how many times the wedge and its mirror go round: rounded to a whole number" },
      angle: { type: "angle", rest: 0, label: "turn", about: "where the wedge is, in degrees, clockwise from the right: turning it sweeps the wedge over the scene, and shapes come and go" },
      zoom: { type: "number", rest: 1, range: { min: 0.2, max: 5 }, about: "how large the picture is drawn, from its centre" },
      x: { type: "length", rest: 0, label: "across", about: "its centre, across from the entity's" },
      y: { type: "length", rest: 0, label: "down", about: "its centre, down from the entity's" },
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
