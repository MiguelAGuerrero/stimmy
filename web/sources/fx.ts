// Effects on acts, live and looped (docs/loops-plan.md, "The next stage";
// mockup docs/mockups/dj.html): what the FX row does to what the person does
// and to what the loops play, on the loops' shared clock (in beats). Since
// step 154 each is a generator (./generate.ts), so they are made, drawn and
// tested one way (docs/generators-research.md):
//
//   echo   each act heard comes again ECHO_GAP later, ECHO_FEEDBACK as strong,
//          until it is too weak to hear: a hold echoes as a hold, its stop
//          the same gap after its start's echo (`echoGenerator`)
//   roll   a hold started while rolling repeats every `roll` beats (on for
//          half of each) until it is let go; a source started repeats until
//          the roll ends (`rollGenerator`). Loops roll on their own (`rollOf`
//          in ./loop.ts: a Beat Repeat of what plays, not a note repeat)
//   echo out  a stopped loop's last acts, once a beat, weaker each time
//
// What an effect makes is marked `effect`: never heard again by an effect,
// and never recorded by a loop. A loop records what the person did; played
// back, the effects act on it again if they are still on.
//
// State in, acts out; the caller applies them. `due` asks each generator what
// it makes since the last time it was asked.

import { isLoopOwner, type Act, type Target } from "../acts.ts";
import { echoGenerator, generate, makesAfter, offAt, rollGenerator, ECHO_FEEDBACK, ECHO_GAP, ECHOES, ROLL, type Heard, type Made, type Note } from "./generate.ts";

export { ECHO_FEEDBACK, ECHO_GAP, ECHOES, ROLL };

/**
 * How the `k`th echo sounds (1 the first): each further one sends more of
 * itself to the reverb (`wet`, 0 to 1) and loses more of its top (`cutoff`, a
 * low-pass in hertz), as a tape echo does, so the echoes melt into a tail
 * rather than stab again at full brightness.
 */
export function echoColour(k: number): { wet: number; cutoff: number } {
  if (k <= 0) return { wet: 0, cutoff: ECHO_BRIGHT };
  return { wet: Math.min(ECHO_WET_MAX, ECHO_WET + ECHO_WET_STEP * (k - 1)), cutoff: ECHO_CUTOFF * Math.pow(ECHO_DARKEN, k - 1) };
}
/** The first echo's send to the reverb, what each further one adds, and the most. */
export const ECHO_WET = 0.35;
export const ECHO_WET_STEP = 0.12;
export const ECHO_WET_MAX = 0.85;
/** The first echo's low-pass, and how much lower each further one is. */
export const ECHO_CUTOFF = 9000;
export const ECHO_DARKEN = 0.7;
/** Not filtered at all. */
const ECHO_BRIGHT = 22050;
/** Beats between the echoes of Echo Out: a loop stopped softly. */
export const ECHO_OUT_GAP = 1;

const ECHO = echoGenerator();
const ECHO_OUT = echoGenerator(ECHO_OUT_GAP);

/** A note rolling, and what it was given last (its target, owner and strength). */
interface Rolling extends Note {
  readonly act: Act;
}

export interface Fx {
  echo: boolean;
  /** Rolling, at this length in beats; undefined, not. */
  roll: number | undefined;
  /** What Echo has heard and still echoes. */
  readonly echoed: Heard[];
  /** What Echo Out was given and still echoes. */
  readonly out: Heard[];
  /** What rolls, by target and owner. */
  readonly rolling: Map<string, Rolling>;
  /** Holds whose starts were echoed, by target and owner: their stops echo too, even once echo is off. */
  readonly echoing: Set<string>;
  /** Up to where on the shared clock the generators have been asked. */
  asked: number;
  /** Echo only what this lets through (the pad's zones touched with Echo held); missing, everything. */
  echoOnly?: (target: Target) => boolean;
  /** Roll only what this lets through; missing, everything. */
  rollOnly?: (target: Target) => boolean;
}

export function createFx(): Fx {
  return { echo: false, roll: undefined, echoed: [], out: [], rolling: new Map(), echoing: new Set(), asked: -Infinity };
}

const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

/** Hear an act just done at `now`: echo it, and roll it, as the effects are. */
export function hear(fx: Fx, act: Act, now: number): void {
  if (act.effect === true) return;
  const key = keyOf(act.target, act.owner);
  const hold = "entity" in act.target;
  // A source's stop is not echoed: it would stop the echoes of its start.
  const echoOn = fx.echo && (fx.echoOnly?.(act.target) ?? true);
  const echoes = act.down ? echoOn : hold && fx.echoing.has(key);
  if (hold) {
    if (act.down && echoOn) fx.echoing.add(key);
    else if (!act.down) fx.echoing.delete(key);
  }
  if (echoes) fx.echoed.push({ act, at: now });
  // Loops roll on their own; only what the person does now repeats here.
  if (fx.roll !== undefined && !isLoopOwner(act.owner) && (fx.rollOnly?.(act.target) ?? true)) {
    const note = fx.rolling.get(key);
    const value = act.value ?? 1;
    // Given again while down is a change of strength: kept for the next repeat, in the same time.
    if (act.down && note !== undefined && hold) fx.rolling.set(key, { ...note, act, values: [...note.values, { at: now, value }] });
    // A sound started again starts its repeats again from here.
    else if (act.down) fx.rolling.set(key, { target: act.target, owner: act.owner, start: now, values: [{ at: now, value }], act });
    else if (hold) fx.rolling.delete(key);
  }
}

