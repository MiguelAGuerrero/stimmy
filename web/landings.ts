// Taps that overlap. An entity hears one value for a tap, so a second finger
// that lands before the first lifts would change nothing it can tell: the value
// is on, and stays on. Here each landing is made one it hears: the value goes to
// 0 for one step, then on again for the newcomer, as strong as it is and where
// it is. Two that land together are heard one after the other.
//
// Only what an entity hears merged is changed (`Signal.aside`). A group's copies
// and the voices played by touch tell fingers apart by whose each is, and hear
// them as they are.

import { reaches, type Scene, type Signal } from "../src/scene/index.ts";
import { BINDINGS } from "./bindings.ts";
import { wordOf } from "./vocabulary.ts";

/** What one entity has been told of the taps on it. */
interface Told {
  /** Whose are on it, the last to land last. */
  on: string[];
  /** Whose landing it is still to hear. */
  owed: string[];
  /** Whether it heard one last step. */
  was: boolean;
}
const NOBODY = "";

/** Steps after a landing that are still its own: what it strikes may come through another, a step on. */
const ITS_OWN = 3;

export interface Landings {
  /** A step's signals, told so that each landing is heard: called once a step, with all of them. */
  (signals: readonly Signal[]): readonly Signal[];
  /** Whether what this step strikes is a touch's doing, to sound at once, rather than the scene's own, to sound evenly. */
  readonly now: boolean;
}

export function createLandings(world: Scene): Landings {
  const told = new Map<string, Told>();
  /** Each one's tap as it last was, for one gone before it was heard. */
  const last = new Map<string, Signal[]>();
  let since = ITS_OWN;
  let dragged = false;
  const landed = (signals: readonly Signal[]): readonly Signal[] => {
    const { tap, drag } = BINDINGS.touch;
    since++;
    dragged = signals.some(({ input, value }) => input === drag && value > 0);
    const live = signals.filter(({ input, value }) => input === tap && value > 0);
    if (live.length === 0 && told.size === 0) return signals;
    const word = wordOf(tap);
    const places = new Set([...Object.values(word?.lands ?? {}), ...Object.values(word?.spot ?? {})]);
    const now = new Map<string, Signal[]>();
    for (const signal of signals) {
      if (!(signal.input === tap ? signal.value > 0 : places.has(signal.input))) continue;
      const by = signal.by ?? NOBODY;
      now.set(by, [...(now.get(by) ?? []), signal]);
    }
    for (const [by, its] of now) last.set(by, its);
    /** Whose tap each entity does not hear merged, and whose place. */
    const aside = new Map<string, { tap: readonly string[]; place: readonly string[] }>();
    const stay = new Set<string>();
    for (const [name, entity] of Object.entries(world.entities)) {
      if (!entity.hears.includes(tap) && ![...places].some((input) => entity.hears.includes(input))) continue;
      const here = live.filter((signal) => reaches(signal, name, world.inputs)).map(({ by }) => by ?? NOBODY);
      const its = told.get(name) ?? { on: [], owed: [], was: false };
      if (here.length === 0 && its.on.length === 0) continue;
      const come = [...new Set(here)].filter((by) => !its.on.includes(by));
      its.on.push(...come);
      its.owed.push(...come);
      const next = its.owed[0];
      const dips = next !== undefined && its.was;
      if (next !== undefined && !dips) {
        its.owed.shift();
        since = 0;
      }
      // Those gone, but for any still to be heard, now or after.
      its.on = its.on.filter((by) => here.includes(by) || by === next || its.owed.includes(by));
      for (const by of its.on) if (!here.includes(by)) stay.add(by);
      // The newest is the one heard, of those that have been.
      const heard = next ?? its.on.at(-1);
      const others = its.on.filter((by) => by !== heard);
      its.was = heard !== undefined && !dips;
      if (its.on.length === 0) told.delete(name);
      else {
        told.set(name, its);
        if (others.length > 0 || dips) aside.set(name, { tap: dips ? its.on : others, place: others });
      }
    }
    for (const name of told.keys()) if (!Object.hasOwn(world.entities, name)) told.delete(name);
    const kept = [...stay].flatMap((by) => (now.has(by) ? [] : last.get(by) ?? []));
    for (const by of last.keys()) if (!now.has(by) && !stay.has(by)) last.delete(by);
    if (aside.size === 0) return kept.length === 0 ? signals : [...signals, ...kept];
    return [...signals, ...kept].map((signal) => {
      const isTap = signal.input === tap;
      if (!isTap && !places.has(signal.input)) return signal;
      const at = [...aside].filter(([, its]) => (isTap ? its.tap : its.place).includes(signal.by ?? NOBODY)).map(([name]) => name);
      return at.length === 0 ? signal : { ...signal, aside: at };
    });
  };
  return Object.defineProperty(landed, "now", { get: () => dragged || since < ITS_OWN }) as Landings;
}
