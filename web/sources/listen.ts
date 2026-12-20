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

/**
 * Turn the phrase into a loop, aligned by `align` if given, and forget it.
 * Nothing to keep: undefined, and nothing is forgotten.
 */
export function keep(listening: Listening, now: number, align?: Align): Loop | undefined {
  const from = phraseStart(listening, now);
  if (from === undefined) return undefined;
  const taken = listening.acts.filter((it) => it.at >= from);
  const starts = taken.filter((it) => it.act.down).map((it) => it.at);
  // The phrase's own gap between starts: its pulse.
  const gap = starts.length > 1 ? (starts.at(-1)! - starts[0]!) / (starts.length - 1) : ONE_START_GAP;
  const last = starts.at(-1)!;
  // In time: about one pulse after the last start, as closing a loop on the beat was. Earlier or later, one pulse after it.
  const since = now - last;
  const end = since >= gap * 0.75 && since <= gap * 1.5 ? now : last + gap;
  const recording: Recording = { start: from, acts: taken.filter((it) => it.at <= end).map(({ act, at }) => ({ ...act, at: at - from })) };
  const loop = close(recording, end, align);
  listening.acts.length = 0;
  return loop;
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
