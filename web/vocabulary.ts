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

import { BEATS, formulaOf, rangeOfShape, TEMPO, type InputDefinition, type InputDefinitions, type Shape } from "../src/scene/index.ts";
import { CALM, checkHarmony, type Harmony } from "./sources/harmony.ts";

export type { Shape };

/**
 * What an event has besides when it happens, each drawn in the pane under a
 * sound's wave: how strong it is, how its value goes from start to end, or
 * where it goes.
 */
export type Attribute = "strength" | "rise" | "path";

/**
 * The two kinds of event. A discrete one happens at a moment (a tap). A
 * continuous one has a start and an end, and may change in between (a hold, a
 * build-up, a drag). Each has its own attributes and no others.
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
  /** Where it is an event that lands somewhere (a tap): the inputs that say where, from the middle of the shape. */
  readonly lands?: { readonly across: string; readonly up: string };
  /** The same however far the shape reaches, as a finger is told: from its middle, in shares of FINGER_FAR (a formula's `tap.x`, step 360). */
  readonly spot?: { readonly across: string; readonly up: string };
  /** Where it is an event that moves (a drag): the inputs that say where it is, from the middle of the shape, and how fast it goes. */
  readonly path?: { readonly across: string; readonly up: string; readonly speed: string };
  /** Where it is an event that goes somewhere as it happens (a flick): the inputs that say which way, as far as it is strong. */
  readonly flies?: { readonly across: string; readonly up: string };
  /** Whether only a hand gives it: no sound is marked with it. */
  readonly byHand?: boolean;
  /** The same for every shape that listens, whichever one it began on: that there is one, and where it is from that shape's own middle, past its edges too. */
  readonly finger?: { readonly on: string; readonly across: string; readonly up: string };
  /** The same for everything that listens, whatever is touched: that something is, whether it is something to go to, and where its middle is from the listener's own (web/found.ts). */
  readonly finds?: { readonly on: string; readonly thing: string; readonly across: string; readonly up: string };
  /** Where it is the scene's harmony (web/sources/harmony.ts): the chords that follow one another, each giving it its lean, and drawing to itself what the scene's voices play. */
  readonly chords?: Harmony;
  /** Where it is how long, in seconds, what the scene strikes takes to be heard: what is judged by ear goes by it. */
  readonly lags?: boolean;
  /** Where it is what a sound is like as it is heard, read from the sound itself (web/sources/ear.ts): which part of that. */
  readonly ear?: "lands" | "loud" | "high" | "rough";
  /** Where it is what two fingers on one thing do together (web/two-fingers.ts): that there are two, how far apart they went, or how far round. */
  readonly two?: "on" | "pinch" | "twist";
}

/** How fast a harmony's lean is given, a second: a chord's colour comes over several seconds, as its notes come one by one. */
const DRIFTS = { preset: "limitRate", x: "signal", rate: 0.2, initial: 0 };

/**
 * A harmony for a scene to add to its inputs: nothing has one unless it says
 * so. It leans as its chords do, from -1 to 1, for links to take to a hue.
 */
export const HARMONY: Readonly<Record<string, Word>> = {
  harmony: { shape: "direction", meaning: "the chord of the moment, cool to warm", label: "harmony", shaping: DRIFTS, chords: CALM },
};

/** For a scene to add to its inputs: how late it is heard, which no scene is told unless it says so. */
export const LAG: Readonly<Record<string, Word>> = {
  lag: { shape: "level", meaning: "how long a note takes to be heard, in seconds", label: "sound delay", shaping: { preset: "limitRate", x: "signal", rate: 0.1, initial: 0 }, lags: true },
};
/** The input of the scene's that says so, if one does. */
export const lagInput = (): string | undefined => Object.keys(defined).find((input) => (defined[input] as Partial<Word>).lags === true);

/**
 * For a scene to add to its inputs: what the sounds on its pad are like, read
 * from each sound itself, so that another sound is another input. When one
 * lands is its marks' to say; all that play at once are told as one
 * (`createListener`, web/sources/ear.ts).
 */
