// Generators: acts made over time from what is held or heard, after a DAW's
// note effects (docs/generators-research.md; mockup docs/mockups/generators.html).
// Roll, Echo and an arpeggiator are one thing with different settings:
//
//   runs "held"    while notes are held. Order "repeat": each note repeats on
//                  its own from its press, every `rate` beats (Roll). Any other
//                  order: one stream through the notes held, from the first
//                  press of the run (an arpeggiator); the presses themselves
//                  are its input, not heard (`consumes`).
//   runs "after"   each act heard comes again `repeats` times, `rate` beats
//                  apart, `fade` as strong each time, until too weak (Echo).
//
// Each step has a strength (`steps`, 0 a rest); a generated hold is down for
// `gate` of a step; odd steps come `swing` of a step late. A sound has no
// stop: it is started each step.
//
// Pure: one question, what a generator makes from its input between two
// beats (`generate`). Playing it, drawing it and printing it all ask it, so
// they agree. Random order is seeded by the step, so it repeats exactly.

import type { Act, Target } from "../acts.ts";
import { FADED } from "./loop.ts";

export type Order = "repeat" | "up" | "down" | "updown" | "played" | "random";

export interface Generator {
  readonly order: Order;
  /** Beats between steps. */
  readonly rate: number;
  /** Each step's strength, 0 to 1; 0 is a rest. Repeats through. */
  readonly steps: readonly number[];
  /** How much of a step a generated hold is down, 0 to 1. */
  readonly gate: number;
  /** How late every other step comes, as a share of a step, 0 to 0.5. */
  readonly swing: number;
  readonly runs: { readonly kind: "held" } | { readonly kind: "after"; readonly repeats: number; readonly fade: number };
}

/** An act heard at a time on the shared clock (beats). */
export interface Heard {
  readonly act: Act;
  readonly at: number;
}

/** A note held: what a generator that runs while held reads. */
export interface Note {
  readonly target: Target;
  readonly owner: string;
  readonly start: number;
  /** When it was let go; missing, still held. */
  readonly end?: number;
  /** Its strength from each time it was given, in order: the first at its start. */
  readonly values: readonly { readonly at: number; readonly value: number }[];
}

/** An act a generator makes, and when. */
export interface Made {
  readonly act: Act;
  readonly at: number;
}

// ---- Presets -----------------------------------------------------------

/** Beats between an act and its echo. */
export const ECHO_GAP = 0.5;
/** How strong each echo is, of the one before. */
export const ECHO_FEEDBACK = 0.55;
/** A roll's length, in beats. */
export const ROLL = 0.25;
/** How many echoes an act of strength 1 has before it is too weak to hear. */
export const ECHOES = Math.floor(Math.log(FADED) / Math.log(ECHO_FEEDBACK));

/** Roll: each held note again every `rate` beats, down for half of each. */
export const rollGenerator = (rate = ROLL): Generator => ({ order: "repeat", rate, steps: [1], gate: 0.5, swing: 0, runs: { kind: "held" } });
/** Echo: each act again every `gap` beats, weaker each time. */
export const echoGenerator = (gap = ECHO_GAP, fade = ECHO_FEEDBACK): Generator => ({ order: "repeat", rate: gap, steps: [1], gate: 0.5, swing: 0, runs: { kind: "after", repeats: Math.floor(Math.log(FADED) / Math.log(fade)), fade } });
/** Arp: the notes held, in turn, up, on sixteenths, through an accented bar. */
export const ARP: Generator = { order: "up", rate: 0.25, steps: [1, 0, 0.6, 0, 0.8, 0, 0.6, 0.4, 1, 0, 0.6, 0, 0.8, 0.5, 0.6, 0], gate: 0.5, swing: 0, runs: { kind: "held" } };

export const PRESETS: readonly { readonly name: string; readonly generator: Generator }[] = [
  { name: "Roll", generator: rollGenerator() },
  { name: "Echo", generator: echoGenerator() },
  { name: "Arp", generator: ARP },
];

// ---- Reading ------------------------------------------------------------

/** Whether a generator plays the notes held in its own order, so their presses are its input rather than heard. */
export const consumes = (gen: Generator): boolean => gen.runs.kind === "held" && gen.order !== "repeat";

