// Keeping what was just played (docs/loops-plan.md, "The stick"): what the
// person plays is always remembered for a while, and any stretch of it, up to
// its last note, becomes a loop, with nothing pressed first. Pure: times are
// given (beats on the shared clock), never read.
//
//   remember  each act the person does, and what the effects made of it, so a
//             roll is kept as it was heard; a loop's acts are not
//   phrase    what was remembered as notes, each placed on the grid if asked:
//             a press lands on its line, and what follows from it (the hold a
//             tap became, a drag, an echo) moves by as much; a roll is
//             already on the beat's lines
//   keep      its last `beats` as one loop, of every shape and sound together.
//             They are counted back from the end of the beat its last note is
//             in, so the time a thumb takes to reach is no part of it, and it
//             starts at its first note, never with silence
//   repeated  something played over and over, as a loop: a roll left going, or
//             an echo that never fades
//   pulseOf   the median gap between presses: the first loop sets the tempo
//             from it (`periodFor`), and is moved so it begins on a beat
//             (`retime`, `ontoBar`), so it loops with no gap and no overlap

import { generate, type Generator } from "./generate.ts";
import { isLoopOwner, type Act, type Target } from "../acts.ts";
import { type Align, type Loop, type TimedAct } from "./loop.ts";

/** Starts by one owner this close together, in beats, are one press: a tap that became a hold. */
const ONE_PRESS = 0.3;

/** Beats of what was played that are remembered: twice the longest that can be kept, for a beat found to be up to half as long. */
export const REMEMBERED = 16;

/** What the person played lately, each act with its time on the shared clock. */
export interface Played {
  acts: { readonly act: Act; readonly at: number }[];
  /** When it was last gone through for what is too old. */
  pruned: number;
}

export const startPlayed = (): Played => ({ acts: [], pruned: -Infinity });

