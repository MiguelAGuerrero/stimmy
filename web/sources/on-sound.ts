// A curve that lands on a sound's hits (docs/mockups/land-on-sound.html,
// docs/beat-plan.md): when it leaves, and how long each way is, for each hit
// it lands on. The hits are those marked in the sound (parts.ts), or, where
// none are, found in it (hits.ts, phases.ts); each with the build-up before it
// and the tail after, which a curve may be fitted to.
//
// Nothing knows of a sound before it is played, so nothing leaves before it
// starts: one whose hit comes sooner than its way up is long goes up faster.
// Of a sound that goes round, all is home by its end.
//
// And how far into each sound the scene is, as it plays and after: a curve may
// be on its way home once the sound is over. Pure.

import { CURVES, type Curve } from "../../src/core/index.ts";
import type { Json, SoundLanding } from "../../src/scene/index.ts";
import { HOP } from "./analyse.ts";
import type { Hit } from "./hits.ts";
import { ofRole, type SoundPart } from "./parts.ts";
import type { Phases } from "./phases.ts";
import type { Part } from "./trim.ts";

/** A hit: when, how hard, where its build-up begins if it has one, and when it has died away. */
export interface HitAt {
  readonly at: number;
  readonly strength: number;
  readonly build?: number;
  readonly end: number;
}
/** What of a sound is landed on, in its file's seconds: the part that plays, and its hits. */
export interface Timing extends Part {
  readonly loop: boolean;
  readonly hits: readonly HitAt[];
}
/** What is found in a sound with no hits marked: where it changes, its phases and how loud it is, a value each HOP. */
export interface Found {
  readonly hits: readonly Hit[];
  readonly phases: Phases;
}

/** At most this many hits are landed on: the hardest. */
const MOST_HITS = 16;
/** A found hit softer than this is none, and two nearer than this are one. */
const [SOFTEST, APART] = [0.15, 0.06];
/** A hit is louder than just before it by this, or as sharp a change as half the sharpest there is: noise that swells has neither. */
const [LOUDER, SHARP] = [1.5, 0.5];
/** The least a landing on a hit goes, however soft it is. */
const LEAST_STRENGTH = 0.15;
/** A build-up that ends this near a hit is its own. */
const BESIDE = 0.06;

/** A sound's hits as marked, or as found where none are; `loud` is how loud it is, a value each HOP. Undefined where they are still to be found. */
export function timingOf(parts: readonly SoundPart[] | undefined, found: Found | undefined, loud: readonly number[], part: Part, loop: boolean): Timing | undefined {
  const top = (from: number, to: number) => Math.max(0, ...loud.slice(Math.max(0, Math.floor(from / HOP)), Math.ceil(to / HOP) + 1));
  const usual = (from: number, to: number) => {
    const its = loud.slice(Math.max(0, Math.round(from / HOP)), Math.max(0, Math.round(to / HOP)) + 1);
    return its.reduce((sum, v) => sum + v, 0) / Math.max(1, its.length);
  };
  const loudest = Math.max(1e-9, top(part.start, part.end));
  const hard = (at: number) => Math.min(1, top(at, Math.min(part.end, at + 0.1)) / loudest);
  /** When it has died away, before `to`. */
  const quiet = (at: number, to: number) => {
    let last = Math.min(Math.floor(to / HOP), loud.length - 1);
    while (last * HOP > at && loud[last]! < 0.04 * loudest) last--;
    return Math.min(to, (last + 1) * HOP);
  };
  const marked = ofRole(parts ?? [], "attack");
  let at: { at: number; build?: number; end?: number }[];
  if (marked.length > 0) {
    const [builds, tails] = [ofRole(parts!, "windup"), ofRole(parts!, "release")];
    at = marked.map(({ start, end }, i) => {
      const next = marked[i + 1]?.start ?? part.end;
      const build = builds.filter((it) => it.end <= start + BESIDE && it.start < start && it.end > (marked[i - 1]?.start ?? -1)).at(-1);
      const tail = tails.find((it) => it.start >= start && it.start < next);
      return { at: start, end: Math.min(next, tail?.end ?? end), ...(build === undefined ? {} : { build: build.start }) };
    });
  } else {
    if (found === undefined) return undefined;
    const { attack } = found.phases;
    at = [{ at: attack }, ...found.hits.filter((hit) => hit.at >= part.start && hit.at < part.end - 0.02 && Math.abs(hit.at - attack) > APART && hard(hit.at) >= SOFTEST && (hit.strength >= SHARP || usual(hit.at, hit.at + 0.05) > LOUDER * usual(hit.at - 0.1, hit.at - 0.01)))];
    at.sort((a, b) => a.at - b.at);
    at = at.filter((hit, i) => i === 0 || hit.at - at[i - 1]!.at >= APART);
    // What swells to its hit has a build-up.
    if (at[0]!.at === attack && attack - part.start > 0.15 && top(part.start, attack - 0.05) > 0.04 * loudest) at[0] = { at: attack, build: part.start };
  }
  if (at.length > MOST_HITS) {
    const least = at.map((hit) => hard(hit.at)).sort((a, b) => b - a)[MOST_HITS - 1]!;
    at = at.filter((hit) => hard(hit.at) >= least).slice(0, MOST_HITS);
  }
  return { start: part.start, end: part.end, loop, hits: at.map((hit, i) => ({ at: hit.at, strength: Math.max(LEAST_STRENGTH, hard(hit.at)), end: hit.end ?? quiet(hit.at, at[i + 1]?.at ?? part.end), ...(hit.build === undefined ? {} : { build: hit.build }) })) };
}