const isHold = (target: Target) => "entity" in target;
/** Which note an act starts, changes or stops: where it landed is no part of it, as a stop landed nowhere. */
const noteOf = ({ target, owner }: Act) => ("entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`);
const stepStrength = (gen: Generator, k: number) => gen.steps.length === 0 ? 1 : gen.steps[((k % gen.steps.length) + gen.steps.length) % gen.steps.length]!;
/** When step `k` comes, from `anchor`: odd steps `swing` late. */
const stepAt = (gen: Generator, anchor: number, k: number) => anchor + k * gen.rate + (k % 2 === 1 ? gen.swing * gen.rate : 0);
/** A note's strength at `t`: the last given at or before it. */
export function valueAt(note: Note, t: number): number {
  let v = note.values[0]?.value ?? 1;
  for (const given of note.values) if (given.at <= t) v = given.value;
  return v;
}
const heldAt = (note: Note, t: number) => note.start <= t && (note.end === undefined || t < note.end);

/** A fixed hash of a step and its run: random order, the same every time. */
function seeded(k: number, run: number): number {
  let h = (Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(Math.round(run * 1000) + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 12)) >>> 0;
}

/**
 * The notes `heard` describes: a start, its changes of strength (a hold given
 * again while down), and its stop. A sound started again while it plays is a
 * new note. For drawing and printing; playing keeps its notes as it goes.
 */
export function notesOf(heard: readonly Heard[]): Note[] {
  const notes: { target: Target; owner: string; start: number; end?: number; values: { at: number; value: number }[] }[] = [];
  const open = new Map<string, (typeof notes)[number]>();
  for (const { act, at } of heard) {
    const key = noteOf(act);
    const held = open.get(key);
    if (act.down && held !== undefined && isHold(act.target)) {
      held.values.push({ at, value: act.value ?? 1 });
      continue;
    }
    if (held !== undefined) {
      held.end = at;
      open.delete(key);
    }
    if (!act.down) continue;
    const note = { target: act.target, owner: act.owner, start: at, values: [{ at, value: act.value ?? 1 }] };
    notes.push(note);
    open.set(key, note);
  }
  return notes;
}

/** The steps of an "after" generator that one heard act makes: which, and how strong. */
function afterSteps(gen: Generator, heard: Heard): { k: number; value?: number }[] {
  if (gen.runs.kind !== "after") return [];
  const out: { k: number; value?: number }[] = [];
  const { repeats, fade } = gen.runs;
  for (let k = 1; k <= repeats; k++) {
    if (!heard.act.down) {
      out.push({ k });
      continue;
    }
    const value = (heard.act.value ?? 1) * Math.pow(fade, k) * stepStrength(gen, k - 1);
    // Too weak to hear: this one and those after it are not made.
    if (value < FADED) break;
    out.push({ k, value });
  }
  return out;
}

/** Whether an "after" generator still has acts to make from `heard` after `t`. */
export function makesAfter(gen: Generator, heard: Heard, t: number): boolean {
  const last = afterSteps(gen, heard).at(-1);
  return last !== undefined && stepAt(gen, heard.at, last.k) > t;
}

/**
 * What `gen` makes from its input between `from` (not included) and `to`
 * (included), in order of time. "after" reads `heard`; "held" reads `notes`.
 * `rank` orders the notes for up and down (a pad zone's place); missing, by
 * when each was pressed.
 */
export function generate(
  gen: Generator,
  input: { readonly heard?: readonly Heard[]; readonly notes?: readonly Note[] },
  from: number,
  to: number,
  rank?: (target: Target) => number,
): Made[] {
  const made: Made[] = [];
  const within = (t: number) => t > from && t <= to;
  if (gen.runs.kind === "after") {
    for (const heard of input.heard ?? []) {
      for (const { k, value } of afterSteps(gen, heard)) {
        const at = stepAt(gen, heard.at, k);
        if (!within(at)) continue;
        const { act } = heard;
        made.push({ at, act: { target: act.target, down: act.down, owner: `${act.owner} echo ${k}`, effect: true, echo: k, ...(act.down ? { value } : {}), ...(act.way === undefined ? {} : { way: act.way }) } });
      }
    }
  } else if (!Number.isFinite(to)) {
    // While held, a generator never ends by itself: ask about a stretch.
    return [];
  } else if (gen.order === "repeat") {
    for (const note of input.notes ?? []) made.push(...repeatsOf(gen, note, from, to));
  } else {
    made.push(...streamOf(gen, input.notes ?? [], from, to, rank));
  }
  // In order of time; together, in the order made.
  return made.map((m, i) => ({ m, i })).sort((a, b) => a.m.at - b.m.at || a.i - b.i).map(({ m }) => m);
}

/** A note repeating on its own (Roll): step 0 is the press itself; a hold is let go `gate` into each step. */
function repeatsOf(gen: Generator, note: Note, from: number, to: number): Made[] {
  const made: Made[] = [];
  const hold = isHold(note.target);
  const end = note.end ?? Infinity;
  const first = Math.max(0, Math.floor((from - note.start) / gen.rate) - 1);
  for (let k = first; ; k++) {
    const at = stepAt(gen, note.start, k);
    if (at > to || at >= end) break;
    const strength = stepStrength(gen, k);
    if (k > 0 && strength > 0 && at > from) made.push({ at, act: { target: note.target, owner: note.owner, down: true, value: valueAt(note, at) * (k > 0 ? strength : 1), effect: true } });
    const off = at + gen.gate * gen.rate;
    if (hold && (k === 0 || strength > 0) && off > from && off <= to && off < end) made.push({ at: off, act: { target: note.target, owner: note.owner, down: false, value: valueAt(note, off), effect: true } });
  }
  return made;
}

/**
 * The notes held, in turn (an arpeggiator): steps from the first press of each
 * run (a stretch with something held), each step the next note in the order,
 * as strong as the note and the step together.
 */
function streamOf(gen: Generator, notes: readonly Note[], from: number, to: number, rank?: (target: Target) => number): Made[] {
  const made: Made[] = [];
  const byStart = [...notes].sort((a, b) => a.start - b.start);
  // Runs: stretches of time with at least one note held.
  const runs: { start: number; end: number }[] = [];
  for (const note of byStart) {
    const end = note.end ?? Infinity;
    const run = runs.at(-1);
    if (run !== undefined && note.start <= run.end) run.end = Math.max(run.end, end);
    else runs.push({ start: note.start, end });
  }
  for (const run of runs) {
    if (run.start > to || run.end <= from) continue;
    const first = Math.max(0, Math.floor((from - run.start) / gen.rate) - 1);
    for (let k = first; ; k++) {
      const at = stepAt(gen, run.start, k);
      if (at > to || at >= run.end) break;
      const strength = stepStrength(gen, k);
      if (strength <= 0) continue;
      const held = byStart.filter((note) => heldAt(note, at));
      if (held.length === 0) continue;
      const note = pick(gen.order, held, k, run.start, rank);
      const hold = isHold(note.target);
      const value = valueAt(note, at) * strength;
      if (at > from) made.push({ at, act: { target: note.target, owner: note.owner, down: true, value, effect: true } });
      const off = at + gen.gate * gen.rate;
      if (hold && off > from && off <= to) made.push({ at: off, act: { target: note.target, owner: note.owner, down: false, value, effect: true } });
    }
  }
  return made;
}

/** The note step `k` of a run plays, by the order. */
function pick(order: Order, held: readonly Note[], k: number, run: number, rank?: (target: Target) => number): Note {
  const n = held.length;
  const ranked = rank === undefined ? held : [...held].sort((a, b) => rank(a.target) - rank(b.target) || a.start - b.start);
  switch (order) {
    case "played":
    case "repeat":
      return held[k % n]!;
    case "up":
      return ranked[k % n]!;
    case "down":
      return ranked[n - 1 - (k % n)]!;
    case "updown": {
      if (n === 1) return ranked[0]!;
      const i = k % (2 * n - 2);
      return ranked[i < n ? i : 2 * n - 2 - i]!;
    }
    case "random":
      return held[seeded(k, run) % n]!;
  }
}

/**
 * Whether a held note is let go by its generator at `t` (between a step's
 * gate and the next step), so a change of its strength waits: Roll's off
 * beats. Only for order "repeat"; a stream's notes are never heard.
 */
export function offAt(gen: Generator, note: Note, t: number): boolean {
  if (gen.runs.kind !== "held" || gen.order !== "repeat" || t < note.start) return false;
  const k = Math.floor((t - note.start) / gen.rate);
  // Swing moves odd steps later: before an odd step's own time, it is still off.
  const at = stepAt(gen, note.start, k);
  if (t < at) return true;
  if (k > 0 && stepStrength(gen, k) <= 0) return true;
  return t >= at + gen.gate * gen.rate;
}
