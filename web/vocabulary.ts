// The vocabulary: the virtual inputs that any means of interaction produces,
// and any entity listens to. A finger, a key, a generator or a sound are means;
// `hit`, `note` and the rest are what they say. Because the words are shared,
// anything that produces input fits anything that reads it.
//
// It is modelled on a DAW's controls, which are named by the signal they carry
// rather than by the hand that makes them: a note comes from a key, a pad or a
// sequencer alike. See docs/interaction-plan.md.
//
// The vocabulary is data: the inputs the scene defines (`SceneDefinition.inputs`,
// docs/signals-plan.md), which start as the six defaults below. Nothing in the
// app is written for a particular input. An entity may listen to an input
// the scene does not define; the editor shows it as private, and nothing
// offers to drive it.

import { rangeOfShape, type InputDefinition, type InputDefinitions, type Shape } from "../src/scene/index.ts";

export type { Shape };

/** An input as the app shows it: its definition, with a label and a meaning always given. */
export interface Word extends InputDefinition {
  /**
   * What a person who is not a builder calls it: shown first where people
   * mark and play sounds ("hold (note)"). The Inspector and devices lead
   * with the input's name.
   */
  readonly label: string;
  /** What it is for here, in a few words: shown beside it in the editor. */
  readonly meaning: string;
}

/**
 * The defaults: the inputs every scene starts with, each modelled on a DAW's
 * control (hit: a drum hit; note: note on, then note off; pressure:
 * aftertouch; expression: the expression pedal; mod: the mod wheel; bend:
 * pitch bend). Nothing in the app is written for these six: it reads
 * whichever inputs the scene defines (docs/signals-plan.md). None has shaping,
 * so each arrives as it is given.
 */
export const DEFAULT_INPUTS: Readonly<Record<string, Word>> = {
  hit: { shape: "moment", meaning: "a beat", label: "beat" },
  note: { shape: "span", meaning: "contact; its end is the release", label: "hold" },
  expression: { shape: "level", meaning: "how much", label: "amount" },
  mod: { shape: "level", meaning: "build-up", label: "build-up" },
  pressure: { shape: "level", meaning: "how hard, while a note is on", label: "pressure" },
  bend: { shape: "direction", meaning: "a lean", label: "lean" },
};

/** The inputs the app reads: the running scene's, set once it is made. */
let defined: InputDefinitions = DEFAULT_INPUTS;

/** Read `inputs` from now on: the scene's own. */
export function useInputs(inputs: InputDefinitions): void {
  defined = inputs;
}

/** Every defined input's name, or those of one shape, in the order defined. */
export function inputNames(shape?: Shape): string[] {
  return Object.entries(defined).filter(([, input]) => shape === undefined || input.shape === shape).map(([name]) => name);
}

/** Each shape's colour, wherever the editor tags an input with it. */
export const SHAPE_COLOURS: Readonly<Record<Shape, string>> = {
  moment: "#ff8c9a",
  span: "#7fb0ff",
  level: "#6bdfb0",
  direction: "#ffc46b",
};

/** Each shape's glyph, so a shape is not told by colour alone. */
export const SHAPE_GLYPHS: Readonly<Record<Shape, string>> = { moment: "▲", span: "▬", level: "◢", direction: "⇆" };

/** How a word is named where people mark and play: its label first, the word after ("hold (note)"). */
export function plainName(input: string): string {
  const word = wordOf(input);
  return word === undefined || word.label === input ? input : `${word.label} (${input})`;
}

/** The input `input` names, or undefined if it is private to its entity. */
export function wordOf(input: string): Word | undefined {
  const found = Object.hasOwn(defined, input) ? defined[input]! : undefined;
  return found === undefined ? undefined : { ...found, label: found.label ?? input, meaning: found.meaning ?? "" };
}

/** The range a shape's values keep to. */
export const rangeOf = rangeOfShape;

/** The inputs sounds are marked with: the scene's first moment and first span. */
export function markWords(): { moment: string; span: string } {
  return { moment: inputNames("moment")[0] ?? "", span: inputNames("span")[0] ?? "" };
}