export const HEARD: Readonly<Record<string, Word>> = {
  heardHit: { shape: "moment", meaning: "a sound lands", label: "sound lands", ear: "lands" },
  heardLoud: { shape: "level", meaning: "how loud what is heard is", label: "sound loudness", ear: "loud" },
  heardHigh: { shape: "level", meaning: "how high it is, from a deep kick to a hat", label: "sound height", ear: "high" },
  heardRough: { shape: "level", meaning: "how rough it is, from a pure tone to noise", label: "sound roughness", ear: "rough" },
};
/** The scene's inputs that say what is heard, each with what of it; empty for a scene that does not listen. */
export const earInputs = (): readonly (readonly [string, NonNullable<Word["ear"]>])[] => (ears ??= Object.entries(defined).flatMap(([input, word]) => {
  const { ear } = word as Partial<Word>;
  return ear === undefined ? [] : [[input, ear] as const];
}));
let ears: readonly (readonly [string, NonNullable<Word["ear"]>])[] | undefined;

/** A pinch and a twist, each from where the second finger came down, while `pinching`: as the fingers have them, for a scene that eases them itself. */
export const TWO_FINGERS: Readonly<Record<string, Word>> = {
  pinching: { shape: "span", meaning: "two fingers on it", label: "two fingers", two: "on" },
  pinch: { shape: "direction", meaning: "how far apart they have gone, or together", label: "pinch", two: "pinch" },
  twist: { shape: "direction", meaning: "how far round they have gone", label: "twist", two: "twist" },
};
/** The scene's inputs that two fingers give, each with what of it. */
export const twoInputs = (): readonly (readonly [string, NonNullable<Word["two"]>])[] => (twos ??= Object.entries(defined).flatMap(([input, word]) => {
  const { two } = word as Partial<Word>;
  return two === undefined ? [] : [[input, two] as const];
}));
let twos: readonly (readonly [string, NonNullable<Word["two"]>])[] | undefined;

/** The scene's harmony, read once for the inputs in use: undefined for a scene without one. */
let harmony: { readonly input: string; readonly harmony: Harmony } | undefined | null = null;
/** The scene's harmony, and the input that gives it: the first of its inputs that has chords. */
export function harmonyOf(): { readonly input: string; readonly harmony: Harmony } | undefined {
  if (harmony !== null) return harmony;
  harmony = undefined;
  for (const [input, word] of Object.entries(defined)) {
    const its = checkHarmony((word as Partial<Word>).chords);
    if (its === undefined) continue;
    harmony = { input, harmony: its };
    break;
  }
  return harmony;
}

/**
 * The bar that was played (src/scene/bars.ts), on the thing that listens, and in
 * the whole scene: every scene has these. A tap or a sound counts
 * alike, each for what it was like.
 */
