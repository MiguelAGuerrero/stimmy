// A voice's tune: notes and when each comes, in beats, round and round. The
// scene's beat (src/scene/beat.ts) says when that is, so voices with tunes of
// one length sing together, a hold joins the song where it has got to, and a
// new tempo is all of theirs. Notes are in semitones from the voice's own, so
// a link that moves that moves the tune.
//
// Pure: what plays it is a slot of the voice (web/sources/voice.ts).

import { ROWS, SCALES, type Scale } from "./phrase.ts";

export interface TuneNote {
  /** The beat it starts on, from 0. */
  readonly at: number;
  /** Semitones from the voice's own note. */
  readonly note: number;
  /** Beats it lasts. */
  readonly lasts: number;
  /** 0 to 1. */
  readonly strength: number;
}
export interface Tune {
  /** Beats until it comes round. */
  readonly beats: number;
  /** In the order they come. */
  readonly notes: readonly TuneNote[];
  /** The scale it is written in, its rows where it is edited: Pentatonic if absent. */
  readonly scale?: Scale;
}

export const MOST_BEATS = 64;
const MOST_NOTES = 256;
/** The shortest a note is, and how near its end another starts for it to end there. */
export const LEAST = 1 / 8;
export const NEW_STRENGTH = 0.8;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const sorted = (notes: readonly TuneNote[]): TuneNote[] => [...notes].sort((a, b) => a.at - b.at || a.note - b.note);

/** A tune written short: each note its semitones and beats, one after another; `null` a rest. */
export function tuneOf(notes: readonly (readonly [note: number | null, lasts: number, strength?: number])[], scale?: Scale): Tune {
  let at = 0;
  const out: TuneNote[] = [];
  for (const [note, lasts, strength = NEW_STRENGTH] of notes) {
    if (note !== null) out.push({ at, note, lasts, strength });
    at += lasts;
  }
  return { beats: at, notes: out, ...(scale === undefined ? {} : { scale }) };
}

/** The one a voice starts with: up, and home again. */
export const FIRST_TUNE: Tune = tuneOf([[0, 1], [4, 1], [7, 1], [9, 1], [7, 1.5], [4, 0.5], [2, 1], [0, 1]], "Pentatonic");

/** A tune read from a scene, made safe; undefined for what is not one. */
export function checkTune(value: unknown): Tune | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { beats, notes, scale } = value as Record<string, unknown>;
  const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  if (!number(beats) || !(beats > 0) || !Array.isArray(notes)) return undefined;
  const round = Math.min(MOST_BEATS, Math.max(1, beats));
  const read = notes.slice(0, MOST_NOTES).flatMap((one): TuneNote[] => {
    const { at, note, lasts, strength } = (typeof one === "object" && one !== null ? one : {}) as Record<string, unknown>;
    if (!number(at) || at < 0 || at >= round || !number(note)) return [];
    return [{ at, note: clamp(note, -36, 36), lasts: clamp(number(lasts) ? lasts : 1, LEAST, round), strength: clamp(number(strength) ? strength : NEW_STRENGTH, 0, 1) }];
  });
  return { beats: round, notes: sorted(read), ...(typeof scale === "string" && Object.hasOwn(SCALES, scale) ? { scale: scale as Scale } : {}) };
}

/** A note as it comes: at which beat of all there are, counted on past the tune's end. */
export interface Coming extends TuneNote {
  readonly on: number;
}
const comes = (note: TuneNote, tune: Tune, round: number): Coming => ({ ...note, on: note.at + round * tune.beats });

/** The first note from beat `from` on. */
export function nextNote(tune: Tune, from: number): Coming | undefined {
  if (tune.notes.length === 0) return undefined;
  const round = Math.floor(from / tune.beats);
  const at = from - round * tune.beats;
  const note = tune.notes.find((it) => it.at >= at - 1e-9);
  return note === undefined ? comes(tune.notes[0]!, tune, round + 1) : comes(note, tune, round);
}
/** The note that came last by beat `by`; the highest of those that came together. */
export function lastNote(tune: Tune, by: number): Coming | undefined {
  if (tune.notes.length === 0) return undefined;
  const round = Math.floor(by / tune.beats);
  const at = by - round * tune.beats;
  const note = tune.notes.filter((it) => it.at <= at + 1e-9).at(-1);
  return note === undefined ? comes(tune.notes.at(-1)!, tune, round - 1) : comes(note, tune, round);
}
/** The note a touch at beat `at` is for: the last to have come, or the next, where that is about to. */
export const noteFor = (tune: Tune, at: number): Coming | undefined => lastNote(tune, at + 0.25);

// ---- Editing -------------------------------------------------------------------

/** The rows a tune is written on, low to high, in semitones: its scale's over two octaves about the voice's own note, and any note it has that is none of them. */
export function rowsOf(tune: Tune): number[] {
  const scale = SCALES[tune.scale ?? "Pentatonic"];
  const all = new Set([-12, 0].flatMap((octave) => scale.map((step) => octave + step)));
  all.add(12);
  for (const { note } of tune.notes) all.add(note);
  return [...all].sort((a, b) => a - b);
}
/** Which of `rows` are seen first: as many as `shown`, with the tune's notes in the middle of them. */
export function firstRow(rows: readonly number[], tune: Tune, shown = ROWS): number {
  const its = tune.notes.map(({ note }) => rows.indexOf(note));
  const middle = its.length === 0 ? rows.indexOf(0) + shown / 2 - 0.5 : (Math.min(...its) + Math.max(...its)) / 2;
  return clamp(Math.round(middle - (shown - 1) / 2), 0, Math.max(0, rows.length - shown));
}

/** `tune` with note `k` as `next`, or, undefined, without it. One at a time: what it covers of the others gives way. */
export function withNote(tune: Tune, k: number | undefined, next: TuneNote | undefined): Tune {
  const others = tune.notes.filter((_, i) => i !== k);
  if (next === undefined) return { ...tune, notes: others };
  const at = clamp(next.at, 0, tune.beats - LEAST);
  const its = { ...next, at, lasts: clamp(next.lasts, LEAST, tune.beats - at) };
  const end = its.at + its.lasts;
  const kept = others.flatMap((one): TuneNote[] => {
    const its2 = one.at + one.lasts;
    if (its2 <= at + 1e-9 || one.at >= end - 1e-9) return [one];
    // What began before it ends as it starts; what began under it is gone.
    return one.at < at - 1e-9 && at - one.at >= LEAST ? [{ ...one, lasts: at - one.at }] : [];
  });
  return { ...tune, notes: sorted([...kept, its]) };
}
/** The note at beat `at` on the row of `note`, by its place among the notes. */
export function noteAt(tune: Tune, at: number, note: number): number | undefined {
  const found = tune.notes.findIndex((one) => one.note === note && at >= one.at - 1e-9 && at < one.at + one.lasts - 1e-9);
  return found === -1 ? undefined : found;
}
/** As long as `beats`: what no longer fits is gone, and where it is longer it is filled with itself. */
export function withBeats(tune: Tune, beats: number): Tune {
  const long = clamp(Math.round(beats), 1, MOST_BEATS);
  const notes: TuneNote[] = [];
  for (let from = 0; from < long; from += tune.beats) for (const one of tune.notes) {
    const at = from + one.at;
    if (at < long - 1e-9) notes.push({ ...one, at, lasts: Math.min(one.lasts, long - at) });
  }
  return { ...tune, beats: long, notes };
}