const keyOf = ({ target, owner }: Act) => ("entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`);

/** Remember an act done at `now`, unless a loop did it. */
export function remember(played: Played, act: Act, now: number): void {
  if (isLoopOwner(act.owner)) return;
  played.acts.push({ act, at: now });
  if (now - played.pruned > 1) forget(played, now);
}

/** Forget what was let go of too long before `now` to be kept; what is still held stays whole. */
export function forget(played: Played, now: number): void {
  played.pruned = now;
  if (played.acts.length === 0 || played.acts[0]!.at >= now - REMEMBERED) return;
  // Read from the end: a start with no stop after it is still held.
  const stopped = new Set<string>();
  const kept: Played["acts"] = [];
  for (let i = played.acts.length - 1; i >= 0; i--) {
    const it = played.acts[i]!;
    const key = keyOf(it.act);
    if (it.at >= now - REMEMBERED || ("entity" in it.act.target && it.act.down && !stopped.has(key))) kept.push(it);
    if (!it.act.down) stopped.add(key);
  }
  played.acts = kept.reverse();
}

/** The times of the presses: starts, one a press (a tap that became a hold, or a group's copies, count once). */
export function pressesOf(acts: readonly { readonly act: Act; readonly at: number }[]): number[] {
  const last = new Map<string, number>();
  const presses: number[] = [];
  for (const { act, at } of acts) {
    // A drag is a press already counted, moving.
    if (!act.down || act.way !== undefined || act.effect === true) continue;
    const before = last.get(act.owner);
    // A change of strength, or the hold after a tap, or another copy: the same press.
    if (before === undefined || at - before > ONE_PRESS) presses.push(at);
    last.set(act.owner, at);
  }
  return presses;
}

/** The median gap between presses, in beats: what the first loop's beat should be. None with fewer than two. */
export function pulseOf(played: Played): number | undefined {
  const presses = pressesOf(played.acts);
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
 * played keeps its place in seconds, so its beats are re-counted, then moved
 * by `shift` beats.
 */
export function retime(played: Played, now: number, factor: number, shift = 0): void {
  const at = (t: number) => now - (now - t) / factor + shift;
  played.pruned = at(played.pruned);
  played.acts = played.acts.map((it) => ({ act: it.act, at: at(it.at) }));
}

/** How far to move the clock so `from` falls on a whole beat. */
export const ontoBeat = (from: number): number => Math.round(from) - from;
/** How far to move the clock so `from` falls on a bar line, bars of `bar` beats: the first loop's first hit is a bar's 1. */
export const ontoBar = (from: number, bar: number): number => Math.round(from / bar) * bar - from;

/** One note remembered: a start, what followed while it was down, and its stop. */
export interface Note {
  readonly target: Target;
  readonly owner: string;
  /** Its start on the shared clock, placed. */
  readonly start: number;
  /** Its stop, placed; missing, still held, or a sound, which plays out. */
  readonly end?: number;
  /** Its acts, with their times from its start. */
  readonly acts: readonly { readonly act: Act; readonly after: number }[];
  /** How it came: pressed, following a press (a hold after its tap, a drag), rolled, or an echo. */
  readonly by: "press" | "follow" | "roll" | "echo";
}

export interface Phrase {
  readonly notes: readonly Note[];
  /** The end of the beat its last note is in. */
  readonly end: number;
}

/** A hold that starts this soon after a tap by the same finger ended, in beats, is that press going on. */
const GOES_ON = 0.08;
/** The least a note lasts once placed, in beats. */
const LEAST = 1 / 48;
const EPS = 1e-6;

/** What was remembered up to `now`, as notes: placed on the grid by `align`, if given. */
export function phrase(played: Played, now: number, align?: Align): Phrase | undefined {
  type Raw = { act: Act; start: number; end?: number; acts: { act: Act; after: number }[]; by: Note["by"] };
  const raw: Raw[] = [];
  const open = new Map<string, Raw>();
  const ended = new Map<string, number>();
  for (const { act, at } of played.acts) {
    const key = keyOf(act);
    const hold = "entity" in act.target;
    const held = open.get(key);
    if (act.down) {
      if (hold && held !== undefined) {
        held.acts.push({ act, after: at - held.start });
        continue;
      }
      const before = ended.get(act.owner);
      const by = act.echo !== undefined ? "echo" : act.effect === true ? "roll" : act.way !== undefined || (before !== undefined && at - before < GOES_ON) ? "follow" : "press";
      const note: Raw = { act, start: at, acts: [{ act, after: 0 }], by };
      raw.push(note);
      if (hold) open.set(key, note);
    } else if (held !== undefined) {
      held.acts.push({ act, after: at - held.start });
      held.end = at;
      open.delete(key);
      if (act.effect !== true) ended.set(act.owner, at);
    }
  }
  if (raw.length === 0) return undefined;
  const presses = raw.filter((note) => note.by === "press");
  const lines = align?.place(presses.map((note) => note.start), presses.map(() => true)).times;
  // How far each finger's last press was moved: what follows from it moves as much.
  const moved = new Map<string, number>();
  let n = 0;
  const notes = raw.map((note): Note => {
    const { act, start, end, acts, by } = note;
    if (by === "press") moved.set(act.owner, lines === undefined ? 0 : lines[n]! - start);
    if (by === "press") n++;
    const by_ = by === "echo" ? act.owner.replace(/ echo \d+$/, "") : act.owner;
    const shift = by === "roll" ? 0 : (moved.get(by_) ?? 0);
    return { target: act.target, owner: act.owner, start: start + shift, ...(end === undefined ? {} : { end: end + shift }), acts, by };
  });
  // A long hold is played for as long as it is down, or was; an echo is no reason to go on.
  const mine = notes.filter((note) => note.by !== "echo");
  const last = Math.max(...mine.map((note) => Math.floor(note.start + EPS) + 1), ...mine.map((note) => Math.round(note.end ?? ("entity" in note.target ? now : note.start))));
  return { notes, end: last };
}

/** The last `beats` of a phrase as one loop; nothing, if nothing was played in them. */
export function keep(phrase: Phrase, beats: number): Loop | undefined {
  const from = phrase.end - beats;
  const inside: { note: Note; start: number }[] = [];
  for (const note of phrase.notes) {
    // Held since before: it is held from the start.
    const start = note.start >= from - EPS ? note.start : note.by !== "echo" && "entity" in note.target && (note.end ?? Infinity) > from + LEAST ? from : undefined;
    if (start === undefined) continue;
    // An echo past the end comes round to the start, where it is heard as the loop goes on.
    const at = start < phrase.end - EPS ? start : note.by === "echo" ? from + ((start - from) % beats) : undefined;
    if (at !== undefined) inside.push({ note, start: at });
  }
  if (inside.every(({ note }) => note.by === "echo")) return undefined;
  const origin = Math.min(...inside.filter(({ note }) => note.by !== "echo").map(({ start }) => start));
  const within = inside.map(({ note, start }) => ({ note, at: start >= origin - EPS ? Math.max(0, start - origin) : start - origin + beats })).sort((a, b) => a.at - b.at);
  // No note lasts into the next of its own, or a stop would end the wrong one.
  const next = new Map<string, number>();
  const acts: (TimedAct & { order: number })[] = [];
  for (let i = within.length - 1; i >= 0; i--) {
    const { note, at } = within[i]!;
    const key = keyOf({ target: note.target, owner: note.owner, down: true });
    const until = next.get(key) ?? beats;
    if (until - at < LEAST) continue;
    next.set(key, at);
    // Cut at its start, it is as it was given last before there.
    const cut = Math.max(0, from - note.start);
    const given = note.acts.filter(({ act }) => act.down);
    const first = given.filter(({ after }) => after <= cut + EPS).at(-1) ?? given[0]!;
    const put = (act: Act, when: number, order: number) => acts.push({ ...kept(act), at: when, mark: i, order });
    put(first.act, at, 1);
    for (const { act, after } of given) if (after > cut + EPS && at + after - cut < until - EPS) put(act, at + after - cut, 1);
    if ("entity" in note.target) {
      const lasts = note.end === undefined ? Infinity : note.end - note.start - cut;
      put({ ...first.act, down: false }, Math.min(until, at + Math.max(LEAST, lasts)), 0);
    }
  }
  // Together, what stops does so before what starts.
  acts.sort((a, b) => a.at - b.at || a.order - b.order);
  return { acts: acts.map(({ order: _, ...act }) => act), length: beats, origin };
}

/** An act as a loop keeps it: a roll's hit is one like any other, so an effect may act on it again; an echo stays an echo. */
function kept(act: Act): Act {
  if (act.echo !== undefined || act.effect !== true) return act;
  const { effect: _, ...plain } = act;
  return plain;
}

/** What the person pressed last, up to `now`: its starts, together (a group's copies), and when. */
export function lastPress(played: Played): { acts: Act[]; at: number } | undefined {
  const starts = played.acts.filter(({ act }) => act.down && act.effect !== true && act.way === undefined);
  const last = starts.at(-1);
  if (last === undefined) return undefined;
  // A tap that became a hold is the tap: what was struck.
  const mine = starts.filter(({ act, at }) => act.owner === last.act.owner && last.at - at < ONE_PRESS);
  const at = mine[0]!.at;
  return { acts: mine.filter((it) => it.at - at < 1e-3).map(({ act }) => act), at };
}

/**
 * `acts` played by `gen` over and over, as a loop from `origin`: a roll left
 * going, or an echo that never fades. Whole beats of what runs while held;
 * the gap itself, of an echo.
 */
export function repeated(acts: readonly Act[], gen: Generator, origin: number): Loop {
  const round = gen.rate * Math.max(1, gen.steps.length);
  const length = gen.runs.kind === "held" ? Math.ceil(round - EPS) : round;
  const notes = acts.map((act) => ({ target: act.target, owner: act.owner, start: 0, values: [{ at: 0, value: act.value ?? 1 }] }));
  const from = new Map(acts.map((act) => [keyOf(act), act]));
  const made = [...acts.map((act) => ({ act, at: 0 })), ...generate({ ...gen, runs: { kind: "held" } }, { notes }, 0, length - EPS)];
  const marks = new Map<string, number>();
  let mark = 0;
  const timed = made.map(({ act, at }): TimedAct => {
    const key = keyOf(act);
    if (act.down) marks.set(key, mark++);
    // Where it landed goes with it.
    return { ...kept(from.get(key)!), down: act.down, ...(act.value === undefined ? {} : { value: act.value }), at, mark: marks.get(key)! };
  });
  return { acts: timed, length, origin };
}
