// Always listening (docs/loops-plan.md, "Loops in the scene"; mockup
// docs/mockups/loop-objects.html): what the person did lately, kept so that
// Keep can turn it into a loop with nothing armed beforehand, as Ableton's
// Capture does. Pure: times are given (beats on the shared clock), never read.
//
//   hear     each act the person does is kept for LISTEN_SPAN beats; a
//            loop's acts and what an effect made are not
//   phrase   what Keep would take: the acts since the last silence of
//            PHRASE_GAP beats or more, so an old idea and a new one are not
//            run together
//   phraseOf the phrase as it would be kept, to rehearse; loopOf makes it a
//            loop between two beats, which the rehearsal's handles move
//   keep     the phrase as a loop. Pressed in time (from three quarters to
//            one and a half of the phrase's pulse after its last start), the
//            loop ends there, as closing a loop on the beat did; earlier or
//            later, one pulse after the last start, so a pause before
//            pressing is not kept as silence. What was kept is forgotten
//
// And where an orb sits says how loud it plays (`levelAt`): full in the
// middle of the scene, quieter towards the edge.

import { isLoopOwner, type Act } from "../acts.ts";
import { close, type Align, type Loop, type Recording } from "./loop.ts";

/** How long acts are kept, in beats: four bars. */
export const LISTEN_SPAN = 16;
/** A silence this long, in beats, ends one phrase: what came before it is not kept with what comes after. */
export const PHRASE_GAP = 2;
/** The gap a phrase of one start keeps: a beat. */
const ONE_START_GAP = 1;

export interface Listening {
  /** In order of time, each at its beat on the shared clock. */
  readonly acts: { readonly act: Act; readonly at: number }[];
}

export function startListening(): Listening {
  return { acts: [] };
}

/** Keep an act done at `now`, and forget what is older than LISTEN_SPAN. */
export function hear(listening: Listening, act: Act, now: number): void {
  if (isLoopOwner(act.owner) || act.effect === true) return;
  listening.acts.push({ act, at: now });
  forget(listening, now);
}

/** Forget what is older than LISTEN_SPAN beats before `now`. */
export function forget(listening: Listening, now: number): void {
  let old = 0;
  while (old < listening.acts.length && listening.acts[old]!.at < now - LISTEN_SPAN) old++;
  if (old > 0) listening.acts.splice(0, old);
}

/** When the phrase Keep would take begins: after the last silence of PHRASE_GAP beats among the starts. None: nothing to keep. */
export function phraseStart(listening: Listening, now: number): number | undefined {
  const starts = listening.acts.filter((it) => it.act.down && it.at >= now - LISTEN_SPAN).map((it) => it.at);
  if (starts.length === 0) return undefined;
  let from = starts.at(-1)!;
  for (let i = starts.length - 2; i >= 0; i--) {
    if (from - starts[i]! >= PHRASE_GAP) break;
    from = starts[i]!;
  }
  return from;
}

/** Whether there is anything for Keep to take. */
export const canKeep = (listening: Listening, now: number): boolean => phraseStart(listening, now) !== undefined;

/** A phrase taken from what was heard: its acts at their beats, where it begins, and where Keep would end it. */
export interface Phrase {
  readonly acts: readonly { readonly act: Act; readonly at: number }[];
  readonly from: number;
  readonly end: number;
}

/** The phrase Keep would take at `now`, without forgetting it. None: nothing to keep. */
export function phraseOf(listening: Listening, now: number): Phrase | undefined {
  const from = phraseStart(listening, now);
  if (from === undefined) return undefined;
  const acts = listening.acts.filter((it) => it.at >= from);
  const starts = acts.filter((it) => it.act.down).map((it) => it.at);
  // The phrase's own gap between starts: its pulse.
  const gap = starts.length > 1 ? (starts.at(-1)! - starts[0]!) / (starts.length - 1) : ONE_START_GAP;
  const last = starts.at(-1)!;
  // In time: about one pulse after the last start, as closing a loop on the beat was. Earlier or later, one pulse after it.
  const since = now - last;
  const end = since >= gap * 0.75 && since <= gap * 1.5 ? now : last + gap;
  return { acts, from, end };
}

/** The phrase's pulse: the middle of the gaps between its starts, in beats. Fewer than two starts: none. */
export function pulseOf(phrase: Phrase): number | undefined {
  const starts = phrase.acts.filter((it) => it.act.down).map((it) => it.at);
  const gaps = starts.slice(1).map((t, i) => t - starts[i]!).filter((g) => g > 1e-6).sort((a, b) => a - b);
  return gaps.length === 0 ? undefined : gaps[Math.floor(gaps.length / 2)];
}

/** The tempo a pulse is played at, in beats a minute, kept between these: a pulse outside is taken as twice or half a beat. */
export const SLOWEST = 75;
export const FASTEST = 150;
/**
 * The period (seconds a beat) that puts a pulse of `pulse` beats, played at
 * `period`, on the beat, or on half or twice it: so the phrase's length lands
 * on whole beats and its loop has no gap and no overlap.
 */
export function periodFor(pulse: number, period: number): number {
  let next = pulse * period;
  while (60 / next > FASTEST) next *= 2;
  while (60 / next < SLOWEST) next /= 2;
  return next;
}

/**
 * Re-time what was heard about `now`, for a beat `factor` times as long (a
 * stretch of d beats before `now` becomes d / factor), and then move it all
 * by `shift` beats: so a phrase can begin on a beat of the clock.
 */
export function retime(listening: Listening, now: number, factor: number, shift = 0): void {
  listening.acts.forEach((it, i) => {
    listening.acts[i] = { act: it.act, at: now - (now - it.at) / factor + shift };
  });
}

/** How far to move a phrase beginning at `from` (re-timed) so it begins on the nearest beat. */
export const ontoBeat = (from: number): number => Math.round(from) - from;

/**
 * A phrase as a loop from `start` to `end` (beats on the shared clock): the
 * acts between, beginning at the first start at or after `start`, so a loop
 * never begins with silence; a start on the end itself is the next pass's,
 * left out; a stop whose start was cut off is dropped.
 * Rehearsing, the handles move these. No start between: undefined.
 */
export function loopOf(phrase: Phrase, start: number, end: number, align?: Align): Loop | undefined {
  const first = phrase.acts.find((it) => it.act.down && it.at >= start && it.at < end)?.at;
  if (first === undefined) return undefined;
  const recording: Recording = { start: first, acts: phrase.acts.filter((it) => it.at >= first && (it.at < end || (!it.act.down && it.at <= end))).map(({ act, at }) => ({ ...act, at: at - first })) };
  return close(recording, end, align);
}

/**
 * Turn the phrase into a loop, aligned by `align` if given, and forget it.
 * Nothing to keep: undefined, and nothing is forgotten.
 */
export function keep(listening: Listening, now: number, align?: Align): Loop | undefined {
  const phrase = phraseOf(listening, now);
  if (phrase === undefined) return undefined;
  listening.acts.length = 0;
  return loopOf(phrase, phrase.from, phrase.end, align);
}

/**
 * How loud an orb plays where it sits: `distance` from the scene's middle as
 * a share of half its shorter side. Full within FULL_WITHIN, then falling
 * evenly to QUIETEST at the edge, and no quieter past it.
 */
export const FULL_WITHIN = 0.45;
export const QUIETEST = 0.15;
export function levelAt(distance: number): number {
  if (distance <= FULL_WITHIN) return 1;
  const share = Math.min(1, (distance - FULL_WITHIN) / (1 - FULL_WITHIN));
  return 1 - share * (1 - QUIETEST);
}
