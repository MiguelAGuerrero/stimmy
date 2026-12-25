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
//          the roll ends (`rollGenerator`). Rolled as everything is, loops
//          roll on their own (`rollOf` in ./loop.ts: a Beat Repeat of what
//          plays, not a note repeat)
//   given  what one act is given, by its target and who does it, as
//          generators (`Fx.given`): the stick under the scene gives what the
//          person plays while it is held (web/sources/stick.ts). A loop's hits
//          then repeat too. Any generator that repeats what is held or echoes
//          what was heard will do: Roll and Echo are two settings of one thing
//   echo out  a stopped loop's last acts, once a beat, weaker each time
//
// What an effect makes is marked `effect`: never heard again by an effect,
// and never recorded by a loop. A loop records what the person did; played
// back, the effects act on it again if they are still on.
//
// State in, acts out; the caller applies them. `due` asks each generator what
// it makes since the last time it was asked.

import { isLoopOwner, type Act, type Target } from "../acts.ts";
import { echoGenerator, generate, makesAfter, offAt, rollGenerator, ECHO_FEEDBACK, ECHO_GAP, ECHOES, ROLL, type Generator, type Heard, type Made, type Note } from "./generate.ts";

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
  /** What repeats it. */
  readonly gen: Generator;
}

/** What one act is given: a generator that runs while it is held (a roll), and one that runs after it (an echo). */
export interface Given {
  readonly held?: Generator;
  readonly after?: Generator;
}

/** An act to echo, and how. */
interface Echoed extends Heard {
  readonly gen: Generator;
}

export interface Fx {
  echo: boolean;
  /** Rolling, at this length in beats; undefined, not. */
  roll: number | undefined;
  /** What Echo has heard and still echoes. */
  readonly echoed: Echoed[];
  /** What Echo Out was given and still echoes. */
  readonly out: Heard[];
  /** What rolls, by target and owner. */
  readonly rolling: Map<string, Rolling>;
  /** Holds whose starts were echoed, by target and owner, and how: their stops echo the same way, even once echo is off or changed. */
  readonly echoing: Map<string, Generator>;
  /** Up to where on the shared clock the generators have been asked. */
  asked: number;
  /**
   * What an act is given, by its target and its owner, beside what is on for
   * everything. A roll given here repeats a loop's hits too, each until the
   * next; `retune` after it changes.
   */
  given?: (target: Target, owner: string) => Given | undefined;
  /** What the person holds repeats on the beat's own lines, not from when it was pressed: rolls then fall in with the loops, and with one another. */
  lined?: boolean;
}

export function createFx(): Fx {
  return { echo: false, roll: undefined, echoed: [], out: [], rolling: new Map(), echoing: new Map(), asked: -Infinity };
}

const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

/** What repeats `target` while `owner` holds it, or undefined: it does not roll. */
const heldFor = (fx: Fx, target: Target, owner: string): Generator | undefined =>
  // Rolled as everything is, loops roll on their own (`rollOf` in ./loop.ts); only what the person does repeats here.
  fx.given?.(target, owner)?.held ?? (isLoopOwner(owner) || fx.roll === undefined ? undefined : rollGenerator(fx.roll));

/** Hear an act just done at `now`: echo it, and roll it, as the effects are. */
export function hear(fx: Fx, act: Act, now: number): void {
  if (act.effect === true) return;
  hearEcho(fx, act, now);
  hearRoll(fx, act, now);
}

/** Echo an act done at `now`, if it is to echo: one done before too, whose echoes still to come then come. */
export function hearEcho(fx: Fx, act: Act, now: number): void {
  const key = keyOf(act.target, act.owner);
  const hold = "entity" in act.target;
  // A source's stop is not echoed: it would stop the echoes of its start.
  const on = fx.given?.(act.target, act.owner)?.after ?? (fx.echo ? ECHO : undefined);
  // A hold keeps the echo it started with, so its stop's echoes land with its start's.
  const gen = hold ? (act.down && on === undefined ? undefined : (fx.echoing.get(key) ?? (act.down ? on : undefined))) : act.down ? on : undefined;
  if (hold) {
    if (act.down && gen !== undefined) fx.echoing.set(key, gen);
    else if (!act.down) fx.echoing.delete(key);
  }
  if (gen !== undefined) fx.echoed.push({ act, at: now, gen });
}

/** Roll an act done at `now`, if it is to roll: one done before too, whose repeats then join in on its own time. */
export function hearRoll(fx: Fx, act: Act, now: number): void {
  const key = keyOf(act.target, act.owner);
  const hold = "entity" in act.target;
  const gen = heldFor(fx, act.target, act.owner);
  if (gen !== undefined) {
    const note = fx.rolling.get(key);
    const value = act.value ?? 1;
    // Given again while down is a change of strength: kept for the next repeat, in the same time.
    if (act.down && note !== undefined && hold) fx.rolling.set(key, { ...note, act, values: [...note.values, { at: now, value }] });
    // A sound started again starts its repeats again from here.
    else if (act.down) {
      // A loop's hit rolls until its next, whichever slice of the sound that is.
      if (!hold && isLoopOwner(act.owner)) for (const [k, n] of fx.rolling) if (n.owner === act.owner && soundOf(n.target) === soundOf(act.target)) fx.rolling.delete(k);
      const start = fx.lined === true && !isLoopOwner(act.owner) ? Math.round(now / gen.rate) * gen.rate : now;
      fx.rolling.set(key, { target: act.target, owner: act.owner, start, values: [{ at: start, value }], act, gen });
    }
    else if (hold) fx.rolling.delete(key);
  }
}

