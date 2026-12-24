// A loop: the person's acts, recorded with their times and played back over
// and over as a source of its own (docs/loops-plan.md). Pure: times are given,
// never read from a clock, so it is tested as data.
//
//   record   a hold given again while down changes its strength, and is kept
//            as it came; the first act starts the recording at 0, so a loop never begins
//            with silence; acts by loops are never recorded
//   close    the loop's length runs to the moment it is closed. A stop with no
//            start in the recording is dropped; a hold still down is let go
//            at the loop's end. Aligned (`Align`), every act is placed on
//            the shared clock by the caller's rule (the adaptive grid,
//            web/sources/tempo.ts), and the length rounds to whole beats;
//            given a bar, to whole bars (`fitBars`)
//   play     each step gives the acts whose time it passes, wrapping at the
//            end, in step with the shared clock where the loop began (its
//            origin); a muted loop keeps its time and gives nothing.
//
//   decay    each pass gives its acts at (1 − decay)^pass of their strength,
//            so a loop fades unless refreshed; below FADED it ends by itself
//            (docs/loops-plan.md, from loopers' feedback)
//   resize   halve or double what a loop plays, from the recording it was
//            made from: halved, its first part; doubled, back towards the
//            whole, and past it the recording again; on the same clock
//
// Times are on the caller's clock, in any unit: the looper gives beats, so a
// loop follows the tempo. What a loop
//            holds is its own, under its own owner, and is let go of when it
//            is muted or removed

import { isLoopOwner, LOOP_OWNER, type Act, type Target } from "../acts.ts";

/** An act at a time from the loop's start. */
export interface TimedAct extends Act {
  readonly at: number;
  /** Which mark of the loop it belongs to: a hold's start, its changes and its stop share one. Given at close. */
  readonly mark?: number;
}

/**
 * When a mark plays, pass by pass (Elektron's conditional trigs): on every
 * pass, on 1 of 2, on every 4th, on all but the 1st, only during a fill
 * (held), or on half the passes, the same half every time (seeded).
 */
export type Condition = "always" | "1:2" | "4th" | "not1st" | "fill" | "half";
export const CONDITIONS: readonly { readonly condition: Condition; readonly name: string }[] = [
  { condition: "always", name: "always" },
  { condition: "1:2", name: "1 of 2" },
  { condition: "4th", name: "every 4th" },
  { condition: "not1st", name: "not 1st" },
  { condition: "fill", name: "fill" },
  { condition: "half", name: "50%" },
];

/** Whether a mark with `condition` plays on pass `count` (from 0) of its loop. Pure: the same pass, the same answer. */
export function playsOn(condition: Condition, count: number, mark: number, fill: boolean): boolean {
  switch (condition) {
    case "always": return true;
    case "1:2": return count % 2 === 0;
    case "4th": return count % 4 === 3;
    case "not1st": return count > 0;
    case "fill": return fill;
    case "half": {
      // A fixed hash of the pass and the mark: even chance, repeated exactly.
      let h = (Math.imul(count + 1, 0x9e3779b1) ^ Math.imul(mark + 1, 0x85ebca77)) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
      return ((h ^ (h >>> 12)) & 1) === 0;
    }
  }
}
// An act keeps its value, so a soft act replays soft.

/** The shortest loop: a close straight after the first act still gives a loop that breathes. */
export const SHORTEST_LOOP = 0.25;
/** A loop fading by its decay ends once its passes give less than this share of their strength. */
export const FADED = 0.05;
/** The longest a loop is doubled to: this many times what it was made from, and never past LONGEST. */
export const GROWS = 4;
export const LONGEST = 32;

export interface Recording {
  /** When the first act came, on the caller's clock; none yet: waiting. */
  start?: number;
  readonly acts: TimedAct[];
}

