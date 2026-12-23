// A phrase: notes on a step grid, in a scale, played by a voice: a sound of
// one to three layers, each pitched from the note (docs/synth-plan.md). Rows
// are the notes of the scale from the key and octave up; columns are
// sixteenths of the project's tempo, 16 to a bar, over 1, 2 or 4 bars. Each
// note has a strength, 0 to 1: how loud it sounds and, once baked, the
// strength of its marks, so the scene feels a note as hard as it is heard
// (the owner's parity of sound and picture).
//
// A made sound's marks come from its notes, not from guessing: each note's
// start is a beat (the vocabulary's first moment), and each note held longer
// than a step is a hold (its first span). Pure.

import type { SequenceRecipe } from "./sequence.ts";
import { hertz, layerHold, longestRelease, PRESETS, type Recipe, type Voicing } from "../audio/synth.ts";
import type { Mark, MomentMark, SpanMark } from "./clip.ts";
import { BEATS_PER_BAR, SIXTEENTH } from "./tempo.ts";

export const SCALES = {
  Pentatonic: [0, 2, 4, 7, 9],
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  Dreamy: [0, 2, 4, 6, 7, 9, 11],
} as const satisfies Record<string, readonly number[]>;
export type Scale = keyof typeof SCALES;

/** Steps in a bar: sixteenths. */
export const STEPS_PER_BAR = BEATS_PER_BAR / SIXTEENTH;
/** Rows of the grid: notes of the scale, from the key up. */
export const ROWS = 8;
export const BAR_CHOICES = [1, 2, 4] as const;
export type Bars = (typeof BAR_CHOICES)[number];
/** A new note's strength: firm, with room above. */
export const NEW_STRENGTH = 0.8;
/** The share of its length a note sounds before it is let go, so two in a row are heard as two. */
export const GATE = 0.92;

export interface Note {
  /** The step it starts on, from 0. */
  readonly step: number;
  /** The row, from 0 (the key) up. */
  readonly row: number;
  /** Steps it lasts, at least 1. */
  readonly length: number;
  /** 0 to 1: how loud, and the strength of its marks. */
  readonly strength: number;
}

export interface Phrase {
  /** The voice that plays it. */
  readonly voice: Recipe;
  /** Where the voice came from: a preset's name, or "shot" (the shot made beside it). */
  readonly voiceName: string;
  readonly scale: Scale;
  /** The key, 0 to 11 from C. */
  readonly key: number;
  /** The octave of the bottom row: 4 starts at middle C. */
  readonly octave: number;
  readonly bars: Bars;
  readonly notes: readonly Note[];
}

/** What a made sound was made from, kept beside its clip so it can be opened and changed again. */
export type Made =
  | { readonly kind: "shot"; readonly voice: Recipe; readonly preset?: string }
  | { readonly kind: "phrase"; readonly phrase: Phrase }
  | ({ readonly kind: "sequence" } & SequenceRecipe);

/** A phrase to start from: a rising line, so ▶ does something at once. */
export function newPhrase(voiceName = "Pluck"): Phrase {
  const rising = [0, 2, 4, 5, 3, 4, 7];
  return {
    voice: PRESETS[voiceName] ?? PRESETS.Pluck!,
    voiceName,
    scale: "Pentatonic",
    key: 0,
    octave: 4,
    bars: 1,
    notes: rising.map((row, i) => ({ step: i * 2, row, length: i === rising.length - 1 ? 4 : 1, strength: NEW_STRENGTH })),
  };
}

export const stepsOf = (phrase: Pick<Phrase, "bars">) => phrase.bars * STEPS_PER_BAR;
/** Seconds a step lasts at a beat of `period` seconds. */
export const stepSeconds = (period: number) => period * SIXTEENTH;

/** A row's MIDI note. */
export function midiOf(phrase: Pick<Phrase, "scale" | "key" | "octave">, row: number): number {
  const scale = SCALES[phrase.scale];
  return 12 * (phrase.octave + 1) + phrase.key + scale[row % scale.length]! + 12 * Math.floor(row / scale.length);
}

/** The phrase's notes as the voice sounds them, at a beat of `period` seconds. */
export function phraseNotes(phrase: Phrase, period: number): Voicing[] {
  const step = stepSeconds(period);
  return phrase.notes.map((note) => ({ at: note.step * step, frequency: hertz(midiOf(phrase, note.row)), hold: note.length * step * GATE, strength: note.strength }));
}

