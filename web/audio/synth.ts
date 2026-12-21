// The synthesizer: a sound made rather than imported (docs/synth-plan.md).
// A voice is a recipe of plain numbers, after ZzFX: a wave (or noise), a
// low-pass filter, a pitch that slides and wobbles, and a gain envelope. A
// shot is the voice played once; a phrase is the voice played by notes
// (web/sources/phrase.ts). Either is baked offline into a clip and kept with
// the imported sounds, its recipe beside it.
//
// A note is played with a strength, 0 to 1: the same strength its mark gives
// the scene, so how loud a note sounds and how hard the visuals feel it are
// one value (the owner's parity of sound and picture).
//
// The recipe, its knobs, the envelope's shape and the dice are pure. `voice`
// and `bake` need Web Audio, live or offline.

export type Wave = "sine" | "triangle" | "square" | "sawtooth" | "noise";
export const WAVES: readonly Wave[] = ["sine", "triangle", "square", "sawtooth", "noise"];

export interface Recipe {
  readonly wave: Wave;
  /** Where the pitch starts, as a MIDI note (69 is A4). A phrase's notes set their own. Noise has none. */
  readonly note: number;
  /** How far the pitch slides over the attack and decay, in semitones; for noise, the filter slides. */
  readonly slide: number;
  /** A wobble of the pitch, ± semitones; 0, none. */
  readonly wobble: number;
  /** The wobble's speed, in hertz. */
  readonly rate: number;
  /** The low-pass filter's cutoff, in hertz: how bright. */
  readonly bright: number;
  /** The filter's resonance (Q): a ring at the cutoff. */
  readonly edge: number;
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
  /** Full loudness, 0 to 1. */
  readonly level: number;
}

export type Knob = Exclude<keyof Recipe, "wave">;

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
  note: { label: "Start", min: 33, max: 100, whole: true, show: (v) => noteName(Math.round(v)) },
  slide: { label: "Slide", min: -36, max: 36, whole: true, show: (v) => `${v > 0 ? "+" : ""}${Math.round(v)} st` },
  wobble: { label: "Wobble", min: 0, max: 1, show: (v) => (v > 0 ? `±${v.toFixed(2)}` : "off") },
  rate: { label: "Speed", min: 1, max: 24, log: true, show: (v) => `${v.toFixed(1)} Hz` },
  attack: { label: "Attack", min: 0.002, max: 1, log: true, show: seconds },
  decay: { label: "Decay", min: 0.005, max: 2, log: true, show: seconds },
  sustain: { label: "Sustain", min: 0, max: 1, show: percent },
  hold: { label: "Hold", min: 0, max: 1.5, show: seconds },
  release: { label: "Release", min: 0.01, max: 2, log: true, show: seconds },
  level: { label: "Level", min: 0, max: 1, show: percent },
};

/** The knobs in their groups, as the editor shows them. Hold is a shot's only. */
export const GROUPS = {
  tone: ["bright", "edge"],
  pitch: ["note", "slide", "wobble", "rate"],
  shape: ["attack", "decay", "sustain", "hold", "release", "level"],
} as const satisfies Record<string, readonly Knob[]>;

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

const BASE: Recipe = { wave: "sine", note: 69, slide: 0, wobble: 0, rate: 6, bright: 8000, edge: 1, attack: 0.005, decay: 0.2, sustain: 0, hold: 0, release: 0.1, level: 0.6 };

/** The first set of voices: short and soft, for feel-good sounds. */
export const PRESETS: Readonly<Record<string, Recipe>> = {
  Blip: { ...BASE, wave: "square", note: 81, slide: 12, attack: 0.003, decay: 0.07, release: 0.04, bright: 5000, level: 0.35 },
  Chime: { ...BASE, note: 88, decay: 1.1, release: 0.4, wobble: 0.12, rate: 5 },
  Pop: { ...BASE, note: 62, slide: -24, attack: 0.002, decay: 0.06, release: 0.03, level: 0.8 },
  Bubble: { ...BASE, note: 70, slide: 19, wobble: 0.6, rate: 18, decay: 0.14, release: 0.05 },
  Whoosh: { ...BASE, wave: "noise", bright: 600, slide: 30, edge: 4, attack: 0.25, decay: 0.35, release: 0.3, level: 0.7 },
  Laser: { ...BASE, wave: "sawtooth", note: 91, slide: -36, attack: 0.002, decay: 0.25, release: 0.05, bright: 6000, level: 0.35 },
  Pluck: { ...BASE, wave: "triangle", decay: 0.35, release: 0.15, bright: 3000, level: 0.7 },
  Pad: { ...BASE, wave: "sawtooth", note: 57, attack: 0.25, decay: 0.5, sustain: 0.6, hold: 0.4, release: 0.7, bright: 1400, wobble: 0.08, rate: 4, level: 0.3 },
  Bass: { ...BASE, wave: "square", note: 45, decay: 0.25, sustain: 0.4, hold: 0.1, release: 0.1, bright: 800, edge: 4, level: 0.4 },
};