export interface Loop {
  /** In order of time. */
  readonly acts: readonly TimedAct[];
  readonly length: number;
  /** Where the loop's 0 is on the shared clock: playing keeps it there. */
  readonly origin: number;
  /** Aligned: the grid each of its beats chose, by its beat from 0. */
  readonly grids?: ReadonlyMap<number, string>;
  /** What it was made from, before any halving or doubling: missing, itself. */
  readonly made?: { readonly acts: readonly TimedAct[]; readonly length: number; readonly grids?: ReadonlyMap<number, string> };
}

/**
 * How to align a recording: `place` moves times on the shared clock (those
 * marked as votes are a tap's start, a change of strength or a release are
 * not) and may say which grid each beat chose; lengths are whole `beat`s.
 */
export interface Align {
  readonly place: (times: readonly number[], votes: readonly boolean[]) => { times: number[]; grids?: ReadonlyMap<number, string> };
  readonly beat: number;
  /** Beats in a bar: given, the length is then fitted to whole bars (`fitBars`). */
  readonly bar?: number;
}

/** `x` modulo `m`, never negative. */
const wrap = (x: number, m: number) => ((x % m) + m) % m;

/** A loop playing: where it is, whether it is muted, and what it holds now. */
export interface LoopPlay {
  /** What it plays: changed by halving and doubling (`reshape`). */
  loop: Loop;
  /** This loop's owner prefix, such as "loop 2 ". */
  readonly owner: string;
  position: number;
  muted: boolean;
  /** Holds it has started and not let go, by target and owner. */
  readonly held: Map<string, Act>;
  /** The share of strength lost each pass: 0, none. */
  decay: number;
  /** Passes since it began, or since its decay was last set: its strength is (1 − decay)^pass. */
  pass: number;
  /** Faded out by its decay: it gives nothing more, and is to be removed. */
  faded: boolean;
  /** Its fade stops at silence and it goes on, giving nothing: Mix's XY pad has it, and may bring it back. */
  lasts?: boolean;
  /** Stems muted: the targets (`targetKey`) whose acts it does not do, the rest playing on. */
  readonly silenced: Set<string>;
  /** When each mark plays, by mark; missing, always. */
  readonly conditions: Map<number, Condition>;
  /** Passes played since it began, counted from 0 whatever its decay: what conditions read. */
  count: number;
  /** A fill is held: marks set to "fill" play. */
  fill: boolean;
  /** How fast it plays against the shared clock: 1, in step. Any other rate drifts until `reshape` puts it back in step. */
  rate: number;
  /** How loud it plays, 0 to 1, apart from its decay: its ring on the pad, dragged up and down (web/ui/looper.ts). */
  gain: number;
}

/** What a loop's passes give now, as a share of their strength. */
export const levelOf = (play: LoopPlay): number => Math.pow(1 - play.decay, play.pass);
/** Set how fast a loop fades; its strength is whole again from here. */
export function setDecay(play: LoopPlay, decay: number): void {
  play.decay = Math.min(1, Math.max(0, decay));
  play.pass = 0;
}

const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

export function startRecording(): Recording {
  return { acts: [] };
}

/** Keep an act done at `now` (seconds, the caller's clock). A loop's own acts are not kept, nor what an effect made. */
export function record(recording: Recording, act: Act, now: number): void {
  if (isLoopOwner(act.owner) || act.effect === true) return;
  // Waiting: a stop is not a beginning (a finger lifting that was down before).
  if (recording.start === undefined && !act.down) return;
  recording.start ??= now;
  recording.acts.push({ ...act, at: now - recording.start });
}

