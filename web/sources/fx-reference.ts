// THE REFERENCE: effects on acts as they were before generators (step 154),
// kept only so test/generate.test.ts can hold web/sources/fx.ts to them, as
// referenceStep holds the compiled engine (step 112). Not used by the app.
//
// Effects on acts, live and looped (docs/loops-plan.md, "The next stage";
// mockup docs/mockups/dj.html): what the FX row does to what the person does
// and to what the loops play, on the loops' shared clock (in beats).
//
//   echo   each act heard comes again ECHO_GAP later, ECHO_FEEDBACK as strong,
//          until it is too weak to hear: a hold echoes as a hold, its stop
//          the same gap after its start's echo
//   roll   a hold started while rolling repeats every `roll` beats (on for
//          half of each) until it is let go; a source started repeats until
//          the roll ends. Loops roll on their own (`rollOf` in ./loop.ts)
//
// What an effect makes is marked `effect`: never heard again by an effect,
// and never recorded by a loop. A loop records what the person did; played
// back, the effects act on it again if they are still on.
//
// Pure: state in, acts out; the caller applies them.

import { isLoopOwner, type Act, type Target } from "../acts.ts";
import { FADED } from "./loop.ts";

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

/** Beats between an act and its echo. */
export const ECHO_GAP = 0.5;
/** How strong each echo is, of the one before. */
export const ECHO_FEEDBACK = 0.55;
/** A roll's length, in beats. */
export const ROLL = 0.25;

/** An act to do at a time on the shared clock. */
interface Scheduled {
  readonly at: number;
  readonly act: Act;
}

/** A hold or source repeating under a roll. */
interface Repeat {
  readonly act: Act;
  /** When the next change is due: a stop (while on) or a start (while off). */
  next: number;
  on: boolean;
}

export interface Fx {
  echo: boolean;
  /** Rolling, at this length in beats; undefined, not. */
  roll: number | undefined;
  /** Echoes still to come, in order of time. */
  readonly queue: Scheduled[];
  /** What repeats under the roll, by target and owner. */
  readonly repeats: Map<string, Repeat>;
  /** Holds whose starts were echoed, by target and owner: their stops echo too, even once echo is off. */
  readonly echoing: Set<string>;
  /** Echo only what this lets through (the pad's zones touched with Echo held); missing, everything. */
  echoOnly?: (target: Target) => boolean;
  /** Roll only what this lets through; missing, everything. */
  rollOnly?: (target: Target) => boolean;
}

export function createFx(): Fx {
  return { echo: false, roll: undefined, queue: [], repeats: new Map(), echoing: new Set() };
}

const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

/** How many echoes an act of strength 1 has before it is too weak to hear. */
export const ECHOES = Math.floor(Math.log(FADED) / Math.log(ECHO_FEEDBACK));

const schedule = (fx: Fx, at: number, act: Act) => {
  let i = fx.queue.length;
  while (i > 0 && fx.queue[i - 1]!.at > at) i--;
  fx.queue.splice(i, 0, { at, act });
};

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
  if (echoes) {
    const value = act.value ?? 1;
    for (let k = 1; k <= ECHOES; k++) {
      const strength = value * Math.pow(ECHO_FEEDBACK, k);
      if (act.down && strength < FADED) break;
      schedule(fx, now + k * ECHO_GAP, {
        target: act.target,
        down: act.down,
        owner: `${act.owner} echo ${k}`,
        effect: true,
        echo: k,
        ...(act.down ? { value: strength } : {}),
      });
    }
  }
  // Loops roll on their own; only what the person does now repeats here.
  if (fx.roll !== undefined && !isLoopOwner(act.owner) && (fx.rollOnly?.(act.target) ?? true)) {
    const repeat = fx.repeats.get(key);
    // Given again while down is a change of strength: kept for the next repeat, in the same time.
    if (act.down && repeat !== undefined && hold) fx.repeats.set(key, { ...repeat, act });
    else if (act.down) fx.repeats.set(key, { act, next: now + fx.roll / 2, on: true });
    else if (hold) fx.repeats.delete(key);
  }
}

/** The acts due by `now`: echoes come, and repeats turn off and on. */
export function due(fx: Fx, now: number): Act[] {
  const acts: Act[] = [];
  while (fx.queue.length > 0 && fx.queue[0]!.at <= now) acts.push(fx.queue.shift()!.act);
  const roll = fx.roll;
  if (roll !== undefined) {
    for (const repeat of fx.repeats.values()) {
      // A step is far shorter than a roll: one change a step is enough.
      if (repeat.next > now) continue;
      repeat.on = !repeat.on;
      repeat.next += roll / 2;
      // A source repeats by starting again; it has no stop of its own to give.
      if (!("entity" in repeat.act.target) && !repeat.on) continue;
      acts.push({ ...repeat.act, down: repeat.on, effect: true });
    }
  }
  return acts;
}

/**
 * Roll at `length` beats, or stop rolling (undefined). Stopping hands each
 * hold still repeating back to the finger: held down again if it was let go
 * by the roll, so what the person holds is still held.
 */
export function setRoll(fx: Fx, length: number | undefined): Act[] {
  fx.roll = length;
  if (length !== undefined) return [];
  const acts: Act[] = [];
  for (const repeat of fx.repeats.values()) if ("entity" in repeat.act.target && !repeat.on) acts.push({ ...repeat.act, down: true, effect: true });
  fx.repeats.clear();
  return acts;
}

/**
 * Stop rolling one thing the person did: `target` under `owner` repeats no
 * more. A sound gives no release of its own, so on a zone kept rolling (the
 * pad, step 151) the finger lifting ends its roll.
 */
export function endRepeat(fx: Fx, target: Target, owner: string): void {
  fx.repeats.delete(keyOf(target, owner));
}

/** Beats between the echoes of Echo Out: a loop stopped softly. */
export const ECHO_OUT_GAP = 1;

/**
 * Echo Out: each of `acts` (done at `at` on the shared clock) comes again
 * every `gap` beats after, ECHO_FEEDBACK weaker each time, until too weak to
 * hear. Stopping a loop becomes a fade, never a cut.
 */
export function echoOut(fx: Fx, acts: readonly { act: Act; at: number }[], gap = ECHO_OUT_GAP): void {
  for (const { act, at } of acts) {
    // A source's stop would stop the echoes of its start.
    if (!act.down && !("entity" in act.target)) continue;
    for (let k = 1; k <= ECHOES; k++) {
      const strength = (act.value ?? 1) * Math.pow(ECHO_FEEDBACK, k);
      if (act.down && strength < FADED) break;
      schedule(fx, at + k * gap, { target: act.target, down: act.down, owner: `${act.owner} echo ${k}`, effect: true, echo: k, ...(act.down ? { value: strength } : {}) });
    }
  }
}

/** Whether echoes of acts by owners starting with `prefix` are still to come. */
export const pending = (fx: Fx, prefix: string): boolean => fx.queue.some((s) => s.act.owner.startsWith(prefix));

/** Whether an act is done now: a hold's change of strength waits while a roll has it let go. */
export function passes(fx: Fx, act: Act): boolean {
  if (act.effect === true || !act.down || !("entity" in act.target)) return true;
  const repeat = fx.repeats.get(keyOf(act.target, act.owner));
  return repeat === undefined || repeat.on;
}

/** Whether effects still have something to do: echoes to come, or something repeating. */
export const busy = (fx: Fx): boolean => fx.queue.length > 0 || fx.repeats.size > 0;