/** The acts due by `now`, with when each was due: echoes come, and repeats turn off and on. */
export function dueTimed(fx: Fx, now: number): Made[] {
  const from = fx.asked;
  fx.asked = now;
  const echoes = [...generate(ECHO, { heard: fx.echoed }, from, now), ...generate(ECHO_OUT, { heard: fx.out }, from, now)].sort((a, b) => a.at - b.at);
  const made: Made[] = [...echoes];
  if (fx.roll !== undefined) {
    const roll = rollGenerator(fx.roll);
    for (const note of fx.rolling.values()) {
      for (const m of generate(roll, { notes: [note] }, from, now)) {
        // What a repeat gives is what the person gave last; a sound repeats by starting again.
        const { act } = note;
        made.push({ at: m.at, act: { ...act, down: m.act.down, effect: true } });
      }
    }
  }
  // What can make nothing more is forgotten.
  prune(fx.echoed, ECHO, now);
  prune(fx.out, ECHO_OUT, now);
  return made;
}

/** The acts due by `now`. */
export const due = (fx: Fx, now: number): Act[] => dueTimed(fx, now).map((m) => m.act);

const prune = (heard: Heard[], gen: ReturnType<typeof echoGenerator>, now: number) => {
  for (let i = heard.length - 1; i >= 0; i--) if (!makesAfter(gen, heard[i]!, now)) heard.splice(i, 1);
};

/**
 * Roll at `length` beats, or stop rolling (undefined). Stopping hands each
 * hold still repeating back to the finger: held down again if it was let go
 * by the roll, so what the person holds is still held.
 */
export function setRoll(fx: Fx, length: number | undefined): Act[] {
  const was = fx.roll;
  fx.roll = length;
  if (length !== undefined) return [];
  const acts: Act[] = [];
  if (was !== undefined) {
    const roll = rollGenerator(was);
    for (const note of fx.rolling.values()) if ("entity" in note.target && offAt(roll, note, fx.asked)) acts.push({ ...note.act, down: true, effect: true });
  }
  fx.rolling.clear();
  return acts;
}

/**
 * Stop rolling one thing the person did: `target` under `owner` repeats no
 * more. A sound gives no release of its own, so on a zone kept rolling (the
 * pad, step 151) the finger lifting ends its roll.
 */
export function endRepeat(fx: Fx, target: Target, owner: string): void {
  fx.rolling.delete(keyOf(target, owner));
}

/**
 * Echo Out: each of `acts` (done at `at` on the shared clock) comes again
 * every `gap` beats after, ECHO_FEEDBACK weaker each time, until too weak to
 * hear. Stopping a loop becomes a fade, never a cut.
 */
export function echoOut(fx: Fx, acts: readonly { act: Act; at: number }[]): void {
  // A source's stop would stop the echoes of its start.
  // An echo already past where the generators were asked comes at once, as it always did.
  const earliest = fx.asked - ECHO_OUT_GAP + 1e-9;
  for (const { act, at } of acts) if (act.down || "entity" in act.target) fx.out.push({ act, at: Math.max(at, earliest) });
}

/** Whether echoes of acts by owners starting with `prefix` are still to come. */
export const pending = (fx: Fx, prefix: string): boolean =>
  fx.echoed.some((h) => h.act.owner.startsWith(prefix) && makesAfter(ECHO, h, fx.asked)) ||
  fx.out.some((h) => h.act.owner.startsWith(prefix) && makesAfter(ECHO_OUT, h, fx.asked));

/** Whether an act is done now: a hold's change of strength waits while a roll has it let go. */
export function passes(fx: Fx, act: Act): boolean {
  if (act.effect === true || !act.down || !("entity" in act.target) || fx.roll === undefined) return true;
  const note = fx.rolling.get(keyOf(act.target, act.owner));
  return note === undefined || !offAt(rollGenerator(fx.roll), note, fx.asked);
}

/** How many acts the echoes still have to give. */
export const waiting = (fx: Fx): number =>
  [...generate(ECHO, { heard: fx.echoed }, fx.asked, Infinity), ...generate(ECHO_OUT, { heard: fx.out }, fx.asked, Infinity)].length;

/** What repeats under the roll now. */
export const rolling = (fx: Fx): Target[] => [...fx.rolling.values()].map((note) => note.target);

/** Whether effects still have something to do: echoes to come, or something repeating. */
export const busy = (fx: Fx): boolean => waiting(fx) > 0 || fx.rolling.size > 0;
