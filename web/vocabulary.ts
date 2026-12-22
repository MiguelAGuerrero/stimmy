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

/**
 * What an event has besides when it happens, each drawn in the pane under a
 * sound's wave: how strong it is, or how its value goes from start to end.
 */
export type Attribute = "strength" | "rise";

/**
 * The two kinds of event. A discrete one happens at a moment (a tap). A
 * continuous one has a start and an end, and may change in between (a hold, a
 * build-up). Each has its own attributes and no others.
 */
export interface EventForm {
  readonly kind: "discrete" | "continuous";
  readonly attributes: readonly Attribute[];
}

/** An input as the app shows it: its definition, with a label and a meaning always given. */
export interface Word extends InputDefinition {
  /**
   * What a person who is not a builder calls it: shown first where people
   * mark and play sounds ("hold"). The Inspector and devices lead
   * with the input's name.
   */
  readonly label: string;
  /** What it is for here, in a few words: shown beside it in the editor. */
  readonly meaning: string;
  /** Whether a level comes from an event of its own: a rise from a start to an end, rather than a line over the whole sound. */
  readonly rises?: boolean;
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
  hit: { shape: "moment", meaning: "a touch let go at once", label: "tap" },
  note: { shape: "span", meaning: "contact; its end is the release", label: "hold" },
  expression: { shape: "level", meaning: "how much", label: "amount" },
  mod: { shape: "level", meaning: "build-up", label: "build-up", rises: true },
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

/** How an event is named to people: its label ("hold"). */
export function plainName(input: string): string {
  return wordOf(input)?.label ?? input;
}

/** The input `input` names, or undefined if it is private to its entity. */
export function wordOf(input: string): Word | undefined {
  const found = Object.hasOwn(defined, input) ? defined[input]! : undefined;
  if (found === undefined) return undefined;
  // A scene kept before build-ups were events (step 214) has its inputs without it: the default's.
  const rising = (found as Partial<Word>).rises ?? (Object.hasOwn(DEFAULT_INPUTS, input) && DEFAULT_INPUTS[input]!.rises);
  return { ...found, label: found.label ?? input, meaning: found.meaning ?? "", ...(rising ? { rises: true } : {}) };
}

/** The event that gives `input` in a sound, or undefined where none does: a level drawn over all of it. */
export function eventOf(input: string): EventForm | undefined {
  const word = wordOf(input);
  if (word?.shape === "moment") return { kind: "discrete", attributes: ["strength"] };
  if (word?.shape === "span") return { kind: "continuous", attributes: ["strength"] };
  return word?.shape === "level" && word.rises ? { kind: "continuous", attributes: ["rise"] } : undefined;
}
/** Whether `input`'s event has a rise. */
export const rises = (input: string): boolean => eventOf(input)?.attributes.includes("rise") ?? false;

/** The range a shape's values keep to. */
export const rangeOf = rangeOfShape;

/** The inputs sounds are marked with: the scene's first moment and first span. */
export function markWords(): { moment: string; span: string } {
  return { moment: inputNames("moment")[0] ?? "", span: inputNames("span")[0] ?? "" };
}