/** The recipe, made safe: every knob within its range, a known wave. For recipes read back from storage. */
export function clampRecipe(recipe: Partial<Recipe>): Recipe {
  const out: Record<string, unknown> = { wave: WAVES.includes(recipe.wave as Wave) ? recipe.wave : BASE.wave };
  for (const knob of Object.keys(KNOBS) as Knob[]) {
    const v = recipe[knob];
    const { min, max, whole } = KNOBS[knob];
    out[knob] = typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, whole ? Math.round(v) : v)) : BASE[knob];
  }
  return out as unknown as Recipe;
}

/** Seconds from a note's start to its release, for a shot: attack, decay and hold. */
export const shotHold = (r: Recipe) => Math.max(r.attack, 0.002) + Math.max(r.decay, 0.005) + r.hold;
/** A shot's whole length, in seconds: until its release has faded. */
export const shotLength = (r: Recipe) => shotHold(r) + Math.max(r.release, 0.01);

/**
 * The envelope's loudness `t` seconds into a note let go at `hold` seconds,
 * as a share of full loudness: a straight rise over the attack, a fall towards
 * the sustain (a third of the decay is its time constant), and a straight fall
 * to silence over the release. `voice` schedules exactly this.
 */
export function envelopeAt(r: Recipe, t: number, hold: number): number {
  const a = Math.max(r.attack, 0.002), d = Math.max(r.decay, 0.005), rel = Math.max(r.release, 0.01);
  const on = (x: number) => (x <= a ? x / a : r.sustain + (1 - r.sustain) * Math.exp(-(x - a) / (d / 3)));
  const held = Math.max(hold, 0.01);
  if (t <= 0) return 0;
  if (t <= held) return on(t);
  return Math.max(0, on(held) * (1 - (t - held) / rel));
}

/** How much brighter a strong note is than a soft one: a strength of 1 keeps the cutoff, 0 lowers it by this many octaves. */
export const SOFT_OCTAVES = 1.5;

/** A small nudge to every knob but the level, `amount` of its travel either way: a near neighbour. `random` gives 0 to 1. */
export function mutate(r: Recipe, random: () => number, amount = 0.07): Recipe {
  const out: Record<string, unknown> = { ...r };
  for (const knob of Object.keys(KNOBS) as Knob[]) {
    if (knob === "level") continue;
    out[knob] = knobValue(knob, knobPosition(knob, r[knob]) + (random() * 2 - 1) * amount);
  }
  return out as unknown as Recipe;
}

/** A new voice at random, kept within what sounds pleasant: mostly short, mostly not too bright. `random` gives 0 to 1. */
export function dice(random: () => number): Recipe {
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const chance = (p: number) => random() < p;
  const waves: Wave[] = ["sine", "sine", "triangle", "square", "sawtooth", "noise"];
  return {
    wave: waves[Math.min(waves.length - 1, Math.floor(random() * waves.length))]!,
    note: Math.round(between(48, 96)),
    slide: chance(0.6) ? Math.round(between(-30, 30)) : 0,
    wobble: chance(0.3) ? between(0.05, 0.8) : 0,
    rate: between(3, 20),
    bright: knobValue("bright", between(0.4, 1)),
    edge: between(0.5, 6),
    attack: knobValue("attack", between(0, 0.5)),
    decay: knobValue("decay", between(0.3, 0.85)),
    sustain: chance(0.3) ? between(0.2, 0.7) : 0,
    hold: chance(0.3) ? between(0, 0.4) : 0,
    release: knobValue("release", between(0.1, 0.6)),
    level: 0.5,
  };
}

