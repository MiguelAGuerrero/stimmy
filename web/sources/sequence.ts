// A sequence (docs/generators-research.md §5, mockup docs/mockups/sequences.html):
// a sound's parts played back in steps, as data.
//
//   a sequence  up to MOST_ROWS rows that play together
//   a row       blocks, one after another
//   a block     one part of the sound (web/sources/parts.ts), in `steps` steps,
//               over `beats` beats, or for as long as the part is (0). It asks
//               for a kind of part, a hit, and gets the next of the sound's
//               hits in turn; or what the sequence's slot of that kind is
//               filled with; or the one named for it alone
//   a slot      a kind of part the sequence asks for: a preset is a template,
//               its slots filled with any of the sound's parts, a tail where
//               it says a hit
//
// Six things are true of each step, and each is a lane of the same shape: a
// slope (its value at the first step, at the last, and how it bends between)
// and what varies it on the way: nothing, a pattern taken in turn, a wave, or
// chance by a kept seed. Strength, gap and length are scaled by what varies
// them; pitch, place and reverse are moved by it.
//
// The presets (PRESETS) are data and nothing else: `stepsOf` knows none of
// them. Pure: what a sequence makes is a list of steps, which web/audio/
// sequence.ts plays and bakes, and `sequenceMarks` marks.

import type { Mark } from "./clip.ts";
import { fitParts, ofRole, partAt, partsFrom, wholeOf, WHOLE, type Role, type SoundPart, type Stretch } from "./parts.ts";
import { PHASES, type Phase, type Phases } from "./phases.ts";
import type { Part } from "./trim.ts";

export const LANES = ["strength", "pitch", "place", "gap", "length", "reverse"] as const;
export type LaneName = (typeof LANES)[number];
export const VARIES = ["none", "pattern", "wave", "chance"] as const;
export type Varies = (typeof VARIES)[number];

/** What a lane's numbers are: its range, its value at rest, and whether what varies it scales it or moves it by up to `span`. */
interface LaneKind {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly rest: number;
  /** Moved by up to this either way; missing, scaled. */
  readonly span?: number;
  readonly whole?: boolean;
}
export const LANE_KINDS: Readonly<Record<LaneName, LaneKind>> = {
  strength: { label: "Strength", min: 0, max: 1, rest: 1 },
  /** Semitones. */
  pitch: { label: "Pitch", min: -24, max: 24, rest: 0, span: 12, whole: true },
  /** Where in the phase a step starts reading. */
  place: { label: "Place", min: 0, max: 1, rest: 0, span: 0.5 },
  /** How long until the next step, against an even share. */
  gap: { label: "Gap", min: 0.05, max: 2, rest: 1 },
  /** How long it sounds, against its gap: above 1 it overlaps the next. */
  length: { label: "Length", min: 0.05, max: 4, rest: 1 },
  /** How likely it plays backwards. */
  reverse: { label: "Reverse", min: 0, max: 1, rest: 0, span: 1 },
};

export interface Lane {
  readonly from: number;
  readonly to: number;
  /** -1.2 to 1.2: 0 is straight, above it the change comes late, below it early. */
  readonly bend: number;
  readonly varies: Varies;
  /** The pattern's values, taken in turn: scaling, or added. */
  readonly cells: readonly number[];
  /** The wave's turns over the block, as it starts and as it ends. */
  readonly rate: readonly [number, number];
  /** How far a wave or chance goes, 0 to 1. */
  readonly depth: number;
}

export interface Block {
  /** The kind of part it plays. */
  readonly phase: Phase;
  /** The part it plays, by id, or all of the sound (`WHOLE`), where one was chosen for it. One since deleted: the next of its kind. */
  readonly part?: string;
  /** What it is called, once it was chosen (web/sources/moves.ts). Missing: read from its lanes. */
  readonly move?: string;
  readonly steps: number;
  /** 0: as long as the phase is. */
  readonly beats: number;
  /** What chance is drawn from: the same each time it plays. */
  readonly seed: number;
  readonly lanes: Readonly<Record<LaneName, Lane>>;
}

