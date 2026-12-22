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
};