/** Somewhere to land: a hit by its index, or, halfway to the next, that and a half. */
export interface Place extends HitAt {
  readonly which: number;
}
/** Two hits this far apart have a place between them. */
const ROOM = 0.45;
export function placesOf({ hits }: Timing): Place[] {
  return hits.flatMap((hit, i): Place[] => {
    const next = hits[i + 1];
    return [{ ...hit, which: i }, ...(next === undefined || next.at - hit.at < ROOM ? [] : [{ which: i + 0.5, at: (hit.at + next.at) / 2, strength: hit.strength, end: next.at }])];
  });
}
/** Those of `places` that are landed on: with none said, every hit; of those said, what there still is, or every hit. */
export function landedOn(places: readonly Place[], hits: Json | undefined): readonly Place[] {
  const said = Array.isArray(hits) ? places.filter(({ which }) => hits.includes(which)) : [];
  return said.length > 0 ? said : places.filter(({ which }) => Number.isInteger(which));
}

/** Seconds from where it leaves to the place `at` along it: 0 as it leaves, 1 its peak, 2 home. */
const comes = (at: number, up: number, home: number) => (at <= 1 ? at * up : up + (at - 1) * home);
const number = (value: Json | undefined): number => (typeof value === "number" ? value : 0);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** The least each way takes, and the most a landing is late by where its hit is at once. */
const [LEAST_UP, LEAST] = [0.03, 0.05];

/** Each time a motion with these knobs (`BEAT_CURVE`, src/library/expressions) lands on a sound. */
export function landingsOn(knobs: Readonly<Record<string, Json>>, timing: Timing): SoundLanding[] {
  const on = landedOn(placesOf(timing), knobs.hits);
  const z = number(knobs.lands);
  const own = { up: number(knobs.upLong) || number(knobs.upTime), home: number(knobs.homeLong) || number(knobs.homeTime) };
  return on.map((place, i) => {
    const t = place.at;
    const [before, after] = [on[i - 1]?.at, on[i + 1]];
    let { up, home } = own;
    if (number(knobs.fits) > 0) {
      const all = up + home;
      const share = clamp(up / all, 0.12, 0.75);
      if (z === 0) {
        const long = Math.min(after?.at ?? Infinity, Math.max(place.end, t + 0.1)) - t;
        [up, home] = [long * share, long * (1 - share)];
      } else if (z === 2) {
        const long = t - (place.build ?? before ?? Math.max(timing.start, t - all));
        [up, home] = [long * share, long * (1 - share)];
      } else {
        // From where it builds up, or halfway from the last, or as late as it would: to where its tail is over, or the next begins.
        const from = place.build ?? Math.max(before === undefined ? timing.start : (before + t) / 2, t - up);
        if (z > 1) {
          up = Math.min(up, (t - from) * 0.3);
          home = (t - from - up) / (z - 1);
        } else {
          if (up >= 0.12 && z >= 0.4) up = (t - from) / z;
          const to = Math.min(Math.max(place.end, t + 0.1), after === undefined ? Infinity : after.build ?? Math.max((t + after.at) / 2, after.at - own.up));
          home = to - (t + (1 - z) * up);
        }
      }
    }
    up = Math.max(LEAST_UP, up);
    home = Math.max(LEAST, home);
    // Of one that goes round, all is home by its end.
    const left = Math.max(LEAST, timing.end - t);
    if (timing.loop && z < 2 && comes(2, up, home) - comes(z, up, home) > left) {
      if (z < 1) up = Math.min(up, left / 2 / (1 - z));
      home = z <= 1 ? left - (1 - z) * up : left / (2 - z);
    }
    // Nothing leaves before the sound starts.
    const room = t - timing.start;
    const need = comes(z, up, home);
    if (need > room) {
      if (z <= 1) up = Math.max(LEAST, room / z);
      else {
        const by = Math.max(LEAST, room) / need;
        [up, home] = [up * by, home * by];
      }
    }
    const from = Math.max(timing.start, t - comes(z, up, home));
    if (timing.loop) home = Math.max(0.01, Math.min(home, timing.end - from - up));
    return { from, up, home, by: place.strength, on: from + comes(z, up, home) };
  });
}
/** When the last of them is home. */
export const overAt = (landings: readonly SoundLanding[]): number => Math.max(0, ...landings.map(({ from, up, home }) => from + up + home));
/** As the motion is told them: with one that goes nowhere, so what is highest and what is lowest are never the same one. */
export const AT_REST: SoundLanding = { from: 0, up: 1, home: 1, by: 0, on: 0 };