/** A source's sound, whichever slice of it: "sound:a" for "sound:a#2". */
const soundOf = (target: Target): string | undefined => ("source" in target ? target.source.split("#")[0] : undefined);

/** The acts due by `now`, with when each was due: echoes come, and repeats turn off and on. */
export function dueTimed(fx: Fx, now: number): Made[] {
  const from = fx.asked;
  fx.asked = now;
  const echoes = [...fx.echoed.flatMap((h) => generate(h.gen, { heard: [h] }, from, now)), ...generate(ECHO_OUT, { heard: fx.out }, from, now)].sort((a, b) => a.at - b.at);
  const made: Made[] = [...echoes];
  for (const note of fx.rolling.values()) {
    for (const m of generate(note.gen, { notes: [note] }, from, now)) {
      // What a repeat gives is what the person gave last; a sound repeats by starting again.
      const { act } = note;
      made.push({ at: m.at, act: { ...act, down: m.act.down, effect: true } });
    }
  }
  // What can make nothing more is forgotten.
  prune(fx.echoed, (h) => h.gen, now);
  prune(fx.out, () => ECHO_OUT, now);
  return made;
}

/** The acts due by `now`. */
export const due = (fx: Fx, now: number): Act[] => dueTimed(fx, now).map((m) => m.act);

const prune = <H extends Heard>(heard: H[], gen: (h: H) => Generator, now: number) => {
  for (let i = heard.length - 1; i >= 0; i--) if (!makesAfter(gen(heard[i]!), heard[i]!, now)) heard.splice(i, 1);
};

/**
 * Roll at `length` beats, or stop rolling (undefined). Stopping hands each
 * hold still repeating back to the finger: held down again if it was let go
 * by the roll, so what the person holds is still held.
 */
export function setRoll(fx: Fx, length: number | undefined): Act[] {
  fx.roll = length;
  return retune(fx);
}

/**
 * What things are given has changed: what repeats goes on at its new length,
 * and what rolls no more is handed back as `setRoll` does (the acts returned).
 */
export function retune(fx: Fx): Act[] {
  const acts: Act[] = [];
  for (const [key, note] of [...fx.rolling]) {
    const gen = heldFor(fx, note.target, note.owner);
    if (gen === undefined) {
      if ("entity" in note.target && offAt(note.gen, note, fx.asked)) acts.push({ ...note.act, down: true, effect: true });
      fx.rolling.delete(key);
    } else if (gen !== note.gen) fx.rolling.set(key, { ...note, gen });
  }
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

/** Stop rolling everything done by owners starting with `prefix`: a loop muted or taken away. */
export function endRepeats(fx: Fx, prefix: string): void {
  for (const [key, note] of [...fx.rolling]) if (note.owner.startsWith(prefix)) fx.rolling.delete(key);
}

/**
 * The clock changed at `now`: a beat `factor` times as long, moved by `shift`
 * beats. What is still to come keeps its place in time.
 */
export function moveClock(fx: Fx, now: number, factor: number, shift: number): void {
  const to = (t: number) => now - (now - t) / factor + shift;
  fx.asked = to(fx.asked);
  for (const list of [fx.echoed, fx.out] as { at: number }[][]) list.forEach((it, i) => (list[i] = { ...it, at: to(it.at) }));
  for (const [key, note] of fx.rolling) fx.rolling.set(key, { ...note, start: to(note.start), values: note.values.map((v) => ({ ...v, at: to(v.at) })) });
}

/** The echoes still to come of sounds `match` picks are not made. A hold's always are: its stop's echo must follow its start's. */
export function forgetEchoes(fx: Fx, match: (target: Target) => boolean): void {
  for (let i = fx.echoed.length - 1; i >= 0; i--) if ("source" in fx.echoed[i]!.act.target && match(fx.echoed[i]!.act.target)) fx.echoed.splice(i, 1);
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
  fx.echoed.some((h) => h.act.owner.startsWith(prefix) && makesAfter(h.gen, h, fx.asked)) ||
  fx.out.some((h) => h.act.owner.startsWith(prefix) && makesAfter(ECHO_OUT, h, fx.asked));

/** Whether an act is done now: a hold's change of strength waits while a roll has it let go. */
export function passes(fx: Fx, act: Act): boolean {
  if (act.effect === true || !act.down || !("entity" in act.target)) return true;
  const note = fx.rolling.get(keyOf(act.target, act.owner));
  return note === undefined || !offAt(note.gen, note, fx.asked);
}

/** How many acts the echoes still have to give. */
export const waiting = (fx: Fx): number =>
  [...fx.echoed.flatMap((h) => generate(h.gen, { heard: [h] }, fx.asked, Infinity)), ...generate(ECHO_OUT, { heard: fx.out }, fx.asked, Infinity)].length;

/** What repeats under the roll now. */
export const rolling = (fx: Fx): Target[] => [...fx.rolling.values()].map((note) => note.target);

/** Whether effects still have something to do: echoes to come, or something repeating. */
export const busy = (fx: Fx): boolean => waiting(fx) > 0 || fx.rolling.size > 0;