/** Close a recording at `now`: a loop, or nothing if no act was recorded. Aligned by `align`, if given. */
export function close(recording: Recording, now: number, align?: Align): Loop | undefined {
  if (recording.start === undefined || recording.acts.length === 0) return undefined;
  const start = recording.start;
  // The acts kept: a stop needs its start; given again while down is a change of strength.
  const kept: { act: TimedAct; votes: boolean; startedAt?: number; mark: number }[] = [];
  const down = new Map<string, number>();
  let marks = 0;
  for (const act of recording.acts) {
    const key = keyOf(act.target, act.owner);
    if (act.down) {
      // A source played plays out and has no stop: each press of it is a new mark, and lands on the grid.
      const held = "entity" in act.target;
      const again = held && down.has(key);
      if (!again && held) down.set(key, kept.length);
      // A drag begins wherever the finger moves: no beat.
      kept.push({ act, votes: !again && act.way === undefined, mark: again ? kept[down.get(key)!]!.mark : marks++ });
    } else if (down.has(key)) {
      kept.push({ act, votes: false, startedAt: down.get(key)!, mark: kept[down.get(key)!]!.mark });
      down.delete(key);
    }
  }
  // Where each lands on the shared clock.
  const placed = align?.place(kept.map((k) => start + k.act.at), kept.map((k) => k.votes));
  const at = (i: number) => placed?.times[i] ?? start + kept[i]!.act.at;
  const origin = at(0);
  const length = align === undefined
    ? Math.max(now - start, SHORTEST_LOOP)
    : Math.max(align.beat, Math.round((now - origin) / align.beat) * align.beat);
  // Within the loop: one played after a length rounded down comes round to its start.
  const within = (t: number) => (align === undefined ? t - origin : wrap(t - origin, length));
  const acts: TimedAct[] = kept.map((k, i) => {
    // A stop never comes before its own start, wherever the two landed.
    const t = k.startedAt === undefined ? at(i) : Math.max(at(i), at(k.startedAt));
    return { ...k.act, at: within(t), mark: k.mark };
  });
  // A hold still down is let go at the end. A source started plays out: it is
  // not stopped, as a finger lifting from a pad does not stop its sound.
  for (const i of down.values()) if ("entity" in kept[i]!.act.target) acts.push({ ...kept[i]!.act, down: false, at: length, mark: kept[i]!.mark });
  // In order of time; acts that land together keep the order they came in (a tap's start before its stop).
  acts.sort((a, b) => a.at - b.at);
  let loop: Loop = { acts, length, origin };
  if (placed?.grids !== undefined) {
    // Each grid by the loop's own beat.
    const grids = new Map<number, string>();
    for (const [beat, grid] of placed.grids) grids.set(Math.round(wrap(beat - origin, length)) % Math.max(1, Math.round(length)), grid);
    loop = { acts, length, origin, grids };
  }
  return align?.bar === undefined ? loop : fitBars(loop, align.bar);
}

/**
 * A loop fitted to whole bars of `bar` beats (the owner, step 147: loops are
 * whole bars, so they never slide against the measure).
 *   shorter than a bar, and a bar is whole copies of it (1 or 2 beats in 4):
 *     it repeats to fill the bar, and keeps what it was made from, so ½
 *     brings the short one back
 *   any other length: the nearest whole number of bars, at least one. Made
 *     longer, the end is silence; made shorter, a start past the new end is
 *     the pattern played again and is dropped, with the rest of its mark,
 *     and a hold still down there is let go at the end
 */
export function fitBars(loop: Loop, bar: number): Loop {
  const eps = 1e-9;
  if (Math.abs(loop.length / bar - Math.round(loop.length / bar)) < eps && loop.length >= bar - eps) return loop;
  if (loop.length < bar && Math.abs(bar / loop.length - Math.round(bar / loop.length)) < eps) {
    const made = loop.made ?? { acts: loop.acts, length: loop.length, ...(loop.grids ? { grids: loop.grids } : {}) };
    const { acts, grids } = windowOf(made, bar);
    return { acts, length: bar, origin: loop.origin, made, ...(grids ? { grids } : {}) };
  }
  return cut(loop, Math.max(bar, Math.round(loop.length / bar) * bar));
}

/**
 * A loop made `length` long. Longer, the end is silence. Shorter, a mark that
 * starts past the new end goes with the rest of its mark (it is the pattern
 * played again), a change of strength past it goes, and a hold still down
 * there is let go at the end.
 */
