// A scene's beat: one time for everything in it (docs/beat-plan.md). A voice
// plays its tune by it, a shape moves on every beat or every fourth, and a tap
// is early, late or on it. Counted here, step by step, so what is seen, what
// is heard and what is judged all go by the same count.
//
// How it is told is data, as every input is: an input whose definition has a
// `beat` is given by the scene itself, to all that listen:
//
//   { every: 1 }                 on each beat; "bar": each bar's first
//   { tells: "off", of: "hit" }  how far the last of another input was from its
//                                beat: -1 half a beat early, 0 on it, 1 half late;
//                                with `per: 4`, from its quarter of one
//   { tells: "on", of: "hit" }   how well it was on it, 1 to 0, as it lands
//   { tells: "missed", of: "hit" }  a beat that passed with none on it, while they are being played
//   { tells: "set" }             as four of `setBy` have set it
//
// And how many have gone by, whole and part, is given as BEATS: a formula's
// `beat`. How far now is from a beat is given too, as OFF_NOW: what a tap keeps as
// it lands, its own on each thing (docs/judging-plan.md). A scene that says nothing of its beat has one all the same, of a second.

import { type InputDefinitions, type Signal } from "./inputs.ts";

/** What a scene says of its beat. */
export interface BeatDefinition {
  /** Beats a minute. */
  readonly bpm: number;
  /** Beats in a bar: 4 if absent. */
  readonly bar?: number;
  /** An input that sets it: four of it, evenly, and the beat goes on from them, at their pace. */
  readonly setBy?: string;
  /** An input that begins a bar: as it lands, now is a bar's first beat, at the pace there is. */
  readonly barBy?: string;
  /** An input it leans to: a tenth of how far off its nearest step it lands, and a little of its pace, as a band goes with whoever leads. */
  readonly leansTo?: string;
  /** How far off a beat is still on it, as a share of the half beat there is on either side: 0.6 if absent. */
  readonly room?: number;
}

/** What an input tells of the beat. */
export type BeatInput =
  | { readonly every: number | "bar" }
  | { readonly tells: "set" }
  | { readonly tells: "off" | "on" | "missed"; readonly of: string; /** Of what: the nearest of so many a beat, 1 if absent. */ readonly per?: number };

/** The input that says how many beats have gone by: no scene defines it, and nothing offers to link it. */
export const BEATS = "beats gone by";
/** And the one that says how far off now is from the nearest beat, as it is heard: -1 as early as is still on it, 0 on it, 1 as late, or further. */
export const OFF_NOW = "how far off now";

/** The beat as it runs. */
export interface Beat {
  /** Beats gone by. Whoever keeps better time than frames do (the sound's clock) may put it right between steps. */
  at: number;
  /** Beats told of so far: each once, though it be put back a little. */
  upTo: number;
  /** How many times it was set by what may set it: another beat, not the same put right. */
  sets: number;
  /** Seconds a beat lasts. */
  period: number;
  readonly bar: number;
  readonly setBy?: string;
  readonly barBy?: string;
  readonly leansTo?: string;
  /** Seconds between what is counted here and what is heard and touched: a tap is judged by the beat it was heard with. */
  late: number;
  /** Whose each input that is judged was a step ago, and how far off its last was. */
  readonly was: Record<string, readonly string[]>;
  readonly off: Record<string, number>;
  /** How much of half a beat is on it. */
  readonly room: number;
  /** What each input that tells of a miss knows of the beats that passed. */
  readonly passed: Record<string, Passed>;
  /** When the last few that may set it came, in seconds. */
  taps: number[];
  /** Seconds it has run. */
  time: number;
}

/** The last beat that can no longer be answered, the last that was, when the last tap came, in seconds, and which setting of the beat they are counted by. */
interface Passed {
  closed: number;
  answered: number;
  landed: number;
  sets: number;
}

export const LEAST_BPM = 30;
export const MOST_BPM = 200;
const BAR = 4;
/** Taps that set it, how alike the gaps between them must be, and the shortest and longest gap, in seconds. */
const TAPS = 4;
const ALIKE = 0.18;
const [SHORTEST, LONGEST] = [60 / MOST_BPM, 1.6];
/** Within this share of a pace there is, or of twice or half it, and this near a beat, four evenly play along with it. */
const [ALONG, NEAR] = [0.12, 0.35];
/** Off by this share of half a beat, a tap is not on it at all, where the scene does not say. */
const ROOM = 0.6;
/** What a step is, of a beat, how much of how far off it one is leaned to, and how much of that the pace is. */
const [STEP, LEANS, PACES] = [1 / 4, 0.1, 0.005];

