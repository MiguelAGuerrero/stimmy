// The synthesizer: a sound made rather than imported (docs/synth-plan.md).
// A sound is a recipe of plain numbers, after ZzFX: a starting note and one to
// three layers sounded together by every note. A layer is a whole voice: a
// wave (or noise), a filter (low-, high- or band-pass) whose cutoff can sweep,
// a pitch that slides (over its own time, evenly or with a snap) and wobbles,
// a gain envelope, and drive after it (saturation), with an offset from the
// note and unison (detuned copies of itself, spread across left and right).
// Layers are how one sound holds parts of different lengths and
// colours: a kick's short click over its long body, a snare's tone under its
// noise, a sub under a stack of saws (the stacked layers of Omnisphere, and of
// a drum synth's tone and noise parts). A shot is the sound played once; a
// phrase is the sound played by notes (web/sources/phrase.ts). Either is
// baked offline into a clip and kept with the imported sounds, its recipe
// beside it.
//
// A note is played with a strength, 0 to 1: the same strength its mark gives
// the scene, so how loud a note sounds and how hard the visuals feel it are
// one value (the owner's parity of sound and picture).
//
// The recipe, its knobs, the envelope's shape and the dice are pure. `voice`
// and `bake` need Web Audio, live or offline.

export type Wave = "sine" | "triangle" | "square" | "sawtooth" | "noise";
export const WAVES: readonly Wave[] = ["sine", "triangle", "square", "sawtooth", "noise"];
/** The filter's kind: low-pass keeps what is under the cutoff (darker as it falls), high-pass what is over it (thinner as it rises), band-pass a band about it. */
export type FilterType = "lowpass" | "highpass" | "bandpass";
export const FILTERS: readonly FilterType[] = ["lowpass", "highpass", "bandpass"];

/** One layer of a sound: a whole voice, pitched from the sound's note. */
export interface Layer {
  readonly wave: Wave;
  /** Semitones from the sound's note: −12 an octave down, 7 a fifth up. Noise has none. */
  readonly offset: number;
  /** A fine tuning from there, in cents. */
  readonly fine: number;
  /** Copies of the layer sounded at once, spread in pitch: 1 is the layer alone (unison). */
  readonly voices: number;
  /** How far apart the copies are, lowest to highest, in cents. */
  readonly spread: number;
  /** How far the copies are spread across left and right, 0 (all in the middle) to 1 (the outer two hard left and right). */
  readonly width: number;
  /** How far the pitch slides, in semitones; for noise, the filter slides. */
  readonly slide: number;
  /** Seconds the slide takes: short under a long decay is an 808's drop. Kept before step 134, it was the attack and decay. */
  readonly slideTime: number;
  /** The slide's curve, 0 to 1: 0 even (a glide), towards 1 most of the way at once, then easing in (a kick's thump). */
  readonly snap: number;
  /** A wobble of the pitch, ± semitones; 0, none. */
  readonly wobble: number;
  /** The wobble's speed, in hertz. */
  readonly rate: number;
  /** The filter's kind. */
  readonly filter: FilterType;
  /** The filter's cutoff, in hertz: for a low-pass, how bright. */
  readonly bright: number;
  /** The filter's resonance (Q): a ring at the cutoff. */
  readonly edge: number;
  /** Where the cutoff starts, in octaves from `bright`, settling to it over the sweep time: above, a pluck's bright start; below, a pad opening. 0, none. A harder note sweeps further. */
  readonly sweep: number;
  /** Seconds (about) the sweep takes to settle. */
  readonly sweepTime: number;
  /** Saturation, 0 to 1, after the envelope: the loud start rounds off and grows overtones, the quiet tail is left nearly clean. 0, none. */
  readonly drive: number;
  /** Seconds to full loudness. */
  readonly attack: number;
  /** Seconds (about) from full loudness down to the sustain. */
  readonly decay: number;
  /** The share of full loudness held while the note is on. */
  readonly sustain: number;
  /** Seconds a shot is held after its attack and decay. A phrase's notes hold for their length instead. */
  readonly hold: number;
  /** Seconds to silence once let go. */
  readonly release: number;
  /** Full loudness, 0 to 1: the layer's share of the mix. */
  readonly level: number;
}

/** A sound: where its pitch starts and its layers, at least one and at most MAX_LAYERS. */
export interface Recipe {
  /** Where the pitch starts, as a MIDI note (69 is A4). A phrase's notes set their own. */
  readonly note: number;
  readonly layers: readonly Layer[];
  /** The effects on the whole sound, after its layers are mixed. */
  readonly fx: Effects;
}

/** The effects on a whole sound. Each one's mix at 0 leaves the sound as it was. */
export interface Effects {
  /** How loud the echoes are, 0 to 1; 0, no delay. */
  readonly delayMix: number;
  /** Which of DELAY_BEATS the echoes are apart: beats of the project's tempo. */
  readonly delayTime: number;
  /** How much of each echo comes back as the next, 0 to 0.9. */
  readonly delayFeedback: number;
  /** How loud the room is, 0 to 1; 0, no reverb. */
  readonly reverbMix: number;
  /** Seconds the room rings until it falls to a thousandth (−60 dB): its size. */
  readonly reverbSize: number;
  /** How much of the swaying copies is heard, 0 to 1; 0, no chorus. */
  readonly chorusMix: number;
  /** How far the copies sway, 0 to 1: a shimmer to a seasick wobble. */
  readonly chorusDepth: number;
}

/** The delay's times, in beats: 1/16, 1/8, a dotted 1/8, 1/4, a dotted 1/4, 1/2. */
export const DELAY_BEATS = [0.25, 0.5, 0.75, 1, 1.5, 2] as const;
const DELAY_NAMES = ["1/16", "1/8", "1/8 ·", "1/4", "1/4 ·", "1/2"];

/** No effects. */
export const DRY: Effects = { delayMix: 0, delayTime: 2, delayFeedback: 0.35, reverbMix: 0, reverbSize: 1.5, chorusMix: 0, chorusDepth: 0.5 };

export const MAX_LAYERS = 3;
/** The most copies a layer's unison sounds. */
export const MAX_VOICES = 7;

export type LayerKnob = Exclude<keyof Layer, "wave" | "filter">;
/** Every knob: the sound's note, and each layer's. */
export type FxKnob = keyof Effects;
export type Knob = LayerKnob | FxKnob | "note";