export function cut(loop: Loop, length: number): Loop {
  const eps = 1e-9;
  if (length >= loop.length - eps) return { ...loop, length };
  const gone = new Set<number>();
  const started = new Set<number>();
  for (const act of loop.acts) {
    if (!act.down || act.mark === undefined || started.has(act.mark)) continue;
    started.add(act.mark);
    if (act.at >= length - eps) gone.add(act.mark);
  }
  const acts: TimedAct[] = [];
  const open = new Map<string, TimedAct>();
  for (const act of loop.acts) {
    if (act.mark !== undefined && gone.has(act.mark)) continue;
    // A change of strength past the end goes; a stop there is let go at the end.
    if (act.down && act.at >= length - eps) continue;
    const key = keyOf(act.target, act.owner);
    if (act.down) open.set(key, act);
    else open.delete(key);
    acts.push(act.at > length ? { ...act, at: length } : act);
  }
  for (const act of open.values()) if ("entity" in act.target) acts.push({ ...act, down: false, at: length });
  acts.sort((a, b) => a.at - b.at);
  const grids = loop.grids === undefined ? undefined : new Map([...loop.grids].filter(([beat]) => beat < length));
  return { acts, length, origin: loop.origin, ...(grids ? { grids } : {}) };
}

/**
 * Start playing a loop as loop number `n`, at `now` on the shared clock: where
 * the clock says it is, counted from its origin. Closed at once, unaligned,
 * that is its beginning.
 */
export function play(loop: Loop, n: number, now = loop.origin): LoopPlay {
  return { loop, owner: `${LOOP_OWNER}${n} `, position: wrap(now - loop.origin, loop.length), muted: false, held: new Map(), decay: 0, pass: 0, faded: false, silenced: new Set(), conditions: new Map(), count: 0, fill: false, rate: 1, gain: 1 };
}

/**
 * The act as this loop does it: under its own owner, so it never cancels a
 * finger's hold or another loop's; a start at the strength its pass gives.
 */
const as = (play: LoopPlay, act: Act, level: number): Act =>
  act.down && level < 1 ? { ...act, owner: play.owner + act.owner, value: (act.value ?? 1) * level } : { ...act, owner: play.owner + act.owner };

function track(play: LoopPlay, act: Act): void {
  if (!("entity" in act.target)) return;
  const key = keyOf(act.target, act.owner);
  if (act.down) play.held.set(key, act);
  else play.held.delete(key);
}

/**
 * Move a loop on by `dt` seconds: the acts it does, in order. An act at the
 * start of the stretch counts; one at its end waits for the next. The holds
 * let go at the very end of the loop come before it wraps.
 */
/** Whether an act plays on this pass by its mark's condition. A stop always does: a hold must never stay down. */
const plays = (play: LoopPlay, act: TimedAct): boolean => {
  if (!act.down || act.mark === undefined) return true;
  const condition = play.conditions.get(act.mark);
  return condition === undefined || playsOn(condition, play.count, act.mark, play.fill);
};

export function advance(play: LoopPlay, dt: number): Act[] {
  if (play.faded) return [];
  const { acts, length } = play.loop;
  const from = play.position;
  let to = from + dt * play.rate;
  const silent = () => play.decay > 0 && levelOf(play) < FADED;
  const due: Act[] = [];
  const take = (a: number, b: number, end: boolean) => {
    if (silent()) return;
    // Its gain is not its decay: a quiet orb never fades out by itself.
    const level = levelOf(play) * play.gain;
    for (const act of acts) if (act.at >= a && (act.at < b || (end && act.at <= b)) && !play.silenced.has(targetKey(act.target)) && plays(play, act)) due.push(as(play, act, level));
  };
  if (to < length) {
    take(from, to, false);
  } else {
    // Several passes in one stretch are not expected (a step is far shorter than a loop); one wrap is taken.
    take(from, length, true);
    to = (to - length) % length;
    play.count++;
    if (play.decay > 0) play.pass++;
    // Faded below hearing: what it holds is let go, and it ends.
    if (silent()) {
      play.position = to;
      play.faded = play.lasts !== true;
      if (play.muted) return [];
      for (const act of due) track(play, act);
      return [...due, ...letGo(play)];
    }
    take(0, to, false);
  }
  play.position = to;
  if (play.muted) return [];
  for (const act of due) track(play, act);
  return due;
}