// ---- Sounding -------------------------------------------------------------

/** One note to sound: when (seconds), its pitch (hertz), seconds until it is let go, and its strength (0 to 1). */
export interface Voicing {
  readonly at: number;
  readonly frequency: number;
  readonly hold: number;
  readonly strength: number;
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
 * Sound one note of `r` into `out`, on a live or an offline context, `at`
 * seconds on the context's clock. Returns when it is silent.
 */
export function voice(ctx: BaseAudioContext, out: AudioNode, r: Recipe, { at, frequency, hold, strength }: Voicing): number {
  const a = Math.max(r.attack, 0.002), d = Math.max(r.decay, 0.005), rel = Math.max(r.release, 0.01);
  const held = Math.max(hold, 0.01);
  const release = at + held, end = release + rel;
  const peak = r.level * Math.min(1, Math.max(0, strength));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, at);
  if (held <= a) amp.gain.linearRampToValueAtTime(peak * envelopeAt(r, held, held), release);
  else {
    amp.gain.linearRampToValueAtTime(peak, at + a);
    amp.gain.setTargetAtTime(peak * r.sustain, at + a, d / 3);
    amp.gain.setValueAtTime(peak * envelopeAt(r, held, held), release);
  }
  amp.gain.linearRampToValueAtTime(0, end);

  // A softer note is darker as well as quieter, as a softer touch is.
  const bright = Math.max(40, r.bright * 2 ** ((Math.min(1, Math.max(0, strength)) - 1) * SOFT_OCTAVES));
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = r.edge;
  filter.frequency.setValueAtTime(bright, at);

  let source: AudioScheduledSourceNode;
  let pitch: AudioParam;
  let base: number;
  if (r.wave === "noise") {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseOf(ctx);
    noise.loop = true;
    source = noise;
    pitch = filter.frequency;
    base = bright;
  } else {
    const osc = ctx.createOscillator();
    osc.type = r.wave;
    osc.frequency.setValueAtTime(frequency, at);
    source = osc;
    pitch = osc.frequency;
    base = frequency;
  }
  if (r.slide !== 0) pitch.exponentialRampToValueAtTime(Math.min(20000, Math.max(20, base * 2 ** (r.slide / 12))), at + a + d);
  if (r.wobble > 0) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = r.rate;
    const depth = ctx.createGain();
    depth.gain.value = base * (2 ** (r.wobble / 12) - 1);
    lfo.connect(depth).connect(pitch);
    lfo.start(at);
    lfo.stop(end + 0.05);
  }
  source.connect(filter).connect(amp).connect(out);
  source.start(at);
  source.stop(end + 0.05);
  return end;
}

/** The rate sounds are baked at. */
export const BAKE_RATE = 44100;
/** How loud a bake is mixed: a little under full, so chords rarely reach the ceiling. */
const BAKE_GAIN = 0.8;
/** The loudest a baked sample may be. */
export const BAKE_CEILING = 0.9;

/**
 * The scale that brings `data`'s loudest sample down to the ceiling: 1 if it
 * is already under. A whole-clip turn of the volume rather than a limiter, so
 * a drum's first milliseconds keep their punch (a compressor's attack flattens
 * a kick's click to a third of its height).
 */
export function ceilingScale(data: Float32Array, ceiling = BAKE_CEILING): number {
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]!));
  return peak > ceiling ? ceiling / peak : 1;
}

/** Bake `notes` of `r` into a clip `length` seconds long, offline: mono, at BAKE_RATE, no louder than the ceiling. */
export async function bake(r: Recipe, notes: readonly Voicing[], length: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(length * BAKE_RATE)), BAKE_RATE);
  const mix = ctx.createGain();
  mix.gain.value = BAKE_GAIN;
  mix.connect(ctx.destination);
  for (const note of notes) voice(ctx, mix, r, note);
  const buffer = await ctx.startRendering();
  const data = buffer.getChannelData(0);
  const scale = ceilingScale(data);
  if (scale < 1) for (let i = 0; i < data.length; i++) data[i]! *= scale;
  return buffer;
}

/** A shot's one note: from the start, at its own pitch, at full strength. */
export const shotNotes = (r: Recipe): Voicing[] => [{ at: 0, frequency: hertz(r.note), hold: shotHold(r), strength: 1 }];