/** Each knob: its label, range, whether it moves on a log scale, its step and how it reads. */
export interface KnobDefinition {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly log?: boolean;
  /** Whole numbers only (semitones, notes). */
  readonly whole?: boolean;
  readonly show: (value: number) => string;
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/** A MIDI note's name: 60 is C4. */
export const noteName = (midi: number) => NAMES[((midi % 12) + 12) % 12]! + (Math.floor(midi / 12) - 1);
/** A key's name, 0 to 11 from C. */
export const keyName = (key: number) => NAMES[((key % 12) + 12) % 12]!;
/** A MIDI note's frequency, in hertz. */
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const seconds = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const percent = (v: number) => `${Math.round(v * 100)}%`;

export const KNOBS: Readonly<Record<Knob, KnobDefinition>> = {
  bright: { label: "Bright", min: 150, max: 12000, log: true, show: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} k` : `${Math.round(v)}`) },
  edge: { label: "Edge", min: 0.5, max: 15, show: (v) => v.toFixed(1) },
  sweep: { label: "Sweep", min: -4, max: 4, show: (v) => (Math.abs(v) < 0.05 ? "off" : `${v > 0 ? "+" : ""}${v.toFixed(1)} oct`) },
  sweepTime: { label: "Settle", min: 0.005, max: 2, log: true, show: seconds },
  drive: { label: "Drive", min: 0, max: 1, show: (v) => (v < 0.005 ? "off" : percent(v)) },
  note: { label: "Start", min: 33, max: 100, whole: true, show: (v) => noteName(Math.round(v)) },
  offset: { label: "Offset", min: -36, max: 36, whole: true, show: (v) => (Math.round(v) === 0 ? "0" : `${v > 0 ? "+" : ""}${Math.round(v)} st`) },
  fine: { label: "Fine", min: -50, max: 50, show: (v) => (Math.round(v) === 0 ? "0" : `${v > 0 ? "+" : ""}${Math.round(v)} ¢`) },
  voices: { label: "Voices", min: 1, max: MAX_VOICES, whole: true, show: (v) => (Math.round(v) === 1 ? "one" : `${Math.round(v)}`) },
  spread: { label: "Spread", min: 0, max: 100, show: (v) => `${Math.round(v)} ¢` },
  width: { label: "Width", min: 0, max: 1, show: (v) => (v < 0.005 ? "centre" : percent(v)) },
  slide: { label: "Slide", min: -36, max: 36, whole: true, show: (v) => `${v > 0 ? "+" : ""}${Math.round(v)} st` },
  slideTime: { label: "Time", min: 0.005, max: 3, log: true, show: seconds },
  snap: { label: "Snap", min: 0, max: 1, show: (v) => (v < 0.005 ? "even" : percent(v)) },
  wobble: { label: "Wobble", min: 0, max: 1, show: (v) => (v > 0 ? `±${v.toFixed(2)}` : "off") },
  rate: { label: "Speed", min: 1, max: 24, log: true, show: (v) => `${v.toFixed(1)} Hz` },
  attack: { label: "Attack", min: 0.002, max: 1, log: true, show: seconds },
  decay: { label: "Decay", min: 0.005, max: 2, log: true, show: seconds },
  sustain: { label: "Sustain", min: 0, max: 1, show: percent },
  hold: { label: "Hold", min: 0, max: 1.5, show: seconds },
  release: { label: "Release", min: 0.01, max: 2, log: true, show: seconds },
  level: { label: "Level", min: 0, max: 1, show: percent },
  delayMix: { label: "Mix", min: 0, max: 1, show: (v) => (v < 0.005 ? "off" : percent(v)) },
  delayTime: { label: "Time", min: 0, max: DELAY_BEATS.length - 1, whole: true, show: (v) => DELAY_NAMES[Math.round(v)] ?? "" },
  delayFeedback: { label: "Repeats", min: 0, max: 0.9, show: percent },
  reverbMix: { label: "Mix", min: 0, max: 1, show: (v) => (v < 0.005 ? "off" : percent(v)) },
  reverbSize: { label: "Size", min: 0.3, max: 6, log: true, show: seconds },
  chorusMix: { label: "Mix", min: 0, max: 1, show: (v) => (v < 0.005 ? "off" : percent(v)) },
  chorusDepth: { label: "Depth", min: 0, max: 1, show: percent },
};

/** The effects' knobs, in their groups, as the editor shows them. */
export const FX_GROUPS = {
  chorus: ["chorusMix", "chorusDepth"],
  delay: ["delayMix", "delayTime", "delayFeedback"],
  reverb: ["reverbMix", "reverbSize"],
} as const satisfies Record<string, readonly FxKnob[]>;
export const FX_KNOBS: readonly FxKnob[] = Object.values(FX_GROUPS).flat();

/** Each layer's knobs in their groups, as the editor shows them. Hold is a shot's only. The sound's note stands above the layers. */
export const GROUPS = {
  tone: ["bright", "edge", "sweep", "sweepTime", "drive"],
  pitch: ["offset", "fine", "slide", "slideTime", "snap", "wobble", "rate"],
  unison: ["voices", "spread", "width"],
  shape: ["attack", "decay", "sustain", "hold", "release", "level"],
} as const satisfies Record<string, readonly LayerKnob[]>;

/** A layer's knobs. */
export const LAYER_KNOBS = Object.keys(KNOBS).filter((knob) => knob !== "note" && !(FX_KNOBS as readonly string[]).includes(knob)) as LayerKnob[];

/** Where `value` sits on a knob's travel, 0 to 1. */
export function knobPosition(knob: Knob, value: number): number {
  const { min, max, log } = KNOBS[knob];
  const x = log ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min);
  return Math.min(1, Math.max(0, x));
}

/** The value at `position` (0 to 1) of a knob's travel. */
export function knobValue(knob: Knob, position: number): number {
  const { min, max, log, whole } = KNOBS[knob];
  const x = Math.min(1, Math.max(0, position));
  const v = log ? min * (max / min) ** x : min + x * (max - min);
  return whole ? Math.round(v) : v;
}

/** A plain layer: a sine at the note, short, alone. */
export const LAYER: Layer = { wave: "sine", offset: 0, fine: 0, voices: 1, spread: 20, width: 0, slide: 0, slideTime: 0.005 + 0.2 /* its attack and decay */, snap: 0, wobble: 0, rate: 6, filter: "lowpass", bright: 8000, edge: 1, sweep: 0, sweepTime: 0.2, drive: 0, attack: 0.005, decay: 0.2, sustain: 0, hold: 0, release: 0.1, level: 0.6 };
const BASE = LAYER;
/** The slide's time as it was before it had its own: the attack and decay. */
export const envelopeSlideTime = (l: Partial<Layer>) => Math.max(l.attack ?? BASE.attack, 0.002) + Math.max(l.decay ?? BASE.decay, 0.005);
/** A layer over the plain layer, its slide over its attack and decay unless it says otherwise. */
const layerOf = (layer: Partial<Layer>): Layer => ({ ...BASE, slideTime: envelopeSlideTime(layer), ...layer });
/** A sound of one layer: `note` and the layer's knobs over the plain layer's. */
const one = (note: number, layer: Partial<Layer>, fx: Partial<Effects> = {}): Recipe => ({ note, layers: [layerOf(layer)], fx: { ...DRY, ...fx } });
/** A sound of several layers, each over the plain layer. */
const stack = (note: number, ...layers: Partial<Layer>[]): Recipe => ({ note, layers: layers.map(layerOf), fx: DRY });
/** A sound with effects. */
const withFx = (r: Recipe, fx: Partial<Effects>): Recipe => ({ ...r, fx: { ...r.fx, ...fx } });

/**
 * The voices to start from, by family: short and soft feel-good sounds (one
 * layer each, the first set), drums from layers of different lengths, and
 * synths from layers and unison.
 */
export const PRESET_FAMILIES = {
  Soft: {
    Blip: one(81, { wave: "square", slide: 12, attack: 0.003, decay: 0.07, release: 0.04, bright: 5000, level: 0.35 }),
    Chime: one(88, { decay: 1.1, release: 0.4, wobble: 0.12, rate: 5 }),
    Pop: one(62, { slide: -24, attack: 0.002, decay: 0.06, release: 0.03, level: 0.8 }),
    Bubble: one(70, { slide: 19, wobble: 0.6, rate: 18, decay: 0.14, release: 0.05 }),
    Whoosh: one(69, { wave: "noise", bright: 600, slide: 30, edge: 4, attack: 0.25, decay: 0.35, release: 0.3, level: 0.7 }),
    Laser: one(91, { wave: "sawtooth", slide: -36, attack: 0.002, decay: 0.25, release: 0.05, bright: 6000, level: 0.35 }),
    Pluck: one(69, { wave: "triangle", decay: 0.35, release: 0.15, bright: 3000, level: 0.7 }),
    Pad: one(57, { wave: "sawtooth", attack: 0.25, decay: 0.5, sustain: 0.6, hold: 0.4, release: 0.7, bright: 1400, wobble: 0.08, rate: 4, level: 0.3 }),
    Bass: one(45, { wave: "square", decay: 0.25, sustain: 0.4, hold: 0.1, release: 0.1, bright: 800, edge: 4, level: 0.4 }),
  },
  Drums: {
    // A body that drops two octaves, most of the way at once, under a click of noise.
    Kick: stack(40, { offset: 24, slide: -24, slideTime: 0.12, snap: 0.7, drive: 0.25, attack: 0.002, decay: 0.3, release: 0.05, level: 0.9 }, { wave: "noise", filter: "highpass", bright: 2500, attack: 0.002, decay: 0.012, release: 0.01, level: 0.5 }),
    // A long sine that drops an octave onto its note in a twentieth of a second, a click that falls faster, and a filtered square for the harmonics small speakers can play.
    "808": stack(36, { offset: 12, slide: -12, slideTime: 0.05, snap: 0.6, drive: 0.5, attack: 0.002, decay: 1.4, release: 0.2, level: 0.9 }, { wave: "triangle", offset: 19, slide: -19, slideTime: 0.03, snap: 1, attack: 0.002, decay: 0.03, release: 0.01, level: 0.45 }, { wave: "square", attack: 0.002, decay: 0.7, release: 0.15, bright: 350, level: 0.2 }),
    // A tone that dies before its noise, the noise's lows cut so the two do not blur.
    Snare: withFx(stack(50, { wave: "triangle", slide: -5, slideTime: 0.05, snap: 0.5, attack: 0.002, decay: 0.09, release: 0.03, level: 0.6 }, { wave: "noise", filter: "highpass", bright: 1500, attack: 0.002, decay: 0.2, release: 0.05, level: 0.55 }), { reverbMix: 0.15, reverbSize: 0.9 }),
    // A band of noise about 1.2 kHz, with a short high snap on top.
    Clap: withFx(stack(60, { wave: "noise", filter: "bandpass", bright: 1200, edge: 2, attack: 0.003, decay: 0.16, release: 0.06, level: 1 }, { wave: "noise", filter: "highpass", bright: 3000, attack: 0.002, decay: 0.025, release: 0.01, level: 0.5 }), { reverbMix: 0.25, reverbSize: 0.8 }),
    // Only the top of the noise, over two squares far apart: a metal tick.
    Hat: stack(60, { wave: "noise", filter: "highpass", bright: 7000, edge: 0.7, attack: 0.002, decay: 0.035, release: 0.02, level: 0.7 }, { wave: "square", offset: 36, attack: 0.002, decay: 0.03, release: 0.02, level: 0.2 }, { wave: "square", offset: 30, fine: 37, attack: 0.002, decay: 0.03, release: 0.02, level: 0.16 }),
  },
  Synths: {
    // Seven saws spread wide, five an octave up, and a square an octave down.
    Supersaw: withFx(stack(64, { wave: "sawtooth", voices: 7, spread: 40, width: 0.8, bright: 4000, edge: 1.5, attack: 0.01, decay: 0.4, sustain: 0.7, hold: 0.5, release: 0.3, level: 0.35 }, { wave: "sawtooth", offset: 12, voices: 5, spread: 30, width: 0.6, bright: 4000, attack: 0.01, decay: 0.4, sustain: 0.7, hold: 0.5, release: 0.3, level: 0.18 }, { wave: "square", offset: -12, bright: 1200, attack: 0.01, decay: 0.4, sustain: 0.7, hold: 0.5, release: 0.3, level: 0.2 }), { reverbMix: 0.25, reverbSize: 2 }),
    // Slow saws spread and wobbling, opening from dark, a triangle an octave up coming in later, a sine an octave down.
    "Wide pad": withFx(stack(57, { wave: "sawtooth", voices: 5, spread: 25, width: 0.9, bright: 1600, sweep: -2, sweepTime: 1.5, wobble: 0.05, rate: 4, attack: 0.6, decay: 0.8, sustain: 0.7, hold: 0.8, release: 1.2, level: 0.25 }, { wave: "triangle", offset: 12, voices: 3, spread: 15, width: 0.7, attack: 0.9, decay: 0.8, sustain: 0.7, hold: 0.8, release: 1.2, level: 0.2 }, { offset: -12, attack: 0.6, decay: 0.8, sustain: 0.8, hold: 0.8, release: 1.2, level: 0.2 }), { reverbMix: 0.4, reverbSize: 3.5, chorusMix: 0.5, chorusDepth: 0.5 }),
    // A build-up: spread saws climbing two octaves and a half, opening, with noise rising through them, cut off at the top.
    Riser: withFx(stack(43, { wave: "sawtooth", voices: 5, spread: 30, width: 0.7, slide: 30, slideTime: 2.6, bright: 5000, sweep: -4, sweepTime: 1.6, attack: 1, decay: 0.05, sustain: 1, hold: 1.5, release: 0.06, level: 0.4 }, { wave: "noise", filter: "bandpass", bright: 500, edge: 1.5, slide: 36, slideTime: 2.6, attack: 1, decay: 0.05, sustain: 1, hold: 1.5, release: 0.06, level: 0.45 }), { reverbMix: 0.15, reverbSize: 1.2 }),
    // The same come down, and gone dark.
    Fall: withFx(stack(79, { wave: "sawtooth", voices: 5, spread: 30, width: 0.7, slide: -36, slideTime: 2, bright: 700, sweep: 3, sweepTime: 1.2, attack: 0.01, decay: 0.6, sustain: 0.7, hold: 1.2, release: 0.5, level: 0.4 }, { offset: -12, slide: -36, slideTime: 2, attack: 0.05, decay: 0.6, sustain: 0.8, hold: 1.2, release: 0.5, level: 0.4 }), { reverbMix: 0.25, reverbSize: 2 }),
    // A sine underneath a dark pair of saws.
    Sub: stack(36, { attack: 0.004, decay: 0.2, sustain: 0.8, hold: 0.3, release: 0.12, level: 0.7 }, { wave: "sawtooth", voices: 2, spread: 10, bright: 600, edge: 2, drive: 0.3, attack: 0.004, decay: 0.2, sustain: 0.6, hold: 0.3, release: 0.12, level: 0.25 }),
    // A resonant saw whose filter snaps open on every note and falls back: the squelch of an acid line.
    Acid: one(45, { wave: "sawtooth", bright: 300, edge: 9, sweep: 4, sweepTime: 0.25, drive: 0.35, attack: 0.003, decay: 0.3, sustain: 0.5, hold: 0.15, release: 0.08, level: 0.45 }, { delayMix: 0.2, delayTime: 2, delayFeedback: 0.3 }),
    // Spread saws, and an octave up, bright at the start and closing fast: a chord stab, a pluck lead.
    Stab: withFx(stack(60, { wave: "sawtooth", voices: 5, spread: 25, width: 0.6, bright: 900, edge: 2, sweep: 3, sweepTime: 0.18, attack: 0.003, decay: 0.25, sustain: 0.2, hold: 0.05, release: 0.15, level: 0.6 }, { wave: "sawtooth", offset: 12, voices: 3, spread: 20, bright: 900, edge: 2, sweep: 3, sweepTime: 0.18, attack: 0.003, decay: 0.25, sustain: 0.2, hold: 0.05, release: 0.15, level: 0.3 }), { delayMix: 0.3, delayTime: 2, delayFeedback: 0.4, reverbMix: 0.15, reverbSize: 1.5 }),
    // A soft triangle with a sine an octave up, swaying in a chorus, in a room: electric keys, a dreamy chord.
    Keys: withFx(stack(57, { wave: "triangle", bright: 3000, attack: 0.004, decay: 0.8, sustain: 0.3, hold: 0.3, release: 0.6, level: 0.55 }, { offset: 12, attack: 0.004, decay: 0.4, release: 0.4, level: 0.25 }), { chorusMix: 0.6, chorusDepth: 0.6, reverbMix: 0.3, reverbSize: 2.5 }),
    // Three saws beating against each other through a resonant filter, a sine an octave down.
    Reese: stack(38, { wave: "sawtooth", voices: 3, spread: 30, bright: 900, edge: 3, drive: 0.4, attack: 0.01, decay: 0.3, sustain: 0.9, hold: 0.5, release: 0.2, level: 0.35 }, { offset: -12, attack: 0.01, decay: 0.3, sustain: 0.9, hold: 0.5, release: 0.2, level: 0.4 }),
  },
} as const satisfies Record<string, Record<string, Recipe>>;

/** Every preset by name. */
export const PRESETS: Readonly<Record<string, Recipe>> = Object.assign({}, ...Object.values(PRESET_FAMILIES));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const clampKnob = (knob: Knob, v: unknown, fallback: number) => {
  const { min, max, whole } = KNOBS[knob];
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, whole ? Math.round(v) : v)) : fallback;
};

/** A layer made safe: every knob within its range, a known wave. */
export function clampLayer(layer: Partial<Layer>): Layer {
  const out: Record<string, unknown> = { wave: WAVES.includes(layer.wave as Wave) ? layer.wave : BASE.wave, filter: FILTERS.includes(layer.filter as FilterType) ? layer.filter : BASE.filter };
  // A layer kept before the slide had its own time slid over its attack and decay.
  for (const knob of LAYER_KNOBS) out[knob] = clampKnob(knob, layer[knob], knob === "slideTime" ? envelopeSlideTime(layer) : BASE[knob]);
  return out as unknown as Layer;
}

/**
 * The recipe, made safe: every knob within its range, a known wave, one to
 * MAX_LAYERS layers. For recipes read back from storage, including those kept
 * before layers (step 130), which were one layer's knobs and a note: they come
 * back as that one layer, and sound as they did.
 */
export function clampRecipe(recipe: unknown): Recipe {
  const r = isRecord(recipe) ? recipe : {};
  const layers = Array.isArray(r.layers) ? r.layers.filter(isRecord).slice(0, MAX_LAYERS) : [r];
  const fx = isRecord(r.fx) ? r.fx : {};
  return {
    note: clampKnob("note", r.note, 69),
    layers: (layers.length > 0 ? layers : [{}]).map((layer) => clampLayer(layer as Partial<Layer>)),
    // A sound kept before effects had none.
    fx: Object.fromEntries(FX_KNOBS.map((knob) => [knob, clampKnob(knob, fx[knob], DRY[knob])])) as unknown as Effects,
  };
}

/** Seconds from a note's start to its release, for a shot of one layer: attack, decay and hold. */
export const layerHold = (l: Layer) => Math.max(l.attack, 0.002) + Math.max(l.decay, 0.005) + l.hold;
/** Seconds a layer sounds after it is let go. */
export const layerRelease = (l: Layer) => Math.max(l.release, 0.01);
/** Seconds from a shot's start to the last of its layers being let go. */
export const shotHold = (r: Recipe) => Math.max(...r.layers.map(layerHold));
/** A shot's whole length, in seconds: until the last of its layers has faded. */
export const shotLength = (r: Recipe) => Math.max(...r.layers.map((l) => layerHold(l) + layerRelease(l)));
/** The longest release of a sound's layers: a phrase's tail. */
export const longestRelease = (r: Recipe) => Math.max(...r.layers.map(layerRelease));

/**
 * The envelope's loudness `t` seconds into a note let go at `hold` seconds,
 * as a share of full loudness: a straight rise over the attack, a fall towards
 * the sustain (a third of the decay is its time constant), and a straight fall
 * to silence over the release. `voice` schedules exactly this.
 */
export function envelopeAt(l: Layer, t: number, hold: number): number {
  const a = Math.max(l.attack, 0.002), d = Math.max(l.decay, 0.005), rel = layerRelease(l);
  const on = (x: number) => (x <= a ? x / a : l.sustain + (1 - l.sustain) * Math.exp(-(x - a) / (d / 3)));
  const held = Math.max(hold, 0.01);
  if (t <= 0) return 0;
  if (t <= held) return on(t);
  return Math.max(0, on(held) * (1 - (t - held) / rel));
}

/** How much brighter a strong note is than a soft one: a strength of 1 keeps the cutoff, 0 lowers it by this many octaves. */
export const SOFT_OCTAVES = 1.5;

/** A small nudge to the note and every layer's knobs but the level, `amount` of its travel either way: a near neighbour. `random` gives 0 to 1. */
export function mutate(r: Recipe, random: () => number, amount = 0.07): Recipe {
  const nudge = (knob: Knob, v: number) => knobValue(knob, knobPosition(knob, v) + (random() * 2 - 1) * amount);
  return {
    fx: r.fx,
    note: nudge("note", r.note),
    layers: r.layers.map((layer) => {
      const out: Record<string, unknown> = { ...layer };
      for (const knob of LAYER_KNOBS) if (knob !== "level") out[knob] = nudge(knob, layer[knob]);
      return out as unknown as Layer;
    }),
  };
}

/** A new sound at random, kept within what sounds pleasant: mostly short, mostly not too bright, mostly one layer. `random` gives 0 to 1. */
export function dice(random: () => number): Recipe {
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const chance = (p: number) => random() < p;
  const pick = <T>(items: readonly T[]) => items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;
  const waves: Wave[] = ["sine", "sine", "triangle", "square", "sawtooth", "noise"];
  const layer = (first: boolean): Layer => {
    const wave = pick(waves);
    const thick = wave !== "noise" && chance(0.25);
    return {
      wave,
      // A layer after the first sits at a consonant distance: an octave, a fifth, or two octaves.
      offset: first ? 0 : pick([-12, -12, 12, 7, 19, 24]),
      fine: 0,
      voices: thick ? Math.round(between(2, 5)) : 1,
      spread: thick ? between(10, 40) : 20,
      width: thick && chance(0.6) ? between(0.3, 0.9) : 0,
      slide: chance(0.6) ? Math.round(between(-30, 30)) : 0,
      slideTime: knobValue("slideTime", between(0.2, 0.75)),
      snap: chance(0.4) ? between(0.3, 1) : 0,
      wobble: chance(0.3) ? between(0.05, 0.8) : 0,
      rate: between(3, 20),
      // Mostly low-pass, as the first voices were; now and then thin or narrow.
      filter: chance(0.8) ? "lowpass" : chance(0.6) ? "highpass" : "bandpass",
      bright: knobValue("bright", between(0.4, 1)),
      edge: between(0.5, 6),
      sweep: chance(0.35) ? between(-2, 4) : 0,
      sweepTime: knobValue("sweepTime", between(0.3, 0.8)),
      drive: chance(0.25) ? between(0.1, 0.6) : 0,
      attack: knobValue("attack", between(0, 0.5)),
      decay: knobValue("decay", between(0.3, 0.85)),
      sustain: chance(0.3) ? between(0.2, 0.7) : 0,
      hold: chance(0.3) ? between(0, 0.4) : 0,
      release: knobValue("release", between(0.1, 0.6)),
      level: first ? 0.5 : 0.3,
    };
  };
  const count = chance(0.6) ? 1 : chance(0.75) ? 2 : 3;
  return { note: Math.round(between(48, 96)), layers: Array.from({ length: count }, (_, i) => layer(i === 0)), fx: DRY };
}

// ---- Sounding -------------------------------------------------------------

/**
 * One note to sound: when (seconds), its pitch (hertz), seconds until it is
 * let go, and its strength (0 to 1). Without a hold it is a shot: each layer
 * is let go after its own attack, decay and hold, so a short layer stays short.
 */
export interface Voicing {
  readonly at: number;
  readonly frequency: number;
  readonly hold?: number;
  readonly strength: number;
}

/** The detune of each of a layer's unison copies, in cents: `voices` evenly across `spread`, centred; one copy, none. */
export function unisonCents(voices: number, spread: number): number[] {
  const n = Math.max(1, Math.round(voices));
  return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : spread * (i / (n - 1) - 0.5)));
}

/**
 * When each unison copy starts, as a share of one cycle: spread by the golden
 * ratio, so copies start out of phase (as a hardware supersaw's free-running
 * oscillators do) rather than adding up to a spike, and the same every bake.
 */
export const unisonPhase = (i: number) => (i * 0.6180339887) % 1;

/** Where each unison copy sits, −1 (left) to 1 (right): spread evenly across `width`, lowest copy left. One copy, or no width, in the middle. */
export function unisonPan(i: number, voices: number, width: number): number {
  const n = Math.max(1, Math.round(voices));
  return n === 1 ? 0 : width * ((2 * i) / (n - 1) - 1);
}

/** A copy's level on the left and right at `pan`: full on both in the middle, as a mono copy is, and fading out of the far side. */
export const panGains = (pan: number): [number, number] => [Math.min(1, 1 - pan), Math.min(1, 1 + pan)];

/** How far along a slide is, 0 to 1, at `x` of its time: even at a snap of 0, and with a snap, most of the way early then easing in. */
export function slideShape(x: number, snap: number): number {
  const t = Math.min(1, Math.max(0, x));
  const k = 8;
  return (1 - snap) * t + snap * ((1 - Math.exp(-k * t)) / (1 - Math.exp(-k)));
}

/** A snapped slide's pitch, from `base` hertz over `slide` semitones, as points for `setValueCurveAtTime`. */
export function slideCurve(base: number, slide: number, snap: number, points = 64): Float32Array {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) curve[i] = Math.min(20000, Math.max(20, base * 2 ** ((slide / 12) * slideShape(i / (points - 1), snap))));
  return curve;
}

/** How hard drive pushes the wave into the curve: at full drive, ten times. */
export const driveGain = (drive: number) => 1 + 9 * Math.min(1, Math.max(0, drive));

/**
 * Drive's curve at `x` (−1 to 1): a tanh, pushed by the drive's gain, so a
 * loud wave rounds off into overtones and a quiet one is barely touched.
 * Turned down by the square root of how much louder a quiet wave gets, so
 * the tail is fuller and the peak a little lower: denser, not much louder.
 */
export function driveAt(x: number, drive: number): number {
  const k = driveGain(drive);
  return (Math.tanh(k * x) / Math.tanh(k)) * Math.sqrt(Math.tanh(k) / k);
}

const shapers = new WeakMap<BaseAudioContext, Map<number, Float32Array<ArrayBuffer>>>();
/** A waveshaper for `drive`, its curve shared by every note at that drive. Oversampled, so the overtones it adds do not fold back as harsh ones. */
function shaperOf(ctx: BaseAudioContext, drive: number): WaveShaperNode {
  let curves = shapers.get(ctx);
  if (curves === undefined) shapers.set(ctx, (curves = new Map()));
  const key = Math.round(drive * 1000);
  let curve = curves.get(key);
  if (curve === undefined) {
    curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = driveAt((i / (curve.length - 1)) * 2 - 1, key / 1000);
    curves.set(key, curve);
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = "4x";
  return shaper;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** A second of white noise, the same every time (a fixed seed), so a bake is the same every time. */
function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx);
  if (buffer === undefined) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = seed / 1073741823.5 - 1;
    }
    noises.set(ctx, buffer);
  }
  return buffer;
}

/**
 * Sound one note of `r` into `out`, every layer, on a live or an offline
 * context, `at` seconds on the context's clock. The note's frequency is the
 * sound's note; each layer sounds at its offset from it. Returns when the last
 * layer is silent.
 */
export function voice(ctx: BaseAudioContext, out: AudioNode, r: Recipe, voicing: Voicing): number {
  return Math.max(...r.layers.map((layer, i) => voiceLayer(ctx, out, layer, voicing, i)));
}

/** Sound one layer of a note. `index` is the layer's place, so two noise layers read different noise. */
function voiceLayer(ctx: BaseAudioContext, out: AudioNode, l: Layer, { at, frequency: note, hold, strength }: Voicing, index: number): number {
  const a = Math.max(l.attack, 0.002), d = Math.max(l.decay, 0.005), rel = layerRelease(l);
  const held = Math.max(hold ?? layerHold(l), 0.01);
  const release = at + held, end = release + rel;
  const peak = l.level * Math.min(1, Math.max(0, strength));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, at);
  if (held <= a) amp.gain.linearRampToValueAtTime(peak * envelopeAt(l, held, held), release);
  else {
    amp.gain.linearRampToValueAtTime(peak, at + a);
    amp.gain.setTargetAtTime(peak * l.sustain, at + a, d / 3);
    amp.gain.setValueAtTime(peak * envelopeAt(l, held, held), release);
  }
  amp.gain.linearRampToValueAtTime(0, end);

  // A softer note is darker as well as quieter, as a softer touch is: its
  // low- or band-pass falls (not a high-pass: lowered, it would be fuller),
  // and its sweep is shorter.
  const s = Math.min(1, Math.max(0, strength));
  const bright = l.filter === "highpass" ? l.bright : Math.max(40, l.bright * 2 ** ((s - 1) * SOFT_OCTAVES));
  const filter = ctx.createBiquadFilter();
  filter.type = l.filter;
  filter.Q.value = l.edge;
  filter.frequency.setValueAtTime(bright, at);
  // The sweep moves the filter's detune, so it adds to a noise layer's slide and wobble, which move its frequency.
  if (l.sweep !== 0) {
    filter.detune.setValueAtTime(l.sweep * 1200 * (0.5 + 0.5 * s), at);
    filter.detune.setTargetAtTime(0, at, Math.max(l.sweepTime, 0.005) / 3);
  }
  if (l.drive > 0) filter.connect(amp).connect(shaperOf(ctx, l.drive)).connect(out);
  else filter.connect(amp).connect(out);

  const sources: AudioScheduledSourceNode[] = [];
  const pitches: { param: AudioParam; base: number }[] = [];
  if (l.wave === "noise") {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseOf(ctx);
    noise.loop = true;
    noise.connect(filter);
    noise.start(at, (index * 0.37) % 1);
    sources.push(noise);
    // Noise has no pitch: its slide and wobble move the filter, from the cutoff set above.
    pitches.push({ param: filter.frequency, base: bright });
  } else {
    const frequency = note * 2 ** (l.offset / 12 + l.fine / 1200);
    const cents = unisonCents(l.voices, l.spread);
    // Copies share the layer's loudness: as loud together as one alone, near enough.
    const share = ctx.createGain();
    share.gain.value = 1 / Math.sqrt(cents.length);
    share.connect(filter);
    cents.forEach((detune, i) => {
      const osc = ctx.createOscillator();
      osc.type = l.wave as OscillatorType;
      osc.detune.value = detune;
      const pan = unisonPan(i, cents.length, l.width);
      if (pan === 0) osc.connect(share);
      else {
        // Placed left or right: a gain for each side, merged into two channels.
        const merge = ctx.createChannelMerger(2);
        panGains(pan).forEach((level, side) => {
          const gain = ctx.createGain();
          gain.gain.value = level;
          osc.connect(gain).connect(merge, 0, side);
        });
        merge.connect(share);
      }
      osc.start(at + unisonPhase(i) / frequency);
      sources.push(osc);
      pitches.push({ param: osc.frequency, base: frequency });
    });
  }
  for (const { param, base } of pitches) {
    if (l.wave !== "noise") param.setValueAtTime(base, at);
    if (l.slide === 0) continue;
    const time = Math.max(l.slideTime, 0.005);
    const end = Math.min(20000, Math.max(20, base * 2 ** (l.slide / 12)));
    // Even, as it always was: an exponential ramp, a glide straight in pitch.
    if (l.snap <= 0) param.exponentialRampToValueAtTime(end, at + time);
    else {
      // With a snap, a curve of points from just after the start, the start itself already set.
      param.setValueCurveAtTime(slideCurve(base, l.slide, l.snap), at + 1 / ctx.sampleRate, time);
    }
  }
  if (l.wobble > 0) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = l.rate;
    const depth = ctx.createGain();
    depth.gain.value = pitches[0]!.base * (2 ** (l.wobble / 12) - 1);
    lfo.connect(depth);
    for (const { param } of pitches) depth.connect(param);
    lfo.start(at);
    lfo.stop(end + 0.05);
  }
  for (const source of sources) source.stop(end + 0.05);
  return end;
}

/** The rate sounds are baked at. */
export const BAKE_RATE = 44100;
/** How loud a bake is mixed: a little under full, so chords rarely reach the ceiling. */
const BAKE_GAIN = 0.8;
/** The loudest a baked sample may be. */
export const BAKE_CEILING = 0.9;

/**
 * The scale that brings the loudest sample of `channels` down to the
 * ceiling: 1 if it is already under. A whole-clip turn of the volume rather
 * than a limiter, so a drum's first milliseconds keep their punch (a
 * compressor's attack flattens a kick's click to a third of its height).
 */
export function ceilingScale(channels: Float32Array | readonly Float32Array[], ceiling = BAKE_CEILING): number {
  let peak = 0;
  for (const data of Array.isArray(channels) ? (channels as readonly Float32Array[]) : [channels as Float32Array]) {
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]!));
  }
  return peak > ceiling ? ceiling / peak : 1;
}

/** A bake's channels to keep: both if they differ, one if they are the same (a sound with no width is mono, and kept as small as it was). */
export function channelsToKeep(channels: readonly Float32Array[]): Float32Array[] {
  const [left, ...rest] = channels;
  if (left === undefined) return [];
  return rest.every((other) => other.length === left.length && other.every((v, i) => v === left[i])) ? [left] : [left, ...rest];
}

// ---- Effects ---------------------------------------------------------------

/** The longest an effect's tail may ring past the sound, in seconds. */
export const LONGEST_TAIL = 8;
/** The delay's repeats lose their highs above this, in hertz, each time round: echoes darken as they fade, as tape and analogue delays do. */
const ECHO_DARK = 4000;

/** Seconds between echoes at a beat of `period` seconds. */
export const delaySeconds = (fx: Effects, period: number) => DELAY_BEATS[Math.round(fx.delayTime)]! * period;

/** Seconds the effects ring on after the sound: the echoes until they fall below a thousandth (−60 dB), and the room after them. */
export function effectsTail(fx: Effects, period: number): number {
  let tail = 0;
  if (fx.delayMix > 0) {
    const echoes = fx.delayFeedback <= 0 ? 1 : 1 + Math.max(0, Math.log(0.001 / fx.delayMix) / Math.log(fx.delayFeedback));
    tail += Math.ceil(echoes) * delaySeconds(fx, period);
  }
  if (fx.reverbMix > 0) tail += REVERB_GAP + fx.reverbSize;
  if (fx.chorusMix > 0) tail += CHORUS_DELAY + CHORUS_SWAY;
  return tail === 0 ? 0 : Math.min(LONGEST_TAIL, tail + 0.05);
}

/** The chorus's copies lag the sound by this, in seconds, give or take the sway. */
export const CHORUS_DELAY = 0.015;
/** The furthest the copies sway either way, at full depth, in seconds. */
export const CHORUS_SWAY = 0.006;
/** How fast they sway, in hertz: slow, a breath every second or so. */
export const CHORUS_RATE = 0.8;

/** Seconds of silence before the room answers: the gap that tells the ear how far the walls are. */
export const REVERB_GAP = 0.015;

/**
 * A room's answer to a click, for a convolver: left and right, `size`
 * seconds to fall to a thousandth (−60 dB). Noise, different on each side so
 * the room is wide, from fixed seeds so a bake is the same every time; it
 * darkens as it fades (each sample leans more on the last), as air and walls
 * soak up highs first. Scaled to carry as much energy as the click, so the
 * room at full mix is about as loud as the sound.
 */
export function reverbImpulse(size: number, rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const gap = Math.round(REVERB_GAP * rate);
  const length = gap + Math.max(1, Math.round(size * rate));
  return ([7919, 104729] as const).map((start) => {
    const data = new Float32Array(length);
    let seed = start, smooth = 0, energy = 0;
    for (let i = gap; i < length; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = (i - gap) / rate;
      // From bright to dark: how much of the last sample each one keeps.
      const lean = Math.min(0.92, 0.2 + 0.7 * (t / size));
      smooth = lean * smooth + (1 - lean) * (seed / 1073741823.5 - 1);
      data[i] = smooth * Math.exp((-6.908 * t) / size);
      energy += data[i]! ** 2;
    }
    const scale = 1 / Math.sqrt(Math.max(energy, 1e-12));
    for (let i = 0; i < length; i++) data[i]! *= scale;
    return data;
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}

const rooms = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();
/** A room of `size` for `ctx`, made once and shared. */
function roomOf(ctx: BaseAudioContext, size: number): AudioBuffer {
  let made = rooms.get(ctx);
  if (made === undefined) rooms.set(ctx, (made = new Map()));
  const key = Math.round(size * 1000);
  let room = made.get(key);
  if (room === undefined) {
    const [left, right] = reverbImpulse(key / 1000, ctx.sampleRate);
    room = ctx.createBuffer(2, left.length, ctx.sampleRate);
    room.copyToChannel(left, 0);
    room.copyToChannel(right, 1);
    made.set(key, room);
  }
  return room;
}

/**
 * The effects on a whole sound, into `out`: the node to sound its notes into.
 * With every mix at 0 it is `out` itself, so a dry sound is untouched.
 *
 * The chorus comes first, mixed into the sound. The delay and the reverb
 * are sends, as on a mixing desk: the sound passes unchanged and they are
 * added. The delay is a ping-pong: the echoes
 * alternate left and right, each one the feedback's share of the last and
 * darker. The reverb is a room (`reverbImpulse`) that hears the sound and
 * its echoes.
 */
export function effects(ctx: BaseAudioContext, out: AudioNode, fx: Effects, period: number): AudioNode {
  if (fx.delayMix <= 0 && fx.reverbMix <= 0 && fx.chorusMix <= 0) return out;
  const input = ctx.createGain();
  // The chorus comes first, so the echoes and the room hear the sound it widened.
  const sound = fx.chorusMix > 0 ? chorus(ctx, input, fx) : input;
  return sendsFrom(ctx, input, sound, out, fx, period);
}

/** Oscillators an effects chain runs, by its input: stopped once it is no longer used (live, when the effects change). */
const runners = new WeakMap<AudioNode, OscillatorNode[]>();

/** Stop the oscillators of the effects whose input is `input`, at `at` on its clock: for a live chain that has been replaced, once its tail has rung out. */
export function stopEffects(input: AudioNode, at: number): void {
  for (const osc of runners.get(input) ?? []) osc.stop(at);
}

/**
 * A chorus on `input`: the sound, and two copies of it a few milliseconds
 * late, one left and one right, their lag swayed by a slow wave in opposite
 * directions, so they drift a little in pitch against the sound and each
 * other. Returns the node where sound and copies meet.
 */
function chorus(ctx: BaseAudioContext, input: AudioNode, fx: Effects): AudioNode {
  const sum = ctx.createGain();
  input.connect(sum);
  const wet = ctx.createGain();
  wet.gain.value = fx.chorusMix;
  const sides = ctx.createChannelMerger(2);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = CHORUS_RATE;
  [1, -1].forEach((direction, side) => {
    const copy = ctx.createDelay(0.1);
    copy.channelCount = 1;
    copy.channelCountMode = "explicit";
    copy.delayTime.value = CHORUS_DELAY;
    const sway = ctx.createGain();
    sway.gain.value = direction * CHORUS_SWAY * fx.chorusDepth;
    lfo.connect(sway).connect(copy.delayTime);
    input.connect(copy).connect(sides, 0, side);
  });
  sides.connect(wet).connect(sum);
  lfo.start(ctx.currentTime);
  runners.set(input, [...(runners.get(input) ?? []), lfo]);
  return sum;
}

/** The sound to `out`, and its sends: the room, and the delay into it. */
function sendsFrom(ctx: BaseAudioContext, input: AudioNode, sound: AudioNode, out: AudioNode, fx: Effects, period: number): AudioNode {
  sound.connect(out);
  // The room hears the sound and its echoes, as a reverb after a delay on a desk does.
  let room: AudioNode | undefined;
  if (fx.reverbMix > 0) {
    const send = ctx.createGain();
    send.gain.value = fx.reverbMix;
    const convolver = ctx.createConvolver();
    convolver.normalize = false;
    convolver.buffer = roomOf(ctx, fx.reverbSize);
    send.connect(convolver).connect(out);
    sound.connect(send);
    room = send;
  }
  if (fx.delayMix <= 0) return input;
  const gap = delaySeconds(fx, period);
  // The send takes both sides as one, so the first echo is the whole sound, on the left.
  const send = ctx.createGain();
  send.channelCount = 1;
  send.channelCountMode = "explicit";
  send.gain.value = fx.delayMix;
  const left = ctx.createDelay(LONGEST_TAIL);
  const right = ctx.createDelay(LONGEST_TAIL);
  left.delayTime.value = gap;
  right.delayTime.value = gap;
  const across = ctx.createGain();
  across.gain.value = fx.delayFeedback;
  const back = ctx.createGain();
  back.gain.value = fx.delayFeedback;
  const dark = ctx.createBiquadFilter();
  dark.type = "lowpass";
  dark.frequency.value = ECHO_DARK;
  const sides = ctx.createChannelMerger(2);
  sound.connect(send).connect(left);
  left.connect(sides, 0, 0);
  left.connect(across).connect(right);
  right.connect(sides, 0, 1);
  right.connect(back).connect(dark).connect(left);
  sides.connect(out);
  if (room !== undefined) sides.connect(room);
  return input;
}

/**
 * Fold whatever lies past `length` samples back onto the start, round and
 * round: a loop's tail (its echoes, its last notes' release) heard as it
 * comes round again, rather than cut at the bar.
 */
export function foldTail(channels: readonly Float32Array[], length: number): Float32Array<ArrayBuffer>[] {
  return channels.map((data) => {
    const out = new Float32Array(length);
    out.set(data.subarray(0, length));
    for (let i = length; i < data.length; i++) out[i % length]! += data[i]!;
    return out;
  });
}

/** How a bake is made beyond its notes: the project's beat (for tempo-synced effects), and whether it loops. */
export interface BakeOptions {
  /** Seconds a beat lasts. */
  readonly period?: number;
  /** If it loops, the effects' tail is folded onto its start and the clip is `length` long; otherwise the tail is added after. */
  readonly loop?: boolean;
}

/** Bake `notes` of `r` into a clip `length` seconds long, and its effects' tail, offline: in stereo, at BAKE_RATE, no louder than the ceiling. */
export async function bake(r: Recipe, notes: readonly Voicing[], length: number, { period = 0.5, loop = false }: BakeOptions = {}): Promise<AudioBuffer> {
  const tail = effectsTail(r.fx, period);
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil((length + tail) * BAKE_RATE)), BAKE_RATE);
  const mix = ctx.createGain();
  mix.gain.value = BAKE_GAIN;
  mix.connect(effects(ctx, ctx.destination, r.fx, period));
  for (const note of notes) voice(ctx, mix, r, note);
  let buffer = await ctx.startRendering();
  if (loop && tail > 0) {
    const keep = Math.max(1, Math.ceil(length * BAKE_RATE));
    const folded = foldTail(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), keep);
    buffer = new AudioBuffer({ length: keep, numberOfChannels: folded.length, sampleRate: BAKE_RATE });
    folded.forEach((data, c) => buffer.copyToChannel(data, c));
  }
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const scale = ceilingScale(channels);
  if (scale < 1) for (const data of channels) for (let i = 0; i < data.length; i++) data[i]! *= scale;
  return buffer;
}

/** A shot's one note: from the start, at the sound's own pitch, at full strength, each layer held for its own time. */
export const shotNotes = (r: Recipe): Voicing[] => [{ at: 0, frequency: hertz(r.note), strength: 1 }];