export interface Sequence {
  readonly rows: readonly (readonly Block[])[];
  /** What fills each kind of part asked for: a part's id, or all of the sound (`WHOLE`). Missing, or since deleted: the parts of that kind, in turn. */
  readonly slots?: Slots;
}
export type Slots = Readonly<Partial<Record<Phase, string>>>;
/** The slots of a sequence: each kind of part its blocks ask for, in the order of the kinds. */
export const slotsOf = ({ rows }: Sequence): Phase[] => PHASES.filter((phase) => rows.some((row) => row.some((b) => b.phase === phase)));
/** A template's rows with the slots of `filled` as they are, or one slot filled. */
export const withSlots = ({ rows }: Sequence, slots: Slots | undefined): Sequence => (slots === undefined ? { rows } : { rows, slots });

export const MOST_ROWS = 3;
export const MOST_BLOCKS = 8;
export const STEP_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 32, 48, 64, 96];
export const BEAT_CHOICES = [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8];
export const MOST_BEND = 1.2;
export const MOST_CELLS = 16;
export const MOST_RATE = 16;
/** Seconds of sound a sequence may make, as an imported one. */
export const LONGEST = 60;

// ---- Writing one -----------------------------------------------------------

type LaneGiven = Partial<Lane>;
export function lane(name: LaneName, given: LaneGiven = {}): Lane {
  const { rest, span } = LANE_KINDS[name];
  return { from: rest, to: given.from ?? rest, bend: 0, varies: "none", cells: span === undefined ? [1, 0.5] : [0, 0], rate: [2, 2], depth: 0.5, ...given };
}
export function block(phase: Phase, steps = 1, beats = 0, lanes: Partial<Record<LaneName, LaneGiven>> = {}, seed = 1): Block {
  return { phase, steps, beats, seed, lanes: Object.fromEntries(LANES.map((name) => [name, lane(name, lanes[name])])) as Record<LaneName, Lane> };
}

const still = (value: number): LaneGiven => ({ from: value, to: value });
const slope = (from: number, to: number, more: LaneGiven = {}): LaneGiven => ({ from, to, ...more });
const pattern = (cells: readonly number[], more: LaneGiven = {}): LaneGiven => ({ varies: "pattern", cells, ...more });
const wave = (rate: readonly [number, number], depth: number): LaneGiven => ({ varies: "wave", rate, depth });
const chance = (depth: number): LaneGiven => ({ varies: "chance", depth });

const FIFTHS = [0, 7, 12, 19, 24, 19, 12, 7];
const ACCENT = [1, 0.6, 0.8, 0.6];
const RISE = { strength: slope(0.35, 1), pitch: slope(-5, 12), place: slope(0, 0.85), gap: slope(1, 0.08), length: still(1.25) };

/** Sequences to start from: data, loaded into the editor as any other. */
export const PRESETS: Readonly<Record<string, Sequence>> = {
  "In order": { rows: [[block("windup"), block("attack"), block("release")]] },
  Remix: { rows: [[
    block("windup", 20, 4, RISE), block("attack", 4, 1, { length: still(0.85) }), block("attack", 4, 0.5, { length: still(0.8) }), block("attack"),
    block("release", 12, 3, { pitch: pattern(FIFTHS), length: still(1.7), strength: pattern(ACCENT) }), block("release", 8, 4, { strength: slope(0.7, 0.05), length: still(0.8), gap: slope(0.85, 1.15) }),
  ]] },
  Riser: { rows: [[block("windup", 20, 4, RISE), block("attack"), block("release")]] },
  Swell: { rows: [[block("release", 48, 3, { place: slope(0.9, 0), reverse: still(1), length: still(3) }), block("attack"), block("release")]] },
  Stutter: { rows: [[block("attack", 14, 4, { gap: slope(1, 0.25), length: still(0.85), pitch: slope(0, 7, { bend: 1 }) }), block("attack"), block("release")]] },
  Melody: { rows: [[block("attack"), block("release", 16, 4, { pitch: pattern(FIFTHS), length: still(1.7), strength: slope(1, 0.7, pattern(ACCENT)) }), block("release")]] },
  Bounce: { rows: [[block("attack", 14, 5, { gap: slope(1, 0.05), strength: slope(1, 0.12), length: still(0.95), pitch: slope(0, 5) })]] },
  Rhythm: { rows: [
    [block("attack", 16, 4, { strength: pattern([1, 0, 0, 1, 0, 0, 1, 0]), length: still(2) }), block("release")],
    [block("windup", 16, 4, { strength: pattern([0, 0.7, 0.6, 0, 0.7, 0.6, 0, 0.7]), place: pattern([0, 0.2, 0.4, 0.6, 0.8]), length: still(0.7) })],
  ] },
  Shuffle: { rows: [[block("all", 16, 4, { place: { ...still(0.45), ...chance(0.9) }, reverse: still(0.3), length: still(0.95) }, 2), block("release")]] },
  Freeze: { rows: [[block("attack"), block("release", 96, 4, { place: { ...still(0.16), ...wave([2, 2], 0.2) }, length: still(3.5) }), block("release")]] },
  Pulse: { rows: [[block("attack"), block("release", 96, 5, { place: slope(0, 0.5), length: still(3), strength: wave([1, 9], 1) })]] },
};
export const FIRST_PRESET = "In order";

