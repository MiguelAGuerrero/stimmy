// What was played, remembered on the scene's beat (docs/bar-memory-plan.md). A
// thing's memory of its taps (src/library/expressions) knows seconds; this
// knows steps, so a rhythm can be told from taps that are only many.
//
// There is one memory, the scene's: each thing that landed, with when, where,
// what it was on and what it sounded like (`Struck`). A shape's own is the part
// of it that reached that shape, so the two never say different things.
//
// It is read as inputs, as the beat is: one whose definition has a `bar` is
// given by the scene itself, to each entity that listens. So a link, a formula
// and an arrow between states read a rhythm as they read a tap.
//
//   { tells: "like", of: "hit" }    how like the bar before this one is, 0 to 1,
//                                   less what as many taps anywhere would be
//   { tells: "busy", ... }          how many of its steps are struck, of all
//   { tells: "off", ... }           how many of its beats are jumped over: nothing
//                                   on them, and something just before
//   { tells: "rising", ... }        busier than the bar before, over 0.5, or less
//   { tells: "whole", ... }         a bar has been heard to its end: a moment
//   { tells: "loud", ... }          what the last to land was like; and "high", "rough"
//   { tells: "highs", ... }         how high each step of the bar was, in one number (`stepOf`)
//
// with `whose: "scene"` for all that landed anywhere, else what reached the
// entity that listens. A bar is the last as many steps as a bar has, wherever
// it is in it: the answer moves on with every step rather than once a bar.

import type { Beat } from "./beat.ts";
import { reaches, type InputDefinitions, type Signal, type SoundHeard } from "./inputs.ts";

/** What an input tells of the bar that was played. */
export interface BarInput {
  readonly tells: "like" | "busy" | "off" | "rising" | "whole" | "loud" | "high" | "rough" | "highs";
  /** The input whose landings are remembered. */
  readonly of: string;
  /** All that landed in the scene, rather than what reached the entity that listens. */
  readonly whose?: "scene";
}

/** Something that landed, as it is remembered. */
export interface Struck {
  readonly input: string;
  /** How strong it was, 0 to 1. */
  readonly value: number;
  /** Seconds the beat had run as it was heard, and which step of the beat it is on: counted again if the beat is set. */
  readonly time: number;
  readonly step: number;
  /** What plays it: a sound's name, else what it was on. The same again is the same thing. */
  readonly what: string;
  /** Whom it reached, as its signal said. */
  readonly signal: Signal;
  /** What it was like. A finger's is by where in the scene it landed: up is high, right is rough. */
  readonly loud: number;
  readonly high: number;
  readonly rough: number;
}

/** What the scene remembers. */
export interface Bars {
  landed: Struck[];
  /** The step being heard. */
  step: number;
  /** How many times the beat had been set, when last looked at. */
  sets: number;
  /** Whose each remembered input is on. */
  on: Record<string, readonly string[]>;
  /** Told so far, by entity ("" the scene) and by input, until something lands or the step goes by. */
  told: Map<string, BarTold>;
}

/** Steps in a beat. */
export const PER_BEAT = 4;
/** How far from the scene's middle a finger is as high, or as rough, as there is. */
const FAR = 270;
/** The same beat on another thing is this much as like. */
const ANOTHER = 0.5;
/** As many levels as a step of `highs` has, 0 for nothing there. */
const LEVELS = 8;
/** The most that is remembered, whatever is played. */
const MOST = 256;

export const createBars = (): Bars => ({ landed: [], step: 0, sets: 0, on: {}, told: new Map() });

const within = (v: number): number => Math.min(1, Math.max(0, v));
/** The bar the last few steps make: how each step of it, and of the one before, was struck. */
interface BarTold {
  readonly like: number;
  readonly busy: number;
  readonly off: number;
  readonly rising: number;
  readonly highs: number;
  readonly loud: number;
  readonly high: number;
  readonly rough: number;
}

/** How high step `at` of a bar given as `highs` was: 0 if nothing landed on it, else 1 (low) to 7. */
export const stepOf = (highs: string, at: string): string => `(floor(${highs} / ${LEVELS} ^ (${at})) % ${LEVELS})`;

/** What `landed` makes of the `steps` whole steps before `now`. */
export function tellBar(landed: readonly Struck[], now: number, steps: number): BarTold {
  /** What struck the step `at`, as far back as a beat before both bars. */
  const struck = new Map<number, Set<string>>();
  for (const { step, what } of landed) struck.set(step, (struck.get(step) ?? new Set()).add(what));
  let [n, before, same, jumped] = [0, 0, 0, 0];
  for (let at = now - steps; at < now; at++) {
    const here = struck.get(at);
    const there = struck.get(at - steps);
    if (there !== undefined) before++;
    if (here !== undefined) {
      n++;
      if (there !== undefined) same += [...here].some((what) => there.has(what)) ? 1 : ANOTHER;
    } else if (at % PER_BEAT === 0) for (let back = 1; back < PER_BEAT; back++) if (struck.has(at - back)) {
      jumped++;
      break;
    }
  }
  // As many, anywhere, would share this much of it by chance; every step struck is like any other so.
  const all = n + before;
  const chance = all === 0 ? 0 : (2 * n * before) / steps / all;
  const like = n < 2 ? 0 : within(((2 * same) / all - chance) / (1.02 - chance));
  // Until something lands on the step being heard, or it has gone by, it is as the last bar had it. A number holds sixteen steps and no more.
  const shown = new Map<number, Struck>();
  for (const one of landed) {
    if (one.step < now - steps || one.step > now) continue;
    const at = ((one.step % steps) + steps) % steps;
    const its = shown.get(at);
    if (its === undefined || one.step > its.step || (one.step === its.step && one.loud > its.loud)) shown.set(at, one);
  }
  let highs = 0;
  for (const [at, { high }] of shown) if (at < 16) highs += (1 + Math.round(high * (LEVELS - 2))) * LEVELS ** at;
  const last = landed.at(-1);
  return { like, busy: n / steps, off: (jumped * PER_BEAT) / steps, rising: within(0.5 + (n - before) / 8), highs, loud: last?.loud ?? 0, high: last?.high ?? 0.5, rough: last?.rough ?? 0.5 };
}

