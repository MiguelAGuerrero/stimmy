// The magic wand: a sound's samples to suggested marks. Pure, so it can be
// tested with made-up sounds. It reads only the sound's volume:
//
//   1. a volume curve: the RMS of each 10 ms of the sound
//   2. hits: where the volume jumps well above its recent average (an energy
//      onset), at most one in any 80 ms, with the jump as the strength
//   3. notes: stretches where the volume stays above a share of its peak for
//      at least 0.25 s, with a gap between notes so each release is seen
//
// Hand-rolled rather than from a library (docs/interaction-plan.md, The magic
// wand): only the volume curve is needed.

import type { Mark, MomentMark, SpanMark } from "./clip.ts";
import type { MarkWords } from "./marks.ts";
import type { Hit } from "./hits.ts";

/** Seconds per point of the volume curve. */
export const HOP = 0.01;

/** The RMS of each HOP seconds of `samples`, recorded at `rate` samples a second. */
export function volumeCurve(samples: ArrayLike<number>, rate: number): number[] {
  const size = Math.max(1, Math.round(rate * HOP));
  const curve: number[] = [];
  for (let at = 0; at < samples.length; at += size) {
    let sum = 0;
    const end = Math.min(at + size, samples.length);
    for (let i = at; i < end; i++) sum += samples[i]! * samples[i]!;
    curve.push(Math.sqrt(sum / (end - at)));
  }
  return curve;
}

export interface WandSettings {
  /** How far above its recent average the volume must jump for a hit, as a share of the peak. */
  readonly jump: number;
  /** How far back the recent average looks, in seconds. */
  readonly window: number;
  /** The least time between two hits, in seconds. */
  readonly apart: number;
  /** The share of the peak a note's volume stays above. */
  readonly sustain: number;
  /** The shortest note, in seconds. */
  readonly shortest: number;
  /** The gap kept between notes, in seconds, so each release is seen. */
  readonly gap: number;
}

export const WAND: WandSettings = { jump: 0.25, window: 0.1, apart: 0.08, sustain: 0.3, shortest: 0.25, gap: 0.05 };

const round = (seconds: number) => Math.round(seconds * 100) / 100;

/** The marks the wand suggests for a sound whose volume curve is `curve`: hits as `words.moment`, notes as `words.span`. */
export function suggestMarks(curve: readonly number[], words: MarkWords, settings: WandSettings = WAND, found?: readonly Hit[]): Mark[] {
  let peak = 0;
  for (const v of curve) if (v > peak) peak = v;
  if (peak === 0) return [];
  const length = curve.length * HOP;
  const back = Math.max(1, Math.round(settings.window / HOP));

  // Hits: a jump over the recent average, at its local top.
  const hits: MomentMark[] = [];
  let last = -Infinity;
  // Before the sound is silence, so one that starts with a knock starts with a hit.
  for (let i = 0; i < curve.length; i++) {
    let sum = 0;
    const from = Math.max(0, i - back);
    for (let j = from; j < i; j++) sum += curve[j]!;
    // The hops before the start count as silence, so the average is over a full window.
    const rise = (curve[i]! - sum / back) / peak;
    const top = i + 1 >= curve.length || curve[i + 1]! <= curve[i]!;
    // A hit at 0 would never be heard (a moment fires after the frame's start): it goes at the first hop.
    const at = Math.max(i, 1) * HOP;
    if (rise >= settings.jump && top && at - last >= settings.apart) {
      hits.push({ word: words.moment, at: round(at), strength: Math.min(1, round(rise / 0.5) || 0.01) });
      last = at;
    }
  }

  // Hits found by how the spectrum changes (`findHits`) stand in for those: as strong as the sound got louder there, or as sharply as it changed.
  if (found !== undefined) {
    hits.length = 0;
    for (const hit of found) {
      const i = Math.round(hit.at / HOP);
      let [was, after] = [0, 0];
      for (let j = Math.max(0, i - back); j < i - 1; j++) was += curve[j]! / back;
      for (let j = Math.max(0, i - 1); j < Math.min(curve.length, i + 5); j++) after = Math.max(after, curve[j]!);
      const at = round(Math.max(hit.at, HOP));
      if (hits.length > 0 && at - hits[hits.length - 1]!.at < 0.02) continue;
      hits.push({ word: words.moment, at, strength: Math.min(1, Math.max(0.05, round((after - was) / peak / 0.5), round(hit.strength * 0.3))) });
    }
  }

  // Notes: long stretches above the sustain level.
  const notes: SpanMark[] = [];
  let start: number | undefined;
  const close = (end: number) => {
    if (start === undefined) return;
    const s = round(start * HOP);
    const e = round(Math.min(end * HOP, length));
    if (e - s >= settings.shortest) notes.push({ word: words.span, start: s, end: e, strength: 0.8 });
    start = undefined;
  };
  for (let i = 0; i < curve.length; i++) {
    if (curve[i]! >= settings.sustain * peak) start ??= i;
    else close(i);
  }
  close(curve.length);
  // Keep a gap after each note, so a release is not lost.
  for (let i = 0; i + 1 < notes.length; i++) {
    const [a, b] = [notes[i]!, notes[i + 1]!];
    if (b.start - a.end < settings.gap) notes[i] = { ...a, end: round(Math.max(a.start + 0.01, b.start - settings.gap)) };
  }
  return [...notes, ...hits];
}