/** How far from rest it is `t` seconds into the sound, as the motion works it out: for its picture. */
export function farOn(landings: readonly SoundLanding[], up: Curve, home: Curve, t: number): number {
  let [high, low] = [0, 0];
  for (const it of landings) {
    const gone = t - it.from;
    if (gone < 0 || gone > it.up + it.home) continue;
    const far = it.by * (gone < it.up ? CURVES[up](gone / it.up) : 1 - CURVES[home]((gone - it.up) / it.home));
    [high, low] = [Math.max(high, far), Math.min(low, far)];
  }
  return high + low;
}

// ---- As it plays -------------------------------------------------------------

/** The inputs that say how far into the sound `id` it is, and how much of it there is. No scene defines them, and nothing offers to link them. */
export const secondsInto = (id: string): string => `seconds into sound ${id}`;
export const muchOf = (id: string): string => `how much of sound ${id}`;

/** A sound as it plays this step: where it is, and the stretch of it that plays. A `step` is one of a voice's, which may be any scrap of it. */
export interface Heard {
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly step?: boolean;
}
/** What is known of a sound that is landed on: its hits, and when all that lands on it is home. */
export interface Followed {
  readonly hits: readonly number[];
  readonly over: number;
}
/** Seconds what was on its way takes to go back to rest, the sound stopped. */
const BACK = 0.25;

export interface SoundClock {
  /** Go on by `dt`, with the sounds that play now, and say where those `followed` are. */
  step(dt: number, playing: ReadonlyMap<string, Heard>, followed: (id: string) => Followed | undefined): { readonly input: string; readonly value: number }[];
  /** How far into a sound it is; undefined where it is not heard, nor what it set off still going. */
  at(id: string): number | undefined;
  readonly active: boolean;
}
export function createSoundClock(): SoundClock {
  const now = new Map<string, { at: number; to: number; much: number; stopped: boolean }>();
  return {
    step(dt, playing, followed) {
      const out: { input: string; value: number }[] = [];
      for (const id of new Set([...now.keys(), ...playing.keys()])) {
        const its = followed(id);
        if (its === undefined) {
          now.delete(id);
          continue;
        }
        const heard = playing.get(id);
        let one = now.get(id);
        // Of a voice's steps, those that play a hit: what it makes of a tail or a build-up does not take it back.
        if (heard !== undefined && (heard.step !== true || its.hits.some((hit) => hit >= heard.from - 0.03 && hit < heard.to))) now.set(id, (one = { at: heard.at, to: heard.to, much: 1, stopped: false }));
        else if (one !== undefined) {
          // Stopped partway, or what played was a scrap with hits after it that are not to come: back to rest. Else it is over, and what is on its way goes home.
          one.stopped ||= one.at < one.to - 0.1 || (one.at > one.to && its.hits.some((hit) => hit >= one!.to));
          one.at += dt;
          if (one.stopped) one.much = Math.max(0, one.much - dt / BACK);
          if (one.much === 0 || one.at > its.over) {
            now.delete(id);
            continue;
          }
        } else continue;
        out.push({ input: secondsInto(id), value: one.at }, { input: muchOf(id), value: one.much });
      }
      return out;
    },
    at: (id) => now.get(id)?.at,
    get active() {
      return now.size > 0;
    },
  };
}
