// The device chain, as data: how the selected entity's presets are
// configured, read from its definition (docs/editor-plan.md, "The device
// chain"). Pure; the Timeline reads its lanes from it.
//
//   frames    its own devices first, then each rack its definition offers,
//             assigned or not. A rack is its own (written in the definition)
//             or the library's (named, with settings)
//   devices   one per node the definition names (a preset expands into parts
//             later, when it is built; here it is one device): its kind (generator, detector, response,
//             state machine, or a plain primitive), its preset or op, what it
//             reads, its numeric settings, its outputs (the links it feeds,
//             with their amounts) and the devices that read it
//
// Every number shown carries its path in the definition, so an edit is
// `setAt(definition, path, value)`: a new definition, which the scene rebuilds.

import { propertiesOfComponents, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

export type DeviceKind = "generator" | "detector" | "response" | "state machine" | "primitive" | "behaviour" | "mapping";

/** A place in an entity definition: the keys and indices down to a number. */
export type Path = readonly (string | number)[];

export interface Setting {
  /** What it is called on the card: "attack.duration", "excited.depth". */
  readonly label: string;
  readonly value: number;
  readonly path: Path;
}

export interface Output {
  /** The property it drives. */
  readonly to: string;
  readonly amount: number;
  readonly path: Path;
}

export interface Device {
  readonly id: string;
  readonly kind: DeviceKind;
  /** Its preset, its op, `states`, or the library rack it comes from. */
  readonly what: string;
  readonly reads: readonly string[];
  readonly settings: readonly Setting[];
  readonly outputs: readonly Output[];
  /** The devices that read it. */
  readonly feeds: readonly string[];
  /** A state machine's states, in order. */
  readonly states?: readonly string[];
}

export interface Frame {
  /** The entity's name for its own frame; the rack's name for a rack. */
  readonly name: string;
  readonly from: "own" | "rack" | "library";
  readonly about?: string;
  /** Whether it runs now. The entity's own frame always does. */
  readonly assigned: boolean;
  readonly devices: readonly Device[];
}

export interface InputDevice {
  readonly input: string;
  readonly outputs: readonly Output[];
  readonly feeds: readonly string[];
}

export interface Chain {
  readonly inputs: readonly InputDevice[];
  readonly frames: readonly Frame[];
}

type Json = unknown;
type Record_ = Readonly<Record<string, Json>>;
const isRecord = (value: Json): value is Record_ => typeof value === "object" && value !== null && !Array.isArray(value);

/** Keys whose text names a choice, not something read. */
const CHOICES = new Set(["preset", "op", "phase", "curve", "shape", "initial", "test", "rack", "about", "id"]);

/** Every number under `value`, with its path from `base`, and every string, as a candidate read. */
function walk(value: Json, path: Path, numbers: { path: Path; value: number }[], strings: string[]): void {
  if (typeof value === "number") numbers.push({ path, value });
  else if (typeof value === "string") {
    if (!CHOICES.has(String(path[path.length - 1]))) strings.push(value);
  } else if (Array.isArray(value)) value.forEach((item, i) => walk(item, [...path, i], numbers, strings));
  else if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) {
      // A state's switches: each key is what it reads; each value, a state.
      if (key === "on" && isRecord(item)) strings.push(...Object.keys(item));
      else walk(item, [...path, key], numbers, strings);
    }
  }
}

/** What a reference reads: the name before a dot or an equals sign that is a known name. */
function resolve(ref: string, known: ReadonlySet<string>): string | undefined {
  if (known.has(ref)) return ref;
  for (let at = ref.length; at > 0; at--) {
    if (ref[at] !== "." && ref[at] !== "=") continue;
    if (known.has(ref.slice(0, at))) return ref.slice(0, at);
  }
  return undefined;
}

/** The list kept under `key`, begun if there is none. */
function listed<T>(lists: Map<string, T[]>, key: string): T[] {
  let list = lists.get(key);
  if (list === undefined) lists.set(key, (list = []));
  return list;
}

/** The label of a setting: its path below the device, without the structural words. */
const label = (path: Path) => path.filter((key) => key !== "states" && key !== "phase" && typeof key === "string").join(".");

