// A sound's phases (docs/mockups/phases.html, docs/generators-research.md §5):
// a wind-up, an attack and a release, told by two edges in the file's own
// seconds, where the attack starts and where it ends. Found from the sound's
// loudness as a suggestion, then moved by hand; kept with the sound, so every
// sequence made from it reads the same ones. Pure.

import { HOP } from "./analyse.ts";
import type { Part } from "./trim.ts";

export interface Phases {
  /** Where the attack starts: the wind-up is before it. */
  readonly attack: number;
  /** Where the release starts: the attack is before it. */
  readonly release: number;
}

/** The parts a sequence's block may play: a phase, or the whole sound. */
export const PHASES = ["windup", "attack", "release", "all"] as const;
export type Phase = (typeof PHASES)[number];

/** The least an attack or a release may be: 0.08 s, or a sixth of a very short sound. A wind-up may be nothing: a drum has none. */
const least = (part: Part) => Math.min(0.08, (part.end - part.start) / 6);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Two edges kept inside the part that plays, in order and apart. */
export function fitPhases({ attack, release }: Phases, part: Part): Phases {
  const room = least(part);
  const a = clamp(Number.isFinite(attack) ? attack : part.start, part.start, part.end - 2 * room);
  return { attack: a, release: clamp(Number.isFinite(release) ? release : a, a + room, part.end - room) };
}

/** One edge moved to `at`: it stops at the other, and at the sound's ends. */
export function moveEdge(phases: Phases, edge: keyof Phases, at: number, part: Part): Phases {
  const room = least(part);
  return edge === "attack"
    ? { ...phases, attack: clamp(at, part.start, phases.release - room) }
    : { ...phases, release: clamp(at, phases.attack + room, part.end - room) };
}

/** Where a phase is, in the file's seconds. */
export function regionOf(phase: Phase, { attack, release }: Phases, part: Part): Part {
  if (phase === "windup") return { start: part.start, end: attack };
  if (phase === "attack") return { start: attack, end: release };
  if (phase === "release") return { start: release, end: part.end };
  return part;
}

/** Which phase the moment `at` is in. */
export const phaseAt = (at: number, { attack, release }: Phases): Exclude<Phase, "all"> => (at < attack ? "windup" : at < release ? "attack" : "release");

/** A jump this large, as a share of the peak, is an attack; without one, the sound swells to it. */
const JUMP = 0.45;

/**
 * The phases of a sound, from its volume curve (`volumeCurve`) and the part
 * that plays. The attack starts at the largest jump in loudness; or, in a
 * sound that only swells, where it is nearly at its loudest. It ends once the
 * sound has stayed well below the attack's peak for a tenth of a second.
 */
export function findPhases(curve: readonly number[], part: Part): Phases {
  const raw = curve.slice(Math.floor(part.start / HOP), Math.max(Math.floor(part.start / HOP) + 1, Math.ceil(part.end / HOP)));
  // Smoothed over five hops, so a rattle in the wind-up is not read as an attack.
  const smooth = raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - 2), i + 3);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  });
  const peak = Math.max(...smooth);
  if (!(peak > 0)) return fitPhases({ attack: part.start, release: part.start + (part.end - part.start) / 3 }, part);
  let jump = 0;
  let near = 0;
  // From its first hop: a sound that starts at its loudest has no wind-up.
  for (let i = 0; i < smooth.length - 1; i++) {
    const before = smooth.slice(Math.max(0, i - 15), i);
    const was = before.length === 0 ? 0 : before.reduce((sum, v) => sum + v, 0) / before.length;
    const rise = (Math.max(smooth[i + 1] ?? 0, smooth[i + 2] ?? 0, smooth[i + 3] ?? 0) - was) / peak;
    if (rise > jump) [jump, near] = [rise, i];
  }
  let attack = near;
  if (jump > JUMP) {
    // The steepest hop near it, in the loudness as it is.
    let steepest = 0;
    for (let i = Math.max(0, near - 3); i <= near + 4 && i < raw.length; i++) {
      const step = raw[i]! - (raw[i - 1] ?? 0);
      if (step > steepest) [steepest, attack] = [step, i];
    }
  } else attack = smooth.findIndex((v) => v >= 0.8 * peak);
  let top = attack;
  for (let i = attack; i < attack + 12 && i < smooth.length; i++) if (smooth[i]! > smooth[top]!) top = i;
  const low = (jump > JUMP ? 0.33 : 0.6) * smooth[top]!;
  let release = top;
  for (let i = top, quiet = 0; i < smooth.length && quiet < 12; i++) {
    if (smooth[i]! >= low) [release, quiet] = [i, 0];
    else quiet++;
  }
  // A hair before the jump, so its first edge is whole.
  return fitPhases({ attack: attack <= 1 ? part.start : part.start + attack * HOP - 0.003, release: part.start + (release + 1) * HOP }, part);
}