/** The seconds a phrase's bars last: where it loops. */
export const phraseBars = (phrase: Phrase, period: number) => stepsOf(phrase) * stepSeconds(period);

/** The seconds to bake: its bars, and the last notes' release unless it loops (a loop is cut on the bar). */
export const phraseLength = (phrase: Phrase, period: number, loop = false) => phraseBars(phrase, period) + (loop ? 0 : longestRelease(phrase.voice) + 0.05);

/** The marks of a phrase: a beat at each note's start, the strongest where several start together, and a hold over each longer note, overlapping holds as one. */
export function phraseMarks(phrase: Phrase, period: number, words: { moment: string; span: string }, length = phraseLength(phrase, period)): Mark[] {
  const step = stepSeconds(period);
  const at = (s: number) => Math.min(length, +(s * step).toFixed(6));
  const marks: Mark[] = [];
  if (words.moment !== "") {
    const starts = new Map<number, number>();
    for (const note of phrase.notes) starts.set(note.step, Math.max(starts.get(note.step) ?? 0, note.strength));
    for (const [s, strength] of [...starts].sort((x, y) => x[0] - y[0])) {
      if (at(s) < length) marks.push({ word: words.moment, at: at(s), strength } satisfies MomentMark);
    }
  }
  if (words.span !== "") {
    const held = phrase.notes.filter((note) => note.length > 1).map((note) => ({ start: note.step, end: note.step + note.length, strength: note.strength })).sort((x, y) => x.start - y.start);
    const merged: { start: number; end: number; strength: number }[] = [];
    for (const span of held) {
      const last = merged.at(-1);
      if (last !== undefined && span.start < last.end) {
        last.end = Math.max(last.end, span.end);
        last.strength = Math.max(last.strength, span.strength);
      } else merged.push({ ...span });
    }
    for (const span of merged) {
      const start = at(span.start), end = at(span.end);
      if (end > start) marks.push({ word: words.span, start, end, strength: span.strength } satisfies SpanMark);
    }
  }
  return marks;
}

/** A shot's marks: a beat as it starts and, if a layer is held, a hold until the last held layer is let go. */
export function shotMarks(r: Recipe, words: { moment: string; span: string }): Mark[] {
  const marks: Mark[] = [];
  const held = r.layers.filter((layer) => layer.hold > 0);
  if (words.moment !== "") marks.push({ word: words.moment, at: 0, strength: 1 });
  if (words.span !== "" && held.length > 0) marks.push({ word: words.span, start: 0, end: +Math.max(...held.map(layerHold)).toFixed(6), strength: 1 });
  return marks;
}

// ---- Editing the grid -----------------------------------------------------

/** The note on `row` that sounds at `step`, if any. */
export const noteAt = (notes: readonly Note[], step: number, row: number) => notes.find((note) => note.row === row && step >= note.step && step < note.step + note.length);

/** Place a one-step note at `step` and `row`, if that cell is free. */
export function placeNote(notes: readonly Note[], step: number, row: number, strength = NEW_STRENGTH): readonly Note[] {
  return noteAt(notes, step, row) === undefined ? [...notes, { step, row, length: 1, strength }] : notes;
}

/** Stretch `note` to end after step `through`, no further than the next note on its row or the phrase's end, and at least one step. */
export function stretchNote(notes: readonly Note[], note: Note, through: number, steps: number): readonly Note[] {
  const next = notes.filter((other) => other !== note && other.row === note.row && other.step > note.step).reduce((least, other) => Math.min(least, other.step), steps);
  const length = Math.max(1, Math.min(through + 1, next) - note.step);
  return notes.map((other) => (other === note ? { ...note, length } : other));
}

/** Set the strength of every note starting at `step`: the strength lane works a column at a time. */
export function setStrength(notes: readonly Note[], step: number, strength: number): readonly Note[] {
  const s = Math.min(1, Math.max(0, strength));
  return notes.map((note) => (note.step === step ? { ...note, strength: s } : note));
}

/** The phrase with `bars`: notes past the end go, and those running over it are cut. */
export function withBars(phrase: Phrase, bars: Bars): Phrase {
  const steps = bars * STEPS_PER_BAR;
  return { ...phrase, bars, notes: phrase.notes.filter((note) => note.step < steps).map((note) => ({ ...note, length: Math.min(note.length, steps - note.step) })) };
}
