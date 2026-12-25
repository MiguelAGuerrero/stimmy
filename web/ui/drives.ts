// What a thing's states drive: the sounds that play while one is on, and the
// shapes it moves, told from the definition alone. So the rules that join what
// is heard to what is seen can be read off its states.
//
// For each state, what strikes a sound, or how loud it is, is worked out as a
// range: from the least to the most it can come to with that state on and the
// others off, and all else anything. A sound is a state's where it can come to
// more than in another state beside it; one that comes to the same in all of
// them plays in any. A shape is a state's where something moves it more so. It
// says what may play there, not when it does.
//
// A state left as soon as a number passes a line is one where it has not
// passed it, so a sound that asks the same of that number is told by it too.
// What by itself takes a chart to a state is that state's, though it can only
// happen in the one before: the tap that is the drop is the drop's.

import type { Node, Ref } from "../../src/core/index.ts";
import { chartAt, chartsOf, inputOf, statesInside, type BehaviourUse, type EntityDefinition, type NodeDefinition } from "../../src/scene/index.ts";

/** What one state drives, each by its component. */
export interface Drives {
  readonly sounds: readonly string[];
  readonly shapes: readonly string[];
}
export interface Driven {
  /** By what the chart is on, then the state. */
  readonly by: ReadonlyMap<string, ReadonlyMap<string, Drives>>;
  /** The sounds that play in any state. */
  readonly any: readonly string[];
}

/** From the least to the most a value can be. */
type Range = readonly [number, number];
const EDGE = 1e-6;
const ANYTHING: Range = [-Infinity, Infinity];
const NOTHING: Range = [0, 0];
const UP_TO_ONE: Range = [0, 1];
/** Around `values`; anything, where one of them cannot be told. */
const around = (...values: readonly number[]): Range => (values.some(Number.isNaN) ? ANYTHING : [Math.min(...values), Math.max(...values)]);
const plus = (a: Range, b: Range): Range => [a[0] + b[0], a[1] + b[1]];
/** Nothing times anything is nothing. */
const by = (a: number, b: number) => (a === 0 || b === 0 ? 0 : a * b);
const times = (a: Range, b: Range): Range => around(by(a[0], b[0]), by(a[0], b[1]), by(a[1], b[0]), by(a[1], b[1]));
const same = (a: Range) => a[0] === a[1];

/** What a node that remembers nothing comes to, given what it reads. */
function comesTo(node: Node, of: (ref: Ref) => Range): Range {
  switch (node.op) {
    case "constant": return [node.value, node.value];
    case "add": return plus(of(node.a), of(node.b));
    case "multiply": return times(of(node.a), of(node.b));
    case "divide": {
      const [a, b] = [of(node.a), of(node.b)];
      return b[0] > 0 || b[1] < 0 ? times(a, around(1 / b[0], 1 / b[1])) : same(a) && a[0] === 0 ? NOTHING : ANYTHING;
    }
    case "clamp": {
      const [x, min, max] = [of(node.x), of(node.min), of(node.max)];
      return [0, 1].map((k) => Math.min(max[k]!, Math.max(min[k]!, x[k]!))) as unknown as Range;
    }
    case "mix": {
      const [a, b, t] = [of(node.a), of(node.b), of(node.t)];
      return around(...a.flatMap((from) => b.flatMap((to) => t.map((share) => by(from, 1 - share) + by(to, share)))));
    }
    case "compare": {
      const [a, b] = [of(node.a), of(node.b)];
      const flag = (always: boolean, never: boolean): Range => (always ? [1, 1] : never ? NOTHING : UP_TO_ONE);
      switch (node.test) {
        case ">": return flag(a[0] > b[1], a[1] <= b[0]);
        case ">=": return flag(a[0] >= b[1], a[1] < b[0]);
        case "<": return flag(a[1] < b[0], a[0] >= b[1]);
        case "<=": return flag(a[1] <= b[0], a[0] > b[1]);
        case "==": return flag(same(a) && same(b) && a[0] === b[0], a[1] < b[0] || b[1] < a[0]);
        case "!=": return flag(a[1] < b[0] || b[1] < a[0], same(a) && same(b) && a[0] === b[0]);
      }
    }
    case "math": {
      const a = of(node.a);
      if (node.fn === "floor") return [Math.floor(a[0]), Math.floor(a[1])];
      if (node.fn === "sqrt") return [Math.sqrt(Math.max(0, a[0])), Math.sqrt(Math.max(0, a[1]))];
      if (node.fn === "hash") return UP_TO_ONE;
      if (node.fn === "pow") return a[0] >= 0 ? [0, Infinity] : ANYTHING;
      return node.fn === "atan2" ? [-Math.PI, Math.PI] : [-1, 1];
    }
    case "wave": return UP_TO_ONE;
    case "age": return [0, Infinity];
    case "group": return ANYTHING;
    default: return ANYTHING;
  }
}