export const PLAYED_BAR: Readonly<Record<string, Word>> = {
  barLike: { shape: "level", meaning: "how like the bar before it the bar played on it is", label: "like the last bar", bar: { tells: "like", of: "hit" } },
  barBusy: { shape: "level", meaning: "how many steps of the bar are struck", label: "busy", bar: { tells: "busy", of: "hit" } },
  barOff: { shape: "level", meaning: "how many beats of the bar are jumped over", label: "off the beat", bar: { tells: "off", of: "hit" } },
  barRising: { shape: "level", meaning: "busier than the bar before, over a half, or less", label: "rising", bar: { tells: "rising", of: "hit" } },
  sceneLike: { shape: "level", meaning: "how like the bar before it the bar played in the scene is", label: "scene like its last bar", bar: { tells: "like", of: "hit", whose: "scene" } },
  sceneBusy: { shape: "level", meaning: "how many steps of the scene's bar are struck", label: "scene busy", bar: { tells: "busy", of: "hit", whose: "scene" } },
  sceneOff: { shape: "level", meaning: "how many beats of the scene's bar are jumped over", label: "scene off the beat", bar: { tells: "off", of: "hit", whose: "scene" } },
  sceneRising: { shape: "level", meaning: "busier than the scene's bar before, over a half, or less", label: "scene rising", bar: { tells: "rising", of: "hit", whose: "scene" } },
  barHeard: { shape: "moment", meaning: "a bar has been heard to its end", label: "bar heard", bar: { tells: "whole", of: "hit" } },
};
/** And, for a scene to add to its inputs, one whose formulas draw or play that bar: how high each step was (`stepOf`), what the last to land was like, and how far it was from its step. */
export const BAR_STEPS: Readonly<Record<string, Word>> = {
  barHighs: { shape: "level", meaning: "how high each step of the bar was, in one number", label: "the bar's notes", bar: { tells: "highs", of: "hit" } },
  lastLoud: { shape: "level", meaning: "how loud the last to land was", label: "last loud", bar: { tells: "loud", of: "hit" } },
  lastHigh: { shape: "level", meaning: "how high the last to land was", label: "last high", bar: { tells: "high", of: "hit" } },
  lastRough: { shape: "level", meaning: "how rough the last to land was", label: "last rough", bar: { tells: "rough", of: "hit" } },
  offStep: { shape: "direction", meaning: "how far the last tap was from its step: -1 early, 1 late", label: "off its step", beat: { tells: "off", of: "hit", per: 4 } },
};

/** Where a drag is, given at most this fast, in the shape's radii a second: past FULL_SPEED (web/sources/path.ts), so only a jump is slowed. */
const SLIDES = { preset: "limitRate", x: "signal", rate: 6, initial: 0 };

/**
 * The defaults: the inputs every scene starts with, each modelled on a DAW's
 * control (hit: a drum hit; note: note on, then note off; pressure:
 * aftertouch; expression: the expression pedal; mod: the mod wheel; bend:
 * pitch bend), and a drag, with where it is and how fast it goes. Nothing in
 * the app is written for these by name: it reads whichever inputs the scene
 * defines (docs/signals-plan.md). Each arrives as it is given, but where a drag
 * is: that slides, so a shape goes to the finger and back rather than jumps.
 */