export const periodOf = (bpm: number): number => 60 / Math.min(MOST_BPM, Math.max(LEAST_BPM, bpm));

export function createBeat(definition: BeatDefinition | undefined): Beat {
  if (definition !== undefined && !Number.isFinite(definition.bpm)) throw new Error(`the scene's beat has ${definition.bpm} beats a minute`);
  const bar = definition?.bar ?? BAR;
  if (!Number.isInteger(bar) || bar < 1) throw new Error(`the scene's beat has ${bar} beats in a bar`);
  const room = definition?.room ?? ROOM;
  if (!(room > 0 && room <= 1)) throw new Error(`the scene's beat has room for ${room} of half a beat`);
  return { at: 0, upTo: 0, sets: 0, period: definition === undefined ? 1 : periodOf(definition.bpm), bar, ...(definition?.setBy === undefined ? {} : { setBy: definition.setBy }), ...(definition?.barBy === undefined ? {} : { barBy: definition.barBy }), ...(definition?.leansTo === undefined ? {} : { leansTo: definition.leansTo }), late: 0, was: {}, off: {}, room, passed: {}, taps: [], time: 0 };
}

/** How far `at` is from its nearest beat, -1 (half a beat before one) to 1. */
export const offBeat = (at: number): number => 2 * (at - Math.round(at));

/** What OFF_NOW is, now. */
export const offNow = (beat: Beat): number => Math.min(1, Math.max(-1, offBeat(beat.at - beat.late / beat.period) / beat.room));

const NOBODY: readonly string[] = [];
/**
 * Whose `input` is on, of `signals`, `before` being whose was: a finger that
 * lands while another is down is a landing too, once what it is on hears it
 * (`Signal.aside`); and one set aside after that has not lifted.
 */
function whose(signals: readonly Signal[], input: string, before: readonly string[]): readonly string[] {
  let on = NOBODY;
  for (const { input: its, value, by = "", to, aside } of signals) {
    if (its !== input || !(value > 0)) continue;
    if (aside === undefined || before.includes(by) || to === undefined || !to.every((name) => aside.includes(name))) on = [...on, by];
  }
  return on;
}

/** The gap `taps` keep, if they are as many as set a beat and even. */
function evenGap(taps: readonly number[]): number | undefined {
  if (taps.length < TAPS) return undefined;
  const last = taps.slice(-TAPS);
  const gap = (last[TAPS - 1]! - last[0]!) / (TAPS - 1);
  if (gap < SHORTEST || gap > LONGEST) return undefined;
  return last.every((tap, i) => i === 0 || Math.abs(tap - last[i - 1]! - gap) <= ALIKE * gap) ? gap : undefined;
}

/** Four came evenly, `gap` seconds apart, the last of them now. */
function setTo(beat: Beat, gap: number): void {
  const late = beat.late / beat.period;
  // As fast as it goes, or twice or half, and on it: they play along, and it leans to them.
  const share = 2 ** Math.round(Math.log2(gap / beat.period));
  const heard = beat.at - late;
  const nearest = Math.round(heard / share) * share;
  if (share >= 0.5 && share <= 2 && Math.abs(gap / share / beat.period - 1) < ALONG && Math.abs(heard - nearest) < NEAR * Math.min(1, share)) {
    beat.period = gap / share;
    beat.at = nearest + beat.late / beat.period;
    return;
  }
  // Else they are a bar's first four, or its last: what follows them begins one.
  beat.period = gap;
  const last = beat.bar - 1;
  beat.at = Math.max(last, Math.round((heard - last) / beat.bar) * beat.bar + last) + beat.late / gap;
}

/**
 * Whether a beat has just passed with nothing on it, `heard` being how many
 * have gone by and `landed` whether one lands now: each answers only the beat
 * it is on. Only while they are being played, up to a bar after the last, so
 * a scene left alone is never told it missed.
 */