/**
 * What a loop made from `made` plays at `length`: its acts up to there, and
 * past its own length the recording again; a hold still down at the end is
 * let go there, as at a close.
 */
export function windowOf(made: NonNullable<Loop["made"]>, length: number): { acts: TimedAct[]; grids?: ReadonlyMap<number, string> } {
  const acts: TimedAct[] = [];
  for (let k = 0; k * made.length < length - 1e-9; k++) {
    for (const act of made.acts) {
      const at = act.at + k * made.length;
      // A start at the very end belongs to the next pass; a stop there to this one.
      if (at < length - 1e-9 || (!act.down && at <= length + 1e-9)) acts.push({ ...act, at });
    }
  }
  const open = new Map<string, TimedAct>();
  for (const act of acts) {
    const key = keyOf(act.target, act.owner);
    if (act.down) open.set(key, act);
    else open.delete(key);
  }
  for (const act of open.values()) if ("entity" in act.target) acts.push({ ...act, down: false, at: length });
  if (made.grids === undefined) return { acts };
  const grids = new Map<number, string>();
  const beats = Math.max(1, Math.round(made.length));
  for (let beat = 0; beat < length - 1e-9; beat++) {
    const grid = made.grids.get(beat % beats);
    if (grid !== undefined) grids.set(beat, grid);
  }
  return { acts, grids };
}

/**
 * The loop halved (`factor` ½) or doubled (2): from what it was made from,
 * never shorter than SHORTEST_LOOP nor longer than GROWS times that (and
 * LONGEST); undefined when it cannot go further.
 */
export function resize(loop: Loop, factor: number): Loop | undefined {
  const made = loop.made ?? { acts: loop.acts, length: loop.length, ...(loop.grids ? { grids: loop.grids } : {}) };
  const length = loop.length * factor;
  if (length < SHORTEST_LOOP - 1e-9 || length > Math.min(made.length * GROWS, Math.max(LONGEST, made.length)) + 1e-9) return undefined;
  const { acts, grids } = windowOf(made, length);
  return { acts, length, origin: loop.origin, made, ...(grids ? { grids } : {}) };
}

/**
 * Play `loop` in place of what `play` played, at `now` on the shared clock:
 * where the clock says it is, from the same origin. What it held is let go
 * (the acts returned), so a hold cut short by halving does not stay down.
 */
export function reshape(play: LoopPlay, loop: Loop, now: number): Act[] {
  const released = letGo(play);
  play.loop = loop;
  play.position = wrap(now - loop.origin, loop.length);
  return released;
}

/**
 * A roll of `play`: the next `length` beats of what it plays from where it is,
 * over and over, starting at `now` on the shared clock (DJ software's loop
 * roll). A hold still down at its end is let go there. Played with `reshape`;
 * reshaping back to the loop it rolled lands where the loop would have been
 * all along (slip), since the loop's origin never moved.
 */
export function rollOf(play: LoopPlay, length: number, now: number): Loop {
  const { loop, position } = play;
  const acts: TimedAct[] = [];
  for (let k = 0; k * loop.length < position + length + loop.length; k++) {
    for (const act of loop.acts) {
      const at = act.at + k * loop.length - position;
      if (at >= -1e-9 && at < length - 1e-9) acts.push({ ...act, at: Math.max(0, at) });
    }
  }
  acts.sort((a, b) => a.at - b.at);
  const open = new Map<string, TimedAct>();
  for (const act of acts) {
    const key = keyOf(act.target, act.owner);
    if (act.down) open.set(key, act);
    else open.delete(key);
  }
  for (const act of open.values()) acts.push({ target: act.target, owner: act.owner, down: false, at: length });
  return { acts, length, origin: now };
}