// ---- What it makes ----------------------------------------------------------

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** The number `seed` gives, 0 to 1: the same each time (mulberry32's first). */
export function drawn(seed: number): number {
  const a = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const PENTATONIC = [0, 3, 5, 7, 10, 12];
/** Semitones to the nearest of a minor pentatonic scale, so chance is never sour. */
export function inScale(semitones: number): number {
  const octave = Math.floor(semitones / 12) * 12;
  return PENTATONIC.map((note) => octave + note).reduce((best, note) => (Math.abs(note - semitones) < Math.abs(best - semitones) ? note : best));
}

/** A lane's slope `u` of the way through its block, 0 to 1. */
export const slopeAt = ({ from, to, bend }: Pick<Lane, "from" | "to" | "bend">, u: number): number => from + (to - from) * u ** (2 ** (bend * 2));

/**
 * What a block's lane is at step `i`: its slope, then what varies it. A block
 * that is held (web/sources/voice.ts) goes on past its last step: its slope
 * stays where it ended, or starts over where `round`, and what varies it carries on.
 */
export function valueAt(b: Block, name: LaneName, i: number, round = false): number {
  const it = b.lanes[name];
  const { min, max, span } = LANE_KINDS[name];
  const j = round ? i % b.steps : i;
  let value = slopeAt(it, b.steps > 1 ? Math.min(1, j / (b.steps - 1)) : 0);
  if (it.varies === "pattern") {
    const cell = it.cells[i % it.cells.length] ?? (span === undefined ? 1 : 0);
    value = span === undefined ? value * cell : value + cell;
  } else if (it.varies !== "none") {
    const x = j / b.steps;
    const within = Math.min(1, x);
    const [r0, r1] = it.rate;
    const swing = it.varies === "wave" ? Math.cos(2 * Math.PI * (r0 * within + ((r1 - r0) * within * within) / 2 + r1 * (x - within))) : drawn(b.seed * 997 + LANES.indexOf(name) * 131 + i * 7) * 2 - 1;
    if (span === undefined) value *= 1 - (it.depth * (1 - swing)) / 2;
    else {
      value += it.depth * span * swing;
      if (name === "pitch" && it.varies === "chance") value = inScale(value);
    }
  }
  return clamp(value, min, max);
}

/** One step: a stretch of the sound, when and how it is played. */
export interface Step {
  /** Which row, block and step of it made this. */
  readonly row: number;
  readonly block: number;
  readonly index: number;
  /** Seconds into the sequence, and how long it sounds. */
  readonly at: number;
  readonly lasts: number;
  /** Where in the file it reads from, in seconds, and how fast: `lasts * rate` seconds are read. */
  readonly from: number;
  readonly rate: number;
  readonly semitones: number;
  readonly strength: number;
  readonly reversed: boolean;
  /** One of many overlapping, faded in and out over all of its length: a held tone, not a hit. */
  readonly grain: boolean;
  /** It carries on, unbroken, from the step before, or into the step after: no fade there. */
  readonly joins: boolean;
  readonly joined: boolean;
  /** Where it goes round, in the file's seconds, once it has read to the second: a step played faster than its stretch is long still lasts its time. */
  readonly round?: readonly [number, number];
  /** Seconds it takes to go at its end, where that is let go of rather than cut. */
  readonly fades?: number;
}

/** A block, where it plays. */
export interface BlockSpan {
  readonly row: number;
  readonly block: number;
  readonly start: number;
  readonly end: number;
}

export interface Played {
  readonly steps: readonly Step[];
  readonly blocks: readonly BlockSpan[];
  /** What each block reads, by row; undefined for one with nothing to play. */
  readonly sources: readonly (readonly (Stretch | undefined)[])[];
  /** Where the last block ends, and where the last of its sound does. */
  readonly length: number;
  readonly end: number;
}

/** A step quieter than this, or shorter, is a rest. */
const SILENT = 0.02;
const SHORTEST_STEP = 0.008;
/** From this many steps, each at least twice its gap long, they are grains. */
const GRAINS = 24;
/** Grains are read up to this many seconds either side of their place, so they do not buzz at one pitch. */
const SHAKE = 0.006;
export const isGrains = (b: Block): boolean => b.steps >= GRAINS && Math.min(b.lanes.length.from, b.lanes.length.to) >= 2;

/** What is played in place of a kind of part the sound has none of. */
const INSTEAD: Readonly<Record<Exclude<Role, "region">, readonly Role[]>> = { windup: ["attack", "release"], attack: ["release", "windup"], release: ["attack", "windup"] };

/**
 * What each block of a sequence reads: the part chosen for it, or what its slot
 * is filled with, or the next of its kind in turn, so two hits marked are both heard. Of a kind the sound has
 * none of, a block of steps plays another kind, and one that would play it
 * through plays nothing. A sound with no parts is a hit, all of it.
 */
export function sourcesOf(sequence: Sequence, parts: readonly SoundPart[], within: Part): (Stretch | undefined)[][] {
  const taken = new Map<Role, number>();
  return sequence.rows.map((row) => row.map((b) => {
    for (const id of [b.part, sequence.slots?.[b.phase]]) {
      if (id === WHOLE) return wholeOf(within);
      const chosen = parts.find((it) => it.id === id);
      if (chosen !== undefined) return chosen;
    }
    if (b.phase === "all") return wholeOf(within);
    if (parts.length === 0) return b.beats > 0 || b.phase === "attack" ? wholeOf(within) : undefined;
    const role = [b.phase, ...(b.beats > 0 ? INSTEAD[b.phase] : [])].find((one) => ofRole(parts, one).length > 0);
    if (role === undefined) return undefined;
    const alike = ofRole(parts, role);
    const n = taken.get(role) ?? 0;
    taken.set(role, n + 1);
    return alike[n % alike.length];
  }));
}

/** What a sequence plays of a sound, at a beat of `period` seconds. */
export function stepsOf(sequence: Sequence, parts: readonly SoundPart[], part: Part, period: number): Played {
  const sources = sourcesOf(sequence, parts, part);
  const steps: Step[] = [];
  const blocks: BlockSpan[] = [];
  sequence.rows.forEach((row, r) => {
    let start = 0;
    row.forEach((b, k) => {
      const region = sources[r]![k];
      if (region === undefined) {
        blocks.push({ row: r, block: k, start, end: start });
        return;
      }
      const size = region.end - region.start;
      const long = b.beats > 0 ? b.beats * period : size;
      const gaps = Array.from({ length: b.steps }, (_, i) => valueAt(b, "gap", i));
      const sum = gaps.reduce((total, gap) => total + gap, 0);
      const grain = isGrains(b);
      let at = start;
      for (let i = 0; i < b.steps; i++) {
        const gap = (gaps[i]! / sum) * long;
        const semitones = valueAt(b, "pitch", i);
        const rate = 2 ** (semitones / 12);
        const strength = valueAt(b, "strength", i);
        const shake = grain ? (drawn(b.seed * 31 + i * 2 + 1) * 2 - 1) * SHAKE : 0;
        const from = clamp(region.start + size * Math.min(0.98, valueAt(b, "place", i)) + shake, part.start, region.end - 0.01);
        const lasts = Math.min(gap * valueAt(b, "length", i), (region.end - from) / rate);
        if (strength >= SILENT && lasts >= SHORTEST_STEP && at < LONGEST) {
          const before = steps.at(-1);
          const reversed = drawn(b.seed * 31 + i * 2) < valueAt(b, "reverse", i);
          // Two that follow on in the sound as they do in time are one sound, uncut.
          const joins = before !== undefined && before.row === r && !before.reversed && !reversed && !before.grain && !grain && before.rate === rate && before.strength === strength
            && Math.abs(before.at + before.lasts - at) < 1e-4 && Math.abs(before.from + before.lasts * rate - from) < 1e-4;
          if (joins) steps[steps.length - 1] = { ...before, joined: true };
          steps.push({ row: r, block: k, index: i, at, lasts, from, rate, semitones, strength, reversed, grain, joins, joined: false });
        }
        at += gap;
      }
      blocks.push({ row: r, block: k, start, end: start + long });
      start += long;
    });
  });
  steps.sort((a, b) => a.at - b.at);
  const length = Math.min(LONGEST, Math.max(0.1, ...blocks.map((b) => b.end)));
  return { steps, blocks, sources, length, end: Math.max(length, ...steps.map((step) => step.at + step.lasts)) };
}

/** How long it is as a loop: the whole beats that hold its blocks. */
export const loopLength = ({ length }: Played, period: number): number => Math.max(1, Math.ceil((length - 0.02) / period)) * period;

// ---- Its marks ---------------------------------------------------------------

/** Two steps closer than this are one tap, as strong as the stronger. */
const ONE_TAP = 0.03;

/**
 * A sequence's marks, so shapes react to what it plays: a tap at each step,
 * as strong as it is (or where it reaches a hit, if it plays on through one),
 * and a hold under each block that builds up or is grains, a held tone.
 */
export function sequenceMarks(sequence: Sequence, played: Played, parts: readonly SoundPart[], words: { readonly moment: string; readonly span: string }, length: number): Mark[] {
  const marks: Mark[] = [];
  const round = (t: number) => Math.min(length, +t.toFixed(3));
  const hits = ofRole(parts, "attack");
  const at = ({ row, block }: Pick<Step, "row" | "block">): Block => sequence.rows[row]![block]!;
  const source = ({ row, block }: Pick<Step, "row" | "block">) => played.sources[row]![block]!;
  const isHeld = (span: Pick<Step, "row" | "block">) => source(span)?.role === "windup" || (at(span).part === undefined && sequence.slots?.windup === undefined && at(span).phase === "windup") || isGrains(at(span));
  if (words.moment !== "") {
    const taps: { at: number; strength: number }[] = [];
    for (const step of played.steps) {
      const from = source(step);
      // All of the sound, played on through a hit.
      const hit = from.role !== "all" || step.reversed ? undefined : hits.find(({ start }) => step.from < start - 1e-6 && step.from + step.lasts * step.rate > start + 0.02);
      const alone = at(step).steps === 1;
      const starts = hits.some(({ start }) => Math.abs(step.from - start) <= 1e-4);
      const builds = (from.role === "all" ? partAt(parts, step.from)?.role : from.role) === "windup";
      if (step.grain || (hit === undefined && ((step.joins && !starts) || (alone && builds)))) continue;
      taps.push({ at: round(hit !== undefined ? step.at + (hit.start - step.from) / step.rate : step.at), strength: step.strength });
    }
    const kept: { at: number; strength: number }[] = [];
    for (const tap of taps.sort((a, b) => a.at - b.at)) {
      const last = kept.at(-1);
      if (last !== undefined && tap.at - last.at < ONE_TAP) last.strength = Math.max(last.strength, tap.strength);
      else if (tap.at < length) kept.push({ ...tap });
    }
    for (const { at, strength } of kept) marks.push({ word: words.moment, at, strength: +strength.toFixed(3) });
  }
  if (words.span !== "") {
    const holds = played.blocks
      .filter((span) => span.end > span.start && isHeld(span))
      .map((span) => ({ start: round(span.start), end: round(span.end), strength: +Math.max(0, ...played.steps.filter((step) => step.row === span.row && step.block === span.block).map((step) => step.strength)).toFixed(3) }))
      .filter((hold) => hold.strength > 0 && hold.end - hold.start >= 0.05)
      .sort((a, b) => a.start - b.start);
    // Holds of one word may not overlap: those of two rows are one.
    const merged: { start: number; end: number; strength: number }[] = [];
    for (const hold of holds) {
      const before = merged.at(-1);
      if (before !== undefined && hold.start < before.end) {
        before.end = Math.max(before.end, hold.end);
        before.strength = Math.max(before.strength, hold.strength);
      } else merged.push({ ...hold });
    }
    for (const hold of merged) marks.push({ word: words.span, ...hold });
  }
  return marks;
}

// ---- Editing it --------------------------------------------------------------

/** `sequence` with the block at `row`, `at` changed. */
export const withBlock = (sequence: Sequence, row: number, at: number, change: (b: Block) => Block): Sequence => ({
  ...sequence,
  rows: sequence.rows.map((blocks, r) => (r === row ? blocks.map((b, k) => (k === at ? change(b) : b)) : blocks)),
});
/** A block with one lane changed. */
export const withLane = (b: Block, name: LaneName, change: Partial<Lane>): Block => ({ ...b, lanes: { ...b.lanes, [name]: { ...b.lanes[name], ...change } } });

// ---- Read back from storage ---------------------------------------------------

const numberOr = (value: unknown, or: number, min: number, max: number) => (typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : or);
const objectOf = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

function checkLane(name: LaneName, value: unknown): Lane {
  const given = objectOf(value);
  const { min, max, span } = LANE_KINDS[name];
  const base = lane(name);
  const cells = Array.isArray(given.cells) ? given.cells.slice(0, MOST_CELLS).map((cell) => numberOr(cell, span === undefined ? 1 : 0, min - max, max - Math.min(0, min))) : [];
  const rate = Array.isArray(given.rate) ? given.rate : [];
  return {
    from: numberOr(given.from, base.from, min, max),
    to: numberOr(given.to, base.to, min, max),
    bend: numberOr(given.bend, 0, -MOST_BEND, MOST_BEND),
    varies: VARIES.find((v) => v === given.varies) ?? "none",
    cells: cells.length > 0 ? cells : base.cells,
    rate: [numberOr(rate[0], 2, 0, MOST_RATE), numberOr(rate[1], 2, 0, MOST_RATE)],
    depth: numberOr(given.depth, 0.5, 0, 1),
  };
}

/** A sequence read back, made safe: what is out of range clamped, what is missing at rest, an empty one the first preset. */
export function checkSequence(value: unknown): Sequence {
  const rows = objectOf(value).rows;
  const checked = (Array.isArray(rows) ? rows : []).slice(0, MOST_ROWS).map((row) => (Array.isArray(row) ? row : []).slice(0, MOST_BLOCKS).map((b): Block => {
    const given = objectOf(b);
    const lanes = objectOf(given.lanes);
    return {
      phase: PHASES.find((phase) => phase === given.phase) ?? "all",
      ...(typeof given.part === "string" ? { part: given.part } : {}),
      ...(typeof given.move === "string" ? { move: given.move } : {}),
      steps: Math.round(numberOr(given.steps, 1, 1, STEP_CHOICES.at(-1)!)),
      beats: numberOr(given.beats, 0, 0, BEAT_CHOICES.at(-1)!),
      seed: Math.round(numberOr(given.seed, 1, 0, 1e6)),
      lanes: Object.fromEntries(LANES.map((name) => [name, checkLane(name, lanes[name])])) as Record<LaneName, Lane>,
    };
  })).filter((row) => row.length > 0);
  const slots = Object.fromEntries(Object.entries(objectOf(objectOf(value).slots)).filter(([phase, id]) => PHASES.some((one) => one === phase) && typeof id === "string"));
  return checked.length > 0 ? withSlots({ rows: checked }, Object.keys(slots).length > 0 ? slots : undefined) : PRESETS[FIRST_PRESET]!;
}

/** What a made sequence is kept with: the sound it is made from, and the parts it read, so it can be opened and changed again. */
export interface SequenceRecipe {
  readonly sequence: Sequence;
  /** The sound's id. */
  readonly from: string;
  readonly parts: readonly SoundPart[];
}
/** One read back. Those made before parts (step 359) kept their phases. */
export function checkRecipe(recipe: Omit<SequenceRecipe, "parts"> & { readonly parts?: unknown; readonly phases?: Phases }, part: Part): SequenceRecipe {
  const { from, sequence, parts, phases } = recipe;
  return { from, sequence: checkSequence(sequence), parts: parts === undefined && phases !== undefined ? partsFrom(phases, part) : fitParts(parts, part) };
}