export const DEFAULT_INPUTS: Readonly<Record<string, Word>> = {
  hit: { shape: "moment", meaning: "a touch let go at once", label: "tap", lands: { across: "hitAcross", up: "hitUp" }, spot: { across: "tapAcross", up: "tapUp" }, finds: { on: "touched", thing: "touchedThing", across: "touchedAcross", up: "touchedUp" } },
  hitAcross: { shape: "direction", meaning: "where a tap lands, left to right: -1 and 1 at the shape's edges", label: "tap across" },
  hitUp: { shape: "direction", meaning: "where a tap lands, down to up: -1 and 1 at the shape's edges", label: "tap up" },
  tapAcross: { shape: "direction", meaning: "where a tap lands, left to right, however large the shape is", label: "tap spot across" },
  tapUp: { shape: "direction", meaning: "where a tap lands, down to up, however large the shape is", label: "tap spot up" },
  note: { shape: "span", meaning: "contact; its end is the release", label: "hold" },
  expression: { shape: "level", meaning: "how much", label: "amount" },
  mod: { shape: "level", meaning: "build-up", label: "build-up", rises: true },
  pressure: { shape: "level", meaning: "how hard, while a note is on", label: "pressure" },
  bend: { shape: "direction", meaning: "a lean", label: "lean" },
  drag: { shape: "span", meaning: "moved over the shape; its end is letting go", label: "drag", path: { across: "dragAcross", up: "dragUp", speed: "dragSpeed" }, finger: { on: "finger", across: "fingerAcross", up: "fingerUp" } },
  dragAcross: { shape: "direction", meaning: "where a drag is, left to right: -1 and 1 at the shape's edges", label: "drag across", shaping: SLIDES },
  dragUp: { shape: "direction", meaning: "where a drag is, down to up: -1 and 1 at the shape's edges", label: "drag up", shaping: SLIDES },
  dragSpeed: { shape: "level", meaning: "how fast a drag goes", label: "drag speed" },
  finger: { shape: "span", meaning: "a finger moving anywhere in the scene", label: "finger" },
  fingerAcross: { shape: "direction", meaning: "where it is, left to right, from the middle of what hears it", label: "finger across" },
  fingerUp: { shape: "direction", meaning: "where it is, down to up, from the middle of what hears it", label: "finger up" },
  touched: { shape: "span", meaning: "a touch on anything in the scene", label: "touched" },
  touchedThing: { shape: "level", meaning: "whether what is touched is something to go to, not what is behind it all", label: "touched a thing" },
  touchedAcross: { shape: "direction", meaning: "where what is touched is, left to right, from the middle of what hears it", label: "touched across" },
  touchedUp: { shape: "direction", meaning: "where what is touched is, down to up, from the middle of what hears it", label: "touched up" },
  // What the scene itself gives, of the beat it keeps (src/scene/beat.ts).
  onBeat: { shape: "moment", meaning: "each beat of the scene", label: "every beat", beat: { every: 1 } },
  onBar: { shape: "moment", meaning: "the first beat of each bar", label: "every bar", beat: { every: "bar" } },
  beatSet: { shape: "moment", meaning: "four even taps have set the beat", label: "beat set", beat: { tells: "set" } },
  ...PLAYED_BAR,
  // What two fingers on one thing give; let go, a pinch and a twist slide back as a drag does.
  ...TWO_FINGERS,
  pinch: { ...TWO_FINGERS.pinch!, shaping: SLIDES },
  twist: { ...TWO_FINGERS.twist!, shaping: SLIDES },
  // A finger still going as it lifts.
  flick: { shape: "moment", meaning: "a finger that lifts as it goes, as strong as it is fast", label: "flick", byHand: true, flies: { across: "flickAcross", up: "flickUp" } },
  flickAcross: { shape: "direction", meaning: "which way a flick goes, left to right, as far as it is fast", label: "flick across" },
  flickUp: { shape: "direction", meaning: "which way a flick goes, down to up, as far as it is fast", label: "flick up" },
  doubleTap: { shape: "moment", meaning: "a second tap where the first was, soon after", label: "double tap", byHand: true },
};

/** Inputs every scene was given once, and none is now (step 491): for a component kept from then that hears one (reads.ts). */
export const FORMER_INPUTS: Readonly<Record<string, Word>> = {
  inTime: { shape: "moment", meaning: "a tap, as strong as it is on the beat", label: "tap in time", beat: { tells: "on", of: "hit" } },
  offBeat: { shape: "direction", meaning: "how far the last tap was from the beat: -1 early, 1 late", label: "early or late", beat: { tells: "off", of: "hit" } },
};

/** The inputs the app reads: the running scene's, set once it is made. */
let defined: InputDefinitions = DEFAULT_INPUTS;

/** Read `inputs` from now on: the scene's own. */
export function useInputs(inputs: InputDefinitions): void {
  defined = inputs;
  ears = undefined;
  twos = undefined;
  harmony = null;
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
  // One of the scene's formulas, read by a link as an input is.
  const formula = found === undefined ? formulaOf(input) : undefined;
  if (formula !== undefined) return { shape: "level", label: formula, meaning: "" };
  if (found === undefined) return undefined;
  // A scene kept before build-ups were events (step 215) has its inputs without it: the default's.
  const rising = (found as Partial<Word>).rises ?? (Object.hasOwn(DEFAULT_INPUTS, input) && DEFAULT_INPUTS[input]!.rises);
  // Nor where a tap lands, before it was remembered (step 223).
  const lands = (found as Partial<Word>).lands ?? (Object.hasOwn(DEFAULT_INPUTS, input) ? DEFAULT_INPUTS[input]!.lands : undefined);
  const spot = (found as Partial<Word>).spot ?? (Object.hasOwn(DEFAULT_INPUTS, input) ? DEFAULT_INPUTS[input]!.spot : undefined);
  // Nor that a drag is followed from anywhere (step 329).
  const finger = (found as Partial<Word>).finger ?? (Object.hasOwn(DEFAULT_INPUTS, input) ? DEFAULT_INPUTS[input]!.finger : undefined);
  // Nor what a tap finds, before anything went to it.
  const finds = (found as Partial<Word>).finds ?? (Object.hasOwn(DEFAULT_INPUTS, input) ? DEFAULT_INPUTS[input]!.finds : undefined);
  return { ...found, label: found.label ?? input, meaning: found.meaning ?? "", ...(rising ? { rises: true } : {}), ...(lands === undefined ? {} : { lands }), ...(spot === undefined ? {} : { spot }), ...(finger === undefined ? {} : { finger }), ...(finds === undefined ? {} : { finds }) };
}