/** The inputs of `inputs` that tell of a bar, read once for a scene's. */
const asked = new WeakMap<InputDefinitions, readonly (readonly [string, BarInput])[]>();
const askedOf = (inputs: InputDefinitions) => {
  let its = asked.get(inputs);
  if (its === undefined) asked.set(inputs, (its = Object.entries(inputs).flatMap(([input, { bar }]) => (bar === undefined ? [] : [[input, bar] as const]))));
  return its;
};
/** Those an entity that hears `hears` listens to. */
const listens = new WeakMap<readonly string[], { readonly of: InputDefinitions; readonly its: readonly (readonly [string, BarInput])[] }>();
function listensTo(inputs: InputDefinitions, hears: readonly string[]) {
  let kept = listens.get(hears);
  if (kept?.of !== inputs) listens.set(hears, (kept = { of: inputs, its: askedOf(inputs).filter(([input]) => hears.includes(input)) }));
  return kept!.its;
}

/** What the memory needs to know of the scene. */
interface Around {
  readonly inputs: InputDefinitions;
  readonly beat: Beat;
  readonly bars: Bars;
  readonly entities: Readonly<Record<string, { readonly hears: readonly string[] }>>;
  readonly placed: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
}
/** Whether anything in it listens to a bar: nothing is remembered where nobody does. */
export function remembersBars({ inputs, entities }: Pick<Around, "inputs" | "entities">): boolean {
  if (askedOf(inputs).length === 0) return false;
  for (const name in entities) if (listensTo(inputs, entities[name]!.hears).length > 0) return true;
  return false;
}

/** `signal` as it is remembered, landing at `time`, on `step`. */
function remembered({ placed }: Around, signal: Signal, time: number, step: number): Struck {
  const { input, value, to = [], place, sound } = signal;
  const on = to.length > 0 && Object.hasOwn(placed, to[0]!) ? placed[to[0]!]! : { x: 0, y: 0 };
  const at = place === undefined ? undefined : { x: on.x + place.x, y: on.y + place.y };
  const { loud, high, rough } = sound ?? { loud: value, high: at === undefined ? 0.5 : within(0.5 - at.y / 2 / FAR), rough: at === undefined ? 0.5 : within(0.5 + at.x / 2 / FAR) };
  return { input, value, time, step, what: sound?.of ?? to[0] ?? "", signal, loud, high, rough };
}

/**
 * Remember what lands among `signals`, on the beat as it now is, and give each
 * entity what the inputs it listens to tell of it. After the beat has stepped.
 */
export function stepBars(around: Around, signals: readonly Signal[]): Signal[] {
  const { inputs, beat, bars, entities } = around;
  if (!remembersBars(around)) {
    if (bars.landed.length > 0) Object.assign(bars, createBars());
    return [];
  }
  const steps = beat.bar * PER_BEAT;
  /** Judged by the beat it was heard with. */
  const heard = beat.time - beat.late;
  const stepAt = (time: number) => Math.round((beat.at - (beat.time - time) / beat.period) * PER_BEAT);
  let whole = false;
  let changed = false;
  if (beat.sets !== bars.sets) {
    // Another beat: what is remembered fell on its steps as seconds have it. The four that set it are its first bar.
    bars.sets = beat.sets;
    bars.landed = bars.landed.map((one) => ({ ...one, step: stepAt(one.time) }));
    bars.step = stepAt(heard);
    changed = true;
  } else {
    // Put back a little by the sound's clock, no step comes twice.
    const step = Math.max(bars.step, stepAt(heard));
    whole = Math.floor(step / steps) > Math.floor(bars.step / steps);
    if (step !== bars.step) changed = true;
    bars.step = step;
  }
  for (const input of new Set(askedOf(inputs).map(([, { of }]) => of))) {
    const was = bars.on[input];
    let now: string[] | undefined;
    for (const signal of signals) {
      if (signal.input !== input || !(signal.value > 0)) continue;
      const who = signal.by ?? signal.sound?.of ?? "";
      (now ??= []).push(who);
      if (was?.includes(who)) continue;
      bars.landed.push(remembered(around, signal, heard, bars.step));
      changed = true;
    }
    if (now === undefined) delete bars.on[input];
    else bars.on[input] = now;
  }
  if (changed) {
    bars.told.clear();
    // Two bars and the beat before them are all that is asked of it.
    const from = bars.step - 2 * steps - PER_BEAT;
    if (bars.landed.length > MOST || bars.landed.some(({ step }) => step < from)) bars.landed = bars.landed.filter(({ step }) => step >= from).slice(-MOST);
  }
  const out: Signal[] = [];
  for (const name in entities) {
    for (const [input, { tells, of, whose }] of listensTo(inputs, entities[name]!.hears)) {
      if (tells === "whole") {
        if (whole) out.push({ input, value: 1, to: [name] });
        continue;
      }
      const key = `${of}\n${whose === "scene" ? "" : name}`;
      let told = bars.told.get(key);
      if (told === undefined) bars.told.set(key, (told = tellBar(bars.landed.filter((one) => one.input === of && (whose === "scene" || reaches(one.signal, name, inputs))), bars.step, steps)));
      out.push({ input, value: told[tells], to: [name] });
    }
  }
  return out;
}