function misses(beat: Beat, input: string, heard: number, landed: boolean): boolean {
  const closed = Math.floor(heard - beat.room / 2);
  const passed = (beat.passed[input] ??= { closed, answered: Number.NaN, landed: -Infinity, sets: beat.sets });
  // Set anew, or gone back: counted from here, and what set it is on it.
  if (passed.sets !== beat.sets || closed < passed.closed - 1) {
    passed.sets = beat.sets;
    passed.closed = closed;
    passed.answered = Math.round(heard);
  }
  if (landed) {
    passed.landed = beat.time;
    if (Math.abs(offBeat(heard)) < beat.room) passed.answered = Math.round(heard);
  }
  if (closed <= passed.closed) return false;
  passed.closed = closed;
  return passed.answered !== closed && beat.time - passed.landed <= beat.bar * beat.period;
}

/**
 * Go on by `dt` seconds, with what `signals` brings, and give what the inputs
 * in `inputs` tell of it. What sets it or begins a bar may be `given` by a
 * route too, a step after what gave it.
 */
export function stepBeat(beat: Beat, inputs: InputDefinitions, signals: readonly Signal[], dt: number, given: readonly Signal[] = []): Signal[] {
  const opens = beat.time === 0;
  beat.at += dt / beat.period;
  beat.time += dt;
  let set = false;
  // As one lands, not for as long as it is on.
  const lands = new Map<string, boolean>();
  const landing = (input: string, among: readonly Signal[] = signals): boolean => {
    let it = lands.get(input);
    if (it === undefined) {
      const before = beat.was[input] ?? NOBODY;
      const now = whose(among, input, before);
      it = now.some((by) => !before.includes(by));
      beat.was[input] = now;
      lands.set(input, it);
    }
    return it;
  };
  const all = given.length === 0 ? signals : [...signals, ...given];
  if (beat.barBy !== undefined && landing(beat.barBy, all)) {
    beat.at = (Math.floor(beat.at / beat.bar) + 1) * beat.bar;
    beat.taps = [];
    beat.sets++;
  }
  if (beat.setBy !== undefined && landing(beat.setBy, all)) {
    beat.taps = [...beat.taps, beat.time].slice(-TAPS);
    const gap = evenGap(beat.taps);
    if (gap !== undefined) {
      setTo(beat, gap);
      // Four more, before it is set again.
      beat.taps = [];
      beat.sets++;
      set = true;
    }
  }
  if (beat.leansTo !== undefined && landing(beat.leansTo, all)) {
    const heard = beat.at - beat.late / beat.period;
    const off = heard - Math.round(heard / STEP) * STEP;
    beat.at -= LEANS * off;
    // And a little of it is the pace: late again and again, they are slower.
    beat.period = Math.min(60 / LEAST_BPM, Math.max(60 / MOST_BPM, beat.period * (1 + PACES * off)));
  }
  // Gone back further than it is ever put right by: told again from there.
  const before = beat.upTo > beat.at + 0.5 ? beat.at : beat.upTo;
  beat.upTo = Math.max(before, beat.at);
  const heard = beat.at - beat.late / beat.period;
  const out: Signal[] = [{ input: BEATS, value: beat.at }, { input: OFF_NOW, value: offNow(beat) }];
  for (const input in inputs) {
    const tells = inputs[input]!.beat;
    if (tells === undefined) continue;
    if ("every" in tells) {
      const every = tells.every === "bar" ? beat.bar : tells.every;
      if (!(every > 0)) continue;
      if (opens || Math.floor(beat.upTo / every + 1e-9) > Math.floor(before / every + 1e-9)) out.push({ input, value: 1 });
    } else if (tells.tells === "set") {
      if (set) out.push({ input, value: 1 });
    } else if (tells.tells === "missed") {
      if (misses(beat, input, heard * (tells.per ?? 1), landing(tells.of))) out.push({ input, value: 1 });
    } else {
      const landed = landing(tells.of);
      const key = tells.per === undefined ? tells.of : `${tells.of} ${tells.per}`;
      if (landed) beat.off[key] = offBeat(heard * (tells.per ?? 1));
      const off = beat.off[key] ?? 0;
      if (tells.tells === "off") out.push({ input, value: off });
      else if (landed) out.push({ input, value: Math.max(0, 1 - Math.abs(off) / beat.room) });
    }
  }
  return out;
}

