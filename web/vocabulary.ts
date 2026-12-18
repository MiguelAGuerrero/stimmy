// The vocabulary: the virtual inputs that any means of interaction produces,
// and any entity listens to. A finger, a key, a generator or a sound are means;
// `hit`, `note` and the rest are what they say. Because the words are shared,
// anything that produces input fits anything that reads it.
//
// It is modelled on a DAW's controls, which are named by the signal they carry
// rather than by the hand that makes them: a note comes from a key, a pad or a
// sequencer alike. See docs/interaction-plan.md.
//
// A convention of the app, not of the engine: the engine keeps arbitrary input
// names. An entity may declare an input outside the vocabulary; the editor
// shows it as private, and nothing offers to drive it.

/**
 * Every word has one shape, which says what values it takes and when:
 *
 *   moment     its strength (0 to 1) for one step, else 0: a drum hit
 *   span       its strength (0 to 1) while on, else 0. Its end is the release
 *   level      0 to 1, moving: a controller
 *   direction  -1 to 1, springing back to 0 when let go: pitch bend
 */
export type Shape = "moment" | "span" | "level" | "direction";

export interface Word {
  readonly shape: Shape;
  /** The DAW control it is modelled on. */
  readonly daw: string;
  /** What it is for here, in a few words: shown beside it in the editor. */
  readonly meaning: string;
  /**
   * What a person who is not a builder calls it: shown first where people
   * mark and play sounds ("hold (note)"). The Inspector and devices lead
   * with the word.
   */
  readonly label: string;
}

export const VOCABULARY = {
  hit: { shape: "moment", daw: "a drum hit, a one-shot trigger", meaning: "a beat", label: "beat" },
  note: { shape: "span", daw: "note on, then note off", meaning: "contact; its end is the release", label: "hold" },
  pressure: { shape: "level", daw: "aftertouch", meaning: "how hard, while a note is on", label: "pressure" },
  expression: { shape: "level", daw: "the expression pedal", meaning: "how much", label: "amount" },
  mod: { shape: "level", daw: "the mod wheel", meaning: "build-up", label: "build-up" },
  bend: { shape: "direction", daw: "pitch bend", meaning: "a lean", label: "lean" },
} as const satisfies Record<string, Word>;

export type WordName = keyof typeof VOCABULARY;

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

/** The word `input` names, or undefined if it is private to its entity. */
export function wordOf(input: string): Word | undefined {
  return Object.hasOwn(VOCABULARY, input) ? VOCABULARY[input as WordName] : undefined;
}

/** The range a shape's values keep to. */
export function rangeOf(shape: Shape): { min: number; max: number } {
  return shape === "direction" ? { min: -1, max: 1 } : { min: 0, max: 1 };
}