const isNode = (node: NodeDefinition): node is Node => "op" in node;
/** All a preset or a motion is given by name. */
const given = (use: object): string[] => [...Object.values(use), ...("in" in use ? Object.values(use.in as object) : [])].filter((ref) => typeof ref === "string");

const kept = new WeakMap<EntityDefinition, { readonly racks: string; readonly driven: Driven }>();
/** What the states of an expanded definition drive, with the racks it has on. */
export function drivenBy(definition: EntityDefinition, racks: readonly string[]): Driven {
  const key = racks.join("\n");
  const had = kept.get(definition);
  if (had?.racks === key) return had.driven;
  const driven = worked(definition, racks);
  kept.set(definition, { racks: key, driven });
  return driven;
}

function worked(definition: EntityDefinition, racks: readonly string[]): Driven {
  const { components = {}, links, exposes, within = {}, holding = {} } = definition;
  // A component's own with the rest.
  const charts = chartsOf(definition);
  // A component's motions are always on, whichever racks are.
  const on = [...racks.flatMap((name) => { const rack = holding[name] ?? definition.racks?.[name]; return rack === undefined ? [] : [[name, rack] as const]; }), ...Object.entries(within)];
  const uses: Readonly<Record<string, BehaviourUse>> = Object.fromEntries(on.filter((entry): entry is [string, BehaviourUse] => "behaviour" in entry[1]));
  const nodes: Readonly<Record<string, NodeDefinition>> = Object.assign({}, definition.nodes, ...on.map(([, rack]) => ("nodes" in rack ? rack.nodes : {})));
  const events = Object.assign({}, exposes.events, ...Object.values(uses).map((use) => use.events ?? {})) as Readonly<Record<string, { readonly when: string; readonly carry?: Readonly<Record<string, string>> }>>;

  /** The node or motion `ref` is an output of: "pulse.amount" is pulse's. */
  const baseOf = (ref: string): string | undefined => {
    for (let at = ref; ; ) {
      if (Object.hasOwn(nodes, at) || Object.hasOwn(uses, at)) return at;
      const cut = Math.max(at.lastIndexOf("."), at.lastIndexOf("="));
      if (cut < 0) return undefined;
      at = at.slice(0, cut);
    }
  };
  /** What `ref` names, once: a state (a copy's own is its group's: "~motes/3/motes (path) states.alight"), or a node or a motion. */
  const named = new Map<string, { readonly state?: ReturnType<typeof chartAt>; readonly base?: string | undefined }>();
  const nameOf = (ref: string) => {
    let its = named.get(ref);
    if (its === undefined) {
      const state = ref.includes(" states.") ? chartAt(charts, ref.replace(/^~.*\/\d+\//, "")) : undefined;
      named.set(ref, (its = state !== undefined ? { state } : { base: baseOf(ref) }));
    }
    return its;
  };
  /** What takes a chart to a state by itself, a node that is on or off; one that only repeats another, by that one's name. */
  const takes = new Map<string, { readonly chart: string; readonly to: string }>();
  for (const [chart, { arrows }] of Object.entries(charts)) for (const { to, when } of Object.values(arrows)) {
    const [one] = when;
    if (when.length !== 1 || one!.of !== undefined || one!.test !== ">" || one!.at > 0.1 || inputOf(one!.read) !== one!.read || !Object.hasOwn(nodes, one!.read)) continue;
    const node = nodes[one!.read]!;
    takes.set(isNode(node) && node.op === "add" && node.b === 0 && typeof node.a === "string" ? node.a : one!.read, { chart, to });
  }

  /** What moves a property, and by how much of it: links and motions alike. */
  const movers = [
    ...links.map(({ from, to, scale }) => ({ from, to, scale: scale ?? 1 })),
    ...Object.entries(uses).flatMap(([name, use]) => use.moves.map((move) => ({ from: `${name}.${move.from ?? "amount"}`, to: move.to, scale: move.scale ?? 1 }))),
  ];
  const moved = new Map<string, typeof movers>();
  for (const mover of movers) moved.set(mover.to, [...(moved.get(mover.to) ?? []), mover]);

  /** What anything comes to with the state `id` of `chart` on; without one, whatever is. */
  const worldOf = (chart?: string, id?: string) => {
    const box = chart === undefined ? undefined : charts[chart]!.states[id!]!.in;
    const known = new Map<string, Range>();
    /** What it stays in this state for: were a number past the line of an arrow out of it, it would be gone. */
    const stays = new Map<string, Range>();
    if (chart !== undefined) for (const arrow of Object.values(charts[chart]!.arrows)) {
      if (arrow.from !== id && arrow.from !== box) continue;
      if (arrow.all === true && arrow.when.length > 1) continue;
      for (const { of: whose, read, test, at, rises, ago } of arrow.when) {
        if (whose !== undefined || rises === true || ago !== undefined || !Object.hasOwn(nodes, read)) continue;
        const [least, most] = stays.get(read) ?? ANYTHING;
        stays.set(read, test === ">" ? [least, Math.min(most, at - EDGE)] : [Math.max(least, at + EDGE), most]);
      }
    }
    const of = (ref: Ref): Range => {
      if (typeof ref === "number") return [ref, ref];
      const had = known.get(ref);
      if (had !== undefined) return had;
      // Come round to itself, it may be anything.
      known.set(ref, ANYTHING);
      const [found, held] = [find(ref), stays.get(ref)];
      const is: Range = held === undefined ? found : [Math.min(held[1], Math.max(held[0], found[0])), Math.max(held[0], Math.min(held[1], found[1]))];
      known.set(ref, is);
      return is;
    };
    const find = (ref: string): Range => {
      const { state, base } = nameOf(ref);
      if (state !== undefined) {
        const its = state.chart.states[state.id];
        if (its === undefined || state.on !== chart || its.in === id) return UP_TO_ONE;
        return state.id === id || state.id === box ? [1, 1] : NOTHING;
      }
      if (base === undefined) {
        // What each copy of a group has, moved for them all.
        const every = ref.replace(/^~.*\/\d+\//, "");
        const its = every === ref ? undefined : moved.get(every);
        return its === undefined ? ANYTHING : its.reduce<Range>((sum, { from, scale }) => plus(sum, times(of(from), [scale, scale])), [0, 0]);
      }
      const taken = takes.get(base);
      if (taken !== undefined && taken.chart === chart) return taken.to === id ? UP_TO_ONE : NOTHING;
      // A motion may be called what a node is: its outputs are read by theirs.
      const use = Object.hasOwn(nodes, ref) ? undefined : uses[base];
      // A motion goes as far as the most it is given.
      if (use !== undefined) {
        const fed = Object.values(use.in ?? {}).map((one) => of(one));
        return fed.length === 0 ? UP_TO_ONE : [Math.min(0, ...fed.map(([least]) => least)), Math.max(0, ...fed.map(([, most]) => most))];
      }
      const node = nodes[base]!;
      if (!isNode(node)) return given(node).map(of).every(([least, most]) => least === 0 && most === 0) ? NOTHING : ANYTHING;
      if (ref !== base) return UP_TO_ONE;
      // What is remembered may be from any state.
      if (node.op === "previous" || node.op === "delay") return around(...free.of(node.x), node.op === "previous" ? node.initial ?? 0 : 0);
      if (node.op === "latch") return around(...free.of(node.value), node.initial ?? 0);
      return comesTo(node, of);
    };
    return { of };
  };
  const free: { readonly of: (ref: Ref) => Range } = worldOf();

  const moving = new Map<string, typeof movers>();
  for (const mover of movers) {
    const name = mover.to.slice(0, mover.to.indexOf("."));
    if (components[name] !== undefined) moving.set(name, [...(moving.get(name) ?? []), mover]);
  }
  const voices = Object.entries(components).filter(([, use]) => use.kind === "voice");
  /** The most `voice` can sound: struck, how hard; else how loud. */
  const loudest = (name: string, of: (ref: Ref) => Range): number => {
    const use = components[name]!;
    if (use.strikes !== undefined) return Math.max(0, ...use.strikes.map((event) => {
      const its = events[event];
      if (its === undefined || of(its.when)[1] <= 0) return 0;
      return its.carry?.strength === undefined ? 1 : of(its.carry.strength)[1];
    }));
    const rest = use.properties?.level;
    return (moving.get(name) ?? []).filter(({ to }) => to === `${name}.level`).reduce<Range>((sum, { from, scale }) => plus(sum, times(of(from), [scale, scale])), [1, 1].map(() => (typeof rest === "object" && rest !== null && "rest" in rest ? Number(rest.rest) : 0)) as unknown as Range)[1];
  };

  const told = new Set<string>();
  const out = new Map<string, Map<string, Drives>>();
  for (const [chart, { states }] of Object.entries(charts)) {
    const worlds = new Map(Object.keys(states).map((id) => [id, worldOf(chart, id).of] as const));
    const drives = new Map(Object.keys(states).map((id) => [id, { sounds: [] as string[], shapes: [] as string[] }] as const));
    for (const level of [undefined, ...statesInside(charts[chart]!)]) {
      const beside = statesInside(charts[chart]!, level);
      if (beside.length === 0) continue;
      /** Those of the states here in which `much` comes to more than in another. */
      const more = (much: (of: (ref: Ref) => Range) => number, had = false): string[] => {
        const each = beside.map((id) => much(worlds.get(id)!));
        const least = Math.min(...each);
        // What goes on in all of them, and only by degrees, is for the one they are inside to say.
        if (had && least > EDGE) return [];
        return beside.filter((_, k) => each[k]! > least + EDGE);
      };
      for (const [name, use] of voices) {
        // What only some of the states inside one play is theirs to say.
        const sounds = more((of) => loudest(name, of), use.strikes === undefined && level !== undefined && drives.get(level)!.sounds.includes(name)).filter((id) => {
          const inside = statesInside(charts[chart]!, id).map((one) => loudest(name, worlds.get(one)!) > EDGE);
          return inside.every(Boolean) || !inside.some(Boolean);
        });
        // Struck in every one of them, only harder in some, it is any's too.
        if (sounds.length > 0 && (use.strikes === undefined || beside.some((id) => loudest(name, worlds.get(id)!) <= EDGE))) told.add(name);
        // One that plays in any may still be changed by some.
        const changes = use.plays === undefined && (sounds.length > 0 || use.strikes === undefined) ? [] : (moving.get(name) ?? []).flatMap(({ from }) => more((of) => of(from)[1]));
        for (const id of new Set([...sounds, ...changes])) drives.get(id)!.sounds.push(name);
        // Told apart only inside this one, it may still be struck outside it.
        if (sounds.length > 0 && level !== undefined && use.strikes !== undefined) {
          for (const id of statesInside(charts[chart]!, states[level]!.in)) {
            const its = drives.get(id)!.sounds;
            if (id !== level && !its.includes(name) && loudest(name, worlds.get(id)!) > EDGE) its.push(name);
          }
        }
      }
      for (const [name, its] of moving) {
        if (components[name]!.kind === "voice") continue;
        for (const id of new Set(its.flatMap(({ from }) => more((of) => of(from)[1], level !== undefined && drives.get(level)!.shapes.includes(name))))) drives.get(id)!.shapes.push(name);
      }
    }
    out.set(chart, drives);
  }
  return { by: out, any: voices.map(([name]) => name).filter((name) => !told.has(name)) };
}

/** What is made of many alike, said once: "wheel 1", "wheel 2" are "wheel ×2". Each with all it stands for. */
export function alike(names: readonly string[], called: (name: string) => string): { readonly name: string; readonly all: readonly string[] }[] {
  const out = new Map<string, string[]>();
  for (const name of names) {
    const word = called(name).replace(/ \d+(?= |$)/, "");
    out.set(word, [...(out.get(word) ?? []), name]);
  }
  return [...out].map(([word, all]) => {
    const words = new Set(all.map(called));
    return { name: words.size === 1 ? [...words][0]! : `${word} ×${words.size}`, all };
  });
}
