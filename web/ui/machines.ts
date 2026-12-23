// The state machines written in an entity's own nodes (`{ initial, states }`),
// as the States view lists them (web/ui/states.ts): Pebble's mood, Seasons'
// weather. A machine only says where it is; what each state turns on is found
// by following what the entity's motions read back to it, and by running that
// much of it alone, held in each state: a motion that reads the machine's
// value rather than one state ("ring 1") is on where it is given something.
//
// All pure, for the tests.

import { createState, step, type Patch } from "../../src/core/index.ts";
import { buildNodes, isBehaviour, wiresOf, type BehaviourUse, type EntityDefinition, type NodeDefinition, type Registry, type StatesDefinition } from "../../src/scene/index.ts";
import type { Effect } from "./states.ts";

export interface Machine {
  readonly node: string;
  readonly definition: StatesDefinition;
}
const isMachine = (node: NodeDefinition | undefined): node is StatesDefinition => node !== undefined && "states" in node;

export const machinesIn = (definition: EntityDefinition): Machine[] =>
  Object.entries(definition.nodes).flatMap(([node, it]) => (isMachine(it) ? [{ node, definition: it }] : []));

/** A state of a machine as the engine refers to it, "mood=asleep", and back: undefined where `key` is none of this entity's. */
export const machineKey = (node: string, phase: string): string => `${node}=${phase}`;
export function machineAt(definition: EntityDefinition, key: string): { readonly machine: Machine; readonly phase: string } | undefined {
  const cut = key.lastIndexOf("=");
  const machine = cut < 0 ? undefined : machinesIn(definition).find(({ node }) => node === key.slice(0, cut));
  const phase = key.slice(cut + 1);
  return machine === undefined || !Object.hasOwn(machine.definition.states, phase) ? undefined : { machine, phase };
}

/** What takes a machine on from `phase`, each in a few words, and where to. */
export function waysOut({ definition }: Machine, phase: string): { readonly says: string; readonly to: string }[] {
  const { phase: runs, on = {} } = definition.states[phase]!;
  const lasts = (runs as { readonly duration?: unknown }).duration;
  return Object.entries(on).map(([when, to]) => ({
    says: when === "done" ? (typeof lasts === "number" ? `after ${+lasts.toFixed(1)} s` : "when done") : when.replace(/\.on$/, "").replace(/[.=]/g, " "),
    to,
  }));
}

/** Named choices in a node, never what it reads. */
const NAMED = new Set(["op", "preset", "expression", "phase", "test", "curve", "shape"]);
const readBy = (it: unknown, key = ""): string[] =>
  typeof it === "string" ? (NAMED.has(key) ? [] : [it])
    : typeof it !== "object" || it === null ? []
      : Object.entries(it).flatMap(([k, value]) => readBy(value, Array.isArray(it) ? key : k));

/** The node `ref` reads: itself, one of its outputs ("held.on"), or a state of it. */
function nodeOf(nodes: EntityDefinition["nodes"], ref: string): string | undefined {
  let at = ref.split("=")[0]!;
  while (!Object.hasOwn(nodes, at)) {
    const dot = at.lastIndexOf(".");
    if (dot < 0) return undefined;
    at = at.slice(0, dot);
  }
  return at;
}

/** The nodes behind `refs`, no further than a machine; and those of `node`'s states read by name on the way, and whether its value is. */
function behind(nodes: EntityDefinition["nodes"], refs: readonly string[], node: string) {
  const [seen, named] = [new Set<string>(), new Set<string>()];
  let value = false;
  const queue = [...refs];
  for (let ref = queue.pop(); ref !== undefined; ref = queue.pop()) {
    const at = nodeOf(nodes, ref);
    if (at === undefined) continue;
    if (at === node) {
      if (ref.startsWith(`${node}=`)) named.add(ref.slice(node.length + 1));
      else value = true;
    }
    if (seen.has(at)) continue;
    seen.add(at);
    if (!isMachine(nodes[at])) queue.push(...readBy(nodes[at]));
  }
  return { seen, named, value };
}

/** What a motion reads, that of the motions that play it included. */
function readsOf(definition: EntityDefinition, rack: string, met: readonly string[] = []): string[] {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use) || met.includes(rack)) return [];
  const refs = [...Object.values(use.in ?? {}).filter((it): it is string => typeof it === "string"), ...wiresOf(use).map(({ from }) => from)];
  return [...new Set(refs)].flatMap((ref) => {
    const other = Object.keys(definition.racks!).find((name) => ref.startsWith(`${name}.`) && nodeOf(definition.nodes, ref) === undefined);
    return other === undefined ? [ref] : readsOf(definition, other, [...met, rack]);
  });
}

