// Blend modes: how a layer meets what is beneath it, as data
// (docs/layers-plan.md). A component names one in `blend`; without one it
// meets it as its kind does, a body covering, light adding.
//
// The engine does not read them: the renderer (web/render/blends.ts) works
// each out by its name. They are in photo editors' families, in the order an
// editor offers them.

export interface BlendKind {
  /** What a person calls it. */
  readonly label: string;
  readonly family: "cover" | "darker" | "lighter" | "contrast" | "inverting" | "colour";
  readonly about: string;
}

/** A thing that holds others blends none of itself: each of them meets what is beneath it. */
export const THROUGH = "through";

export const BLENDS: Readonly<Record<string, BlendKind>> = {
  normal: { label: "Normal", family: "cover", about: "covers what is beneath" },
  darken: { label: "Darken", family: "darker", about: "the darker of the two, a channel at a time" },
  multiply: { label: "Multiply", family: "darker", about: "both filters over one light" },
  burn: { label: "Burn", family: "darker", about: "darkens what is beneath, its contrast raised" },
  lighten: { label: "Lighten", family: "lighter", about: "the lighter of the two, a channel at a time" },
  screen: { label: "Screen", family: "lighter", about: "two projectors on one screen" },
  add: { label: "Add", family: "lighter", about: "its light added" },
  dodge: { label: "Dodge", family: "lighter", about: "brightens what is beneath, its contrast raised" },
  overlay: { label: "Overlay", family: "contrast", about: "multiplies the dark beneath, screens the light" },
  soft: { label: "Soft light", family: "contrast", about: "a gentle lamp: lighter where it is light, darker where it is dark" },
  hard: { label: "Hard light", family: "contrast", about: "multiplies where it is dark, screens where it is light" },
  difference: { label: "Difference", family: "inverting", about: "how far apart the two are: white inverts" },
  exclusion: { label: "Exclusion", family: "inverting", about: "a softer difference" },
  subtract: { label: "Subtract", family: "inverting", about: "taken away from what is beneath" },
  hue: { label: "Hue", family: "colour", about: "its hue on what is beneath" },
  saturation: { label: "Saturation", family: "colour", about: "its vividness on what is beneath" },
  colour: { label: "Colour", family: "colour", about: "its hue and vividness on what is beneath" },
  luminosity: { label: "Luminosity", family: "colour", about: "its brightness, coloured by what is beneath" },
};