/** A target as a key, whoever acts on it: what a stem is. */
export const targetKey = (target: Target): string => ("entity" in target ? `e\u0000${target.entity}\u0000${target.input}` : `s\u0000${target.source}`);

/** What a loop acts on, each once, in the order first acted on: its stems. */
export function stemsOf(loop: Loop): Target[] {
  const seen = new Map<string, Target>();
  for (const act of (loop.made ?? loop).acts) if (!seen.has(targetKey(act.target))) seen.set(targetKey(act.target), act.target);
  return [...seen.values()];
}

/** XY rates across a pad, slowest to fastest: halving and doubling the speed, with the steps between. */
export const RATES = [0.5, 0.75, 1, 1.5, 2] as const;

/** The rate at `x` across a pad, from 0 (left) to 1 (right), in steps. */
export const rateAt = (x: number): number => RATES[Math.min(RATES.length - 1, Math.max(0, Math.floor(x * RATES.length)))]!;

/** Mute or play one stem of a loop; muting lets go of what it holds there (the acts returned). */
export function silence(play: LoopPlay, target: Target, muted: boolean): Act[] {
  const key = targetKey(target);
  if (!muted) {
    play.silenced.delete(key);
    return [];
  }
  play.silenced.add(key);
  const released: Act[] = [];
  for (const [k, act] of play.held) {
    if (targetKey(act.target) !== key) continue;
    play.held.delete(k);
    released.push({ ...act, down: false });
  }
  return released;
}

/**
 * The acts of a loop's last `span` beats before where it is, each with when
 * it was done on the shared clock (`now` being where it is): what Echo Out
 * echoes. Stems muted are left out.
 */
export function lastActs(play: LoopPlay, span: number, now: number): { act: Act; at: number }[] {
  const { loop, position } = play;
  const out: { act: Act; at: number }[] = [];
  const within = Math.min(span, loop.length);
  for (const k of [1, 0]) {
    for (const act of loop.acts) {
      const ago = position + k * loop.length - act.at;
      if (ago > 0 && ago <= within + 1e-9 && !play.silenced.has(targetKey(act.target))) out.push({ act: as(play, act, levelOf(play)), at: now - ago });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * An act as it is done while Play fades out, at `level` (1, in Play; 0, gone):
 * what loops and effects start is that much softer, and at 0 a loop starts
 * nothing. A stop is always done, so nothing stays down; and what the person
 * does by hand is left alone.
 */
export function asPlayFades(act: Act, level: number): Act | undefined {
  if (level >= 1 || !act.down || !(isLoopOwner(act.owner) || act.effect === true)) return act;
  if (level > 0) return { ...act, value: (act.value ?? 1) * level };
  return isLoopOwner(act.owner) ? undefined : act;
}

/** Let go of everything a loop holds: for muting it, or removing it. */
export function letGo(play: LoopPlay): Act[] {
  const acts = [...play.held.values()].map((act) => ({ ...act, down: false }));
  play.held.clear();
  return acts;
}

/** Where a recording's acts fall, as marks for a ring: each start, with its stop if it has one, as fractions of `length`. */
export function marksOf(acts: readonly TimedAct[], length: number): { target: Target; from: number; to?: number }[] {
  const marks: { target: Target; from: number; to?: number }[] = [];
  const open = new Map<string, { target: Target; from: number; to?: number }>();
  const f = (at: number) => (length > 0 ? Math.min(at / length, 1) : 0);
  for (const act of acts) {
    const key = keyOf(act.target, act.owner);
    // Given again while down is a change of strength, not a new mark; a sound has no stop, so each start is its own.
    if (act.down && "entity" in act.target && open.has(key)) continue;
    if (act.down) {
      const mark = { target: act.target, from: f(act.at) };
      marks.push(mark);
      open.set(key, mark);
    } else {
      const mark = open.get(key);
      if (mark !== undefined) mark.to = f(act.at);
      open.delete(key);
    }
  }
  return marks;
}
