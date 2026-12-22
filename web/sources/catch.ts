// Catching (docs/loops-plan.md, "The performance pad"; mockup
// docs/mockups/perform-pad-review.html): while ● Loop is held, what the
// person plays is caught, and on letting go each zone played becomes a loop
// of its own, as a looper pedal does. Pure: times are given (beats on the
// shared clock), never read.
//
//   catchAct  each act the person does while catching is kept; a loop's acts
//             and what an effect made are not
//   caught    the loops, one per zone: each zone's acts from the first start
//             to the moment ● Loop was let go, aligned if asked
//   pulseOf   the median gap between presses: the first loop sets the tempo
//             from it (`periodFor`), and is moved so it begins on a beat
//             (`retime`, `ontoBeat`), so it loops with no gap and no overlap

import { isLoopOwner, type Act, type Target } from "../acts.ts";
import { close, type Align, type Loop, type Recording } from "./loop.ts";

/** Starts by one owner this close together, in beats, are one press: a tap that became a hold. */
const ONE_PRESS = 0.3;

/** What was caught: from when ● Loop went down, each act with its time on the shared clock. */
export interface Catch {
  from: number;
  acts: { readonly act: Act; readonly at: number }[];
}

export function startCatch(from: number): Catch {
  return { from, acts: [] };
}

/** Keep an act done at `now`, unless a loop or an effect did it. */
export function catchAct(caught: Catch, act: Act, now: number): void {
  if (isLoopOwner(act.owner) || act.effect === true) return;
  caught.acts.push({ act, at: now });
}

/** The times of the presses: starts, one a press (a tap that became a hold, or a group's copies, count once). */
export function pressesOf(acts: readonly { readonly act: Act; readonly at: number }[]): number[] {
  const last = new Map<string, number>();
  const presses: number[] = [];
  for (const { act, at } of acts) {
    // A drag is a press already counted, moving.
    if (!act.down || act.way !== undefined) continue;
    const before = last.get(act.owner);
    // A change of strength, or the hold after a tap, or another copy: the same press.
    if (before === undefined || at - before > ONE_PRESS) presses.push(at);
    last.set(act.owner, at);
  }
  return presses;
}

/** The median gap between presses, in beats: what the first loop's beat should be. None with fewer than two. */
export function pulseOf(caught: Catch): number | undefined {
  const presses = pressesOf(caught.acts);
  const gaps = presses.slice(1).map((t, i) => t - presses[i]!).filter((g) => g > 1e-6).sort((a, b) => a - b);
  return gaps.length === 0 ? undefined : gaps[Math.floor(gaps.length / 2)];
}

/** Tempo following keeps within these, in beats a minute: a pulse outside is folded in by halves or doubles. */
export const SLOWEST = 75;
export const FASTEST = 150;
/** The period whose beat is `pulse` beats at `period`, folded to SLOWEST–FASTEST. */
export function periodFor(pulse: number, period: number): number {
  let next = pulse * period;
  while (60 / next > FASTEST) next *= 2;
  while (60 / next < SLOWEST) next /= 2;
  return next;
}

/**
 * The tempo changed by `factor` (new period over old) at `now`: what was
 * caught keeps its place in seconds, so its beats are re-counted, then moved
 * by `shift` beats.
 */
export function retime(caught: Catch, now: number, factor: number, shift = 0): void {
  const at = (t: number) => now - (now - t) / factor + shift;
  caught.from = at(caught.from);
  caught.acts = caught.acts.map((it) => ({ act: it.act, at: at(it.at) }));
}

/** How far to move the clock so `from` falls on a whole beat. */
export const ontoBeat = (from: number): number => Math.round(from) - from;
/** How far to move the clock so `from` falls on a bar line, bars of `bar` beats: the first loop's first hit is a bar's 1. */
export const ontoBar = (from: number, bar: number): number => Math.round(from / bar) * bar - from;

/**
 * A loop of `acts` from their first start to `end`: never with silence at its
 * start. A stop at `end` is kept; a start there is not.
 */
export function loopOf(acts: readonly { readonly act: Act; readonly at: number }[], end: number, align?: Align): Loop | undefined {
  const first = acts.find((it) => it.act.down && it.at < end)?.at;
  if (first === undefined) return undefined;
  const recording: Recording = { start: first, acts: acts.filter((it) => it.at >= first && (it.at < end || (!it.act.down && it.at <= end))).map(({ act, at }) => ({ ...act, at: at - first })) };
  return close(recording, end, align);
}

/** The loops caught, by zone (`zoneOf` a target; none, it is no zone's), ending at `end`. */
export function caught(caught: Catch, end: number, zoneOf: (target: Target) => string | undefined, align?: Align): Map<string, Loop> {
  const byZone = new Map<string, { act: Act; at: number }[]>();
  for (const it of caught.acts) {
    const zone = zoneOf(it.act.target);
    if (zone === undefined) continue;
    if (!byZone.has(zone)) byZone.set(zone, []);
    byZone.get(zone)!.push(it);
  }
  const loops = new Map<string, Loop>();
  for (const [zone, acts] of byZone) {
    const loop = loopOf(acts, end, align);
    if (loop !== undefined) loops.set(zone, loop);
  }
  return loops;
}