/** The event that gives `input` in a sound, or undefined where none does: a level drawn over all of it. */
export function eventOf(input: string): EventForm | undefined {
  const word = wordOf(input);
  if (word?.shape === "moment") return { kind: "discrete", attributes: ["strength"] };
  if (word?.shape === "span") return { kind: "continuous", attributes: [word.path === undefined ? "strength" : "path"] };
  return word?.shape === "level" && word.rises ? { kind: "continuous", attributes: ["rise"] } : undefined;
}
/** Whether `input`'s event has `attribute`. */
export const has = (input: string, attribute: Attribute): boolean => eventOf(input)?.attributes.includes(attribute) ?? false;
export const rises = (input: string): boolean => has(input, "rise");
export const moves = (input: string): boolean => has(input, "path");
/** Every input `word`'s event gives: itself, and for one that moves, where it is and how fast, or which way it goes. */
export function givenBy(word: string): string[] {
  const { path, flies } = wordOf(word) ?? {};
  return [word, ...(path === undefined ? [] : [path.across, path.up, path.speed]), ...(flies === undefined ? [] : [flies.across, flies.up])];
}
/** Whether `input` only says where another's event lands, or where its finger is, or which way it goes: it is remembered (`tap across`), gone to (follows finger) or gone by (flies off), not linked as it is. */
export const isLanding = (input: string): boolean => inputNames().some((name) => {
  const { lands, finger, finds, flies } = wordOf(name)!;
  return [...Object.values(lands ?? {}), ...Object.values(flies ?? {}), ...Object.values(finger ?? {}), ...Object.values(finds ?? {})].includes(input);
});
/** Whether the scene itself gives `input`, of its beat or of the bar played on it: nothing else plays it. */
/** Whether an input is the scene's own count of its beat, or its tempo: it plays nothing, and is no choice of anyone's. */
export const isCount = (input: string): boolean => input === BEATS || input === TEMPO;
export const isOfBeat = (input: string): boolean => wordOf(input)?.beat !== undefined || wordOf(input)?.bar !== undefined;
/** The inputs a sound may be given on their own: all but those another's event gives, and the scene's own. */
export function soundWords(shape?: Shape): string[] {
  const given = new Set(inputNames().flatMap((name) => givenBy(name).slice(1)));
  return inputNames(shape).filter((name) => !given.has(name) && !isLanding(name) && !isOfBeat(name) && wordOf(name)?.ear === undefined && wordOf(name)?.two === undefined && wordOf(name)?.byHand !== true);
}
/** `word`'s colour and glyph where sounds are edited: its shape's, but a drag's its own, so it is not taken for a hold. */
export const wordColour = (word: string): string => SHAPE_COLOURS[moves(word) ? "direction" : wordOf(word)?.shape ?? "level"];
export const wordGlyph = (word: string): string => (moves(word) ? "⤳" : SHAPE_GLYPHS[wordOf(word)?.shape ?? "level"]);

/** The range a shape's values keep to. */
export const rangeOf = rangeOfShape;

/** The inputs sounds are marked with: the scene's first moment and first span. */
export function markWords(): { moment: string; span: string; lands?: { across: string; up: string } } {
  const moment = inputNames("moment")[0] ?? "";
  const lands = wordOf(moment)?.lands;
  return { moment, span: inputNames("span")[0] ?? "", ...(lands === undefined ? {} : { lands }) };
}