/** How far each of `refs` goes from 0 with the machine held in `phase`, nothing played: those nodes alone, run for a while. */
function heldIn(definition: EntityDefinition, machine: Machine, phase: string, refs: readonly string[], needed: ReadonlySet<string>, registry: Registry): number[] {
  const { node, definition: states } = machine;
  const held: StatesDefinition = { initial: phase, states: Object.fromEntries(Object.entries(states.states).map(([name, { phase: runs }]) => [name, { phase: runs }])) };
  const probes = Object.fromEntries(refs.map((ref, i) => [`probe ${i}`, { op: "add", a: ref, b: 0 } as NodeDefinition]));
  const nodes = Object.fromEntries(Object.entries(definition.nodes).filter(([name]) => needed.has(name)).map(([name, it]) => [name, name === node ? held : it]));
  const patch: Patch = { properties: {}, nodes: buildNodes({ ...nodes, ...probes }, registry), links: [] };
  const state = createState(patch);
  const most = refs.map(() => 0);
  for (let i = 0; i < 45; i++) {
    step(patch, state, {}, 1 / 30);
    refs.forEach((_, k) => (most[k] = Math.max(most[k]!, Math.abs(state.nodes[`probe ${k}`]?.output ?? 0))));
  }
  return most;
}

type Turned = Readonly<Record<string, readonly { readonly rack?: string; readonly to: readonly string[] }[]>>;
const known = new WeakMap<EntityDefinition, Map<string, Turned>>();

/** For each state of `machine`, the motions and the entity's own links that are on in it. */
function turnedBy(definition: EntityDefinition, machine: Machine, registry: Registry): Turned {
  const kept = known.get(definition) ?? new Map<string, Turned>();
  known.set(definition, kept);
  const found = kept.get(machine.node);
  if (found !== undefined) return found;
  const linked = new Map<string, string[]>();
  for (const { from, to } of definition.links) linked.set(from, [...(linked.get(from) ?? []), to]);
  const readers = [
    ...Object.entries(definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1])).map(([rack, use]) => ({ rack, to: use.moves.map((move) => move.to), refs: readsOf(definition, rack) })),
    ...[...linked].map(([from, to]) => ({ rack: undefined, to, refs: [from] })),
  ].map((it) => {
    // Each by itself: of what one reads, only what comes from the machine says it is on.
    const each = it.refs.map((ref) => ({ ref, ...behind(definition.nodes, [ref], machine.node) })).filter(({ named, value }) => named.size > 0 || value);
    return { ...it, each };
  }).filter(({ each }) => each.length > 0);
  const refs = [...new Set(readers.flatMap(({ each }) => each.map(({ ref }) => ref)))];
  const needed = new Set(readers.flatMap(({ each }) => each.flatMap(({ seen }) => [...seen])));
  const phases = Object.keys(machine.definition.states);
  const runs = Object.fromEntries(phases.map((phase) => [phase, refs.length === 0 ? [] : heldIn(definition, machine, phase, refs, needed, registry)]));
  const given = (phase: string, ref: string) => runs[phase]![refs.indexOf(ref)]! > 1e-3;
  const out = Object.fromEntries(phases.map((phase) => [phase, readers.filter(({ each }) =>
    // Asked for by name, or given something here that it is not everywhere.
    each.some(({ ref, named }) => named.has(phase) || (given(phase, ref) && phases.some((other) => !given(other, ref)))),
  ).map(({ rack, to }) => ({ ...(rack === undefined ? {} : { rack }), to }))]));
  kept.set(machine.node, out);
  return out;
}

/** What the state `phase` of `machine` turns on; `nameOf` says what a property is called. */
export function turnedOnIn(definition: EntityDefinition, machine: Machine, phase: string, registry: Registry, nameOf: (property: string) => string): Effect[] {
  // Copies of a block ("flake 1", "flake 2" ...) say what they do once.
  const names = (to: readonly string[]) => {
    const all = [...new Set(to.map(nameOf))];
    const block = (name: string) => name.replace(/^(.+?) \d+ /, "$1 ");
    const many = (name: string) => all.filter((other) => block(other) === block(name)).length > 3;
    return [...new Set(all.map((name) => (many(name) ? block(name) : name)))].join(", ");
  };
  return turnedBy(definition, machine, registry)[phase]!.map(({ rack, to }): Effect =>
    (rack === undefined ? { title: names(to), says: "its own link" } : { rack, title: rack, says: names(to) }));
}