/** The chain of `definition`, with `assigned` the racks running now, and what it `hears` of the scene. */
export function deviceChain(name: string, definition: EntityDefinition, assigned: readonly string[], registry: Registry, hears: readonly string[] = Object.keys(definition.exposes.parameters ?? {})): Chain {
  const racks = Object.entries(definition.racks ?? {}) as [string, Record_][];
  // Every name a reference could mean: nodes of every frame, inputs, properties.
  const known = new Set<string>([...Object.keys(definition.nodes), ...hears, ...Object.keys(definition.properties), ...Object.keys(propertiesOfComponents(definition, registry))]);
  for (const [rackName, rack] of racks) {
    if (isRecord(rack.nodes)) for (const id of Object.keys(rack.nodes)) known.add(id);
    if (typeof rack.id === "string") known.add(rack.id);
    if (typeof rack.behaviour === "string" || typeof rack.map === "string") known.add(rackName);
  }

  // Every link that can feed a property, with where its amount lives.
  const links: { from: string; to: string; amount: number; path: Path }[] = [];
  definition.links.forEach((link, i) => links.push({ from: link.from, to: link.to, amount: link.scale ?? 1, path: ["links", i, "scale"] }));
  for (const [rackName, rack] of racks) {
    if (Array.isArray(rack.links)) {
      (rack.links as Record_[]).forEach((link, i) => links.push({ from: String(link.from), to: String(link.to), amount: typeof link.scale === "number" ? link.scale : 1, path: ["racks", rackName, "links", i, "scale"] }));
    }
    if (typeof rack.behaviour === "string" && Array.isArray(rack.moves)) {
      (rack.moves as Record_[]).forEach((move, i) => links.push({ from: rackName, to: String(move.to), amount: typeof move.scale === "number" ? move.scale : 1, path: ["racks", rackName, "moves", i, "scale"] }));
    }
    if (typeof rack.map === "string" && Array.isArray(rack.targets)) {
      (rack.targets as Record_[]).forEach((target, i) => links.push({ from: rackName, to: String(target.to), amount: Number(target.at) - Number(target.from), path: ["racks", rackName, "targets", i, "at"] }));
    }
    if (typeof rack.rack === "string" && isRecord(rack.drives) && typeof rack.id === "string") {
      for (const [to, amount] of Object.entries(rack.drives)) if (typeof amount === "number") links.push({ from: rack.id, to, amount, path: ["racks", rackName, "drives", to] });
    }
  }
  // By what each comes from, found once: a scene of copies has tens of thousands of nodes and links (Pelt), and asking every one of them for each froze the page.
  const outputs = new Map<string, Output[]>();
  for (const { from, to, amount, path } of links) {
    const id = resolve(from, known);
    if (id !== undefined) listed(outputs, id).push({ to, amount, path });
  }
  const outputsOf = (id: string): readonly Output[] => outputs.get(id) ?? [];

  const readsOf = new Map<string, string[]>();
  const device = (id: string, node: Record_, base: Path): Device => {
    const numbers: { path: Path; value: number }[] = [];
    const strings: string[] = [];
    walk(node, base, numbers, strings);
    const reads = [...new Set(strings.map((ref) => resolve(ref, known)).filter((ref): ref is string => ref !== undefined && ref !== id))];
    readsOf.set(id, reads);
    const kind: DeviceKind =
      "states" in node ? "state machine" : typeof node.preset === "string" ? (registry.presets[node.preset]?.kind ?? "primitive") : "primitive";
    const what = "states" in node ? "states" : String(node.preset ?? node.op);
    return {
      id,
      kind,
      what,
      reads,
      settings: numbers.map(({ path, value }) => ({ label: label(path.slice(base.length)), value, path })),
      outputs: outputsOf(id),
      feeds: [],
      ...("states" in node && isRecord(node.states) ? { states: Object.keys(node.states) } : {}),
    };
  };
  const devicesOf = (nodes: Record_, base: Path) =>
    Object.keys(nodes).map((id) => device(id, isRecord(nodes[id]) ? nodes[id] : {}, [...base, id]));

  const frames: Frame[] = [{ name, from: "own", assigned: true, devices: devicesOf(definition.nodes as Record_, ["nodes"]) }];
  for (const [rackName, rack] of racks) {
    const about = typeof rack.about === "string" ? { about: rack.about } : {};
    if (typeof rack.map === "string") {
      // A mapping: one device, reading its input; its settings its glide and amount.
      readsOf.set(rackName, [rack.map]);
      const numbers = (["glide", "amount"] as const).filter((key) => typeof rack[key] === "number");
      const one: Device = {
        id: rackName, kind: "mapping", what: String(rack.mode ?? "set"), reads: [rack.map],
        settings: numbers.map((key) => ({ label: key, value: rack[key] as number, path: ["racks", rackName, key] })),
        outputs: outputsOf(rackName), feeds: [],
      };
      frames.push({ name: rackName, from: "library", ...about, assigned: assigned.includes(rackName), devices: [one] });
    } else if (typeof rack.behaviour === "string") {
      // A behaviour: one device, its settings the expression's knobs.
      const knobs = isRecord(rack.knobs) ? rack.knobs : {};
      const reads = isRecord(rack.in) ? Object.values(rack.in).map((ref) => resolve(String(ref), known) ?? String(ref)) : [];
      readsOf.set(rackName, reads);
      const one: Device = {
        id: rackName,
        kind: "behaviour",
        what: rack.behaviour,
        reads,
        settings: Object.entries(knobs).filter(([, v]) => typeof v === "number").map(([key, value]) => ({ label: key, value: value as number, path: ["racks", rackName, "knobs", key] })),
        outputs: outputsOf(rackName),
        feeds: [],
      };
      frames.push({ name: rackName, from: "library", ...about, assigned: assigned.includes(rackName), devices: [one] });
    } else if (typeof rack.rack === "string") {
      // A library rack: one device, its settings those of the rack.
      const id = typeof rack.id === "string" ? rack.id : rackName;
      const numbers: { path: Path; value: number }[] = [];
      for (const [key, value] of Object.entries(rack)) if (typeof value === "number") numbers.push({ path: ["racks", rackName, key], value });
      const one: Device = {
        id,
        kind: registry.racks[rack.rack]?.kind ?? "generator",
        what: rack.rack,
        reads: [],
        settings: numbers.map(({ path, value }) => ({ label: String(path[path.length - 1]), value, path })),
        outputs: outputsOf(id),
        feeds: [],
      };
      frames.push({ name: rackName, from: "library", ...about, assigned: assigned.includes(rackName), devices: [one] });
    } else {
      const nodes = isRecord(rack.nodes) ? rack.nodes : {};
      frames.push({ name: rackName, from: "rack", ...about, assigned: assigned.includes(rackName), devices: devicesOf(nodes, ["racks", rackName, "nodes"]) });
    }
  }

  // Who reads whom, now every device is known.
  const readers = new Map<string, string[]>();
  for (const [reader, reads] of readsOf) for (const id of new Set(reads)) listed(readers, id).push(reader);
  const feedsOf = (id: string): readonly string[] => readers.get(id) ?? [];
  const withFeeds = frames.map((frame) => ({ ...frame, devices: frame.devices.map((d) => ({ ...d, feeds: feedsOf(d.id) })) }));
  const inputs = hears.map((input) => ({ input, outputs: outputsOf(input), feeds: feedsOf(input) }));
  return { inputs, frames: withFeeds };
}

/** `definition` with the number at `path` set to `value`: a new definition, sharing the rest. */
export function setAt(definition: EntityDefinition, path: Path, value: number): EntityDefinition {
  const set = (at: Json, depth: number): Json => {
    if (depth === path.length) return value;
    const key = path[depth]!;
    if (Array.isArray(at)) return at.map((item, i) => (i === key ? set(item, depth + 1) : item));
    if (!isRecord(at)) throw new Error(`nothing at ${path.slice(0, depth + 1).join(".")}`);
    return { ...at, [key]: set(at[key], depth + 1) };
  };
  return set(definition, 0) as EntityDefinition;
}
