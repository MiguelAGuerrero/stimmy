// The patch view's graph: what a running entity is made of, as boxes and the
// wires between them, laid out in columns. Pure: no DOM, so it can be tested.
//
//   sources     the patches beside the entity that drive one of its inputs
//   inputs      what the entity reads from outside
//   nodes       one box per named node: a name its definition (or a library
//               rack) gives. The primitives a preset or a state machine
//               expands into are the box's parts.
//   properties  what the renderer draws, with the link nodes that drive each
//
// Each node box belongs to a group: the entity itself, or the rack that
// brought it. A wire goes from the box that holds what is read to the box
// that reads it. A wire that reads a property, or goes through `previous`,
// runs backwards: it is a loop, drawn as one.

import { compile, type CompiledNode, type Source } from "../../src/core/index.ts";
import { buildRack, type LiveEntity, type Registry } from "../../src/scene/index.ts";

export type BoxKind = "source" | "input" | "node" | "property";

export interface Box {
  /** Unique across kinds: `${kind}:${name}`. */
  readonly key: string;
  readonly kind: BoxKind;
  readonly name: string;
  /** The entity's name, or the rack that brought it. Sources, inputs and properties have none. */
  readonly group?: string;
  /** The compiled nodes inside it, in evaluation order. */
  readonly parts: string[];
  /** What the node is: its preset, `states`, or its primitive op. */
  readonly what: string;
  column: number;
  row: number;
}

export interface Wire {
  readonly from: string;
  readonly to: string;
  /** The group whose node or link does the reading. */
  readonly group?: string;
  /** Reads a property, or through `previous`: a loop. */
  readonly back: boolean;
}

export interface PatchGraph {
  readonly boxes: readonly Box[];
  readonly wires: readonly Wire[];
  /** The groups in order: the entity, then its assigned racks. */
  readonly groups: readonly string[];
  /** The number of columns. */
  readonly columns: number;
}

/** A source wired to the entity: its name and the input it drives. */
export interface WiredSource {
  readonly name: string;
  readonly input: string;
}

/** The names among `ids` that no other id in `ids` is a prefix of (`a` of `a.b`). */
function topLevel(ids: readonly string[]): string[] {
  const all = new Set(ids);
  return ids.filter((id) => {
    for (let at = id.indexOf("."); at > 0; at = id.indexOf(".", at + 1)) {
      if (all.has(id.slice(0, at))) return false;
    }
    return true;
  });
}

/** The longest of `names` that is `id` or a dotted prefix of it. */
function owner(id: string, names: readonly string[]): string | undefined {
  let best: string | undefined;
  for (const name of names) {
    if ((id === name || id.startsWith(name + ".")) && (best === undefined || name.length > best.length)) best = name;
  }
  return best;
}

/** Everything a compiled node reads: its own sources, and for a group its phases' and switches'. */
function readsOf(entry: CompiledNode): Source[] {
  const reads = Object.values(entry.sources);
  if (entry.group !== undefined) {
    for (const phase of entry.group.phases.values()) {
      for (const step of phase.steps) reads.push(...Object.values(step.sources));
      reads.push(phase.output);
    }
    for (const trigger of entry.group.triggers) reads.push(trigger.when);
  }
  return reads;
}

/** The colour of each group, in the order of `PatchGraph.groups`: the entity's own, then each rack's. */
export const GROUP_COLOURS = ["#7fb0ff", "#ffc46b", "#b08cff", "#6bdfb0", "#ff8c9a"];

/** Who brought each named node and each link: the entity itself, or one of its assigned racks. */
function owners(name: string, live: LiveEntity, registry: Registry) {
  const { definition } = live;
  const groups: string[] = [name];
  const named = new Map<string, string>(); // named node → group
  const what = new Map<string, string>();
  for (const [id, node] of Object.entries(definition.nodes)) {
    named.set(id, name);
    what.set(id, "preset" in node ? node.preset : "states" in node ? "states" : node.op);
  }
  // Each link's group, as instantiate recorded it (review finding 34.M5).
  const linkGroups: string[] = (live.entity.linkRacks ?? live.entity.patch.links.map(() => null)).map((rack) => rack ?? name);
  const offered = definition.racks ?? {};
  for (const rack of Object.keys(offered).filter((b) => live.racks.includes(b))) {
    const use = offered[rack]!;
    const built = buildRack(use, registry);
    groups.push(rack);
    if (!("rack" in use)) {
      for (const [id, node] of Object.entries(use.nodes)) {
        named.set(id, rack);
        what.set(id, "preset" in node ? node.preset : "states" in node ? "states" : node.op);
      }
    } else {
      for (const id of topLevel(Object.keys(built.nodes))) {
        named.set(id, rack);
        what.set(id, String(use.rack));
      }
    }
  }
  return { groups, named, what, linkGroups };
}

/** One link into a property: what drives it, and the group that brought it. */
export interface Modulation {
  /** The link's index in the compiled patch, and in `State.links`. */
  readonly link: number;
  readonly from: string;
  readonly to: string;
  readonly group: string;
}

/** Every link into the properties of `live`, with its group, and the groups in order. */
export function modulations(name: string, live: LiveEntity, registry: Registry): { groups: readonly string[]; links: readonly Modulation[] } {
  const { groups, linkGroups } = owners(name, live, registry);
  const links = compile(live.entity.patch).links.map((link, i) => ({ link: i, from: link.from, to: link.to, group: linkGroups[i] ?? name }));
  return { groups, links };
}

/** The patch of `live`, named `name`, as a graph of boxes and wires, laid out. */
export function patchGraph(name: string, live: LiveEntity, registry: Registry, sources: readonly WiredSource[] = []): PatchGraph {
  const patch = live.entity.patch;
  const program = compile(patch);
  const { groups, named, what, linkGroups } = owners(name, live, registry);

  const boxes = new Map<string, Box>();
  const box = (kind: BoxKind, boxName: string, group?: string, kindWhat: string = kind): Box => {
    const key = `${kind}:${boxName}`;
    let found = boxes.get(key);
    if (found === undefined) {
      found = { key, kind, name: boxName, group, parts: [], what: kindWhat, column: 0, row: 0 };
      boxes.set(key, found);
    }
    return found;
  };
  for (const source of sources) box("source", source.name, undefined, "source");
  for (const input of Object.keys(live.entity.exposes.inputs ?? {})) box("input", input);

  // Which box each compiled node is part of.
  const properties = Object.keys(patch.properties);
  const names = [...named.keys()];
  const partOf = new Map<string, Box>();
  const linkOf = new Map<string, number>();
  for (const entry of program.order) {
    const link = /^link (\d+) /.exec(entry.id);
    if (link !== null) linkOf.set(entry.id, Number(link[1]));
  }
  for (const entry of program.order) {
    const id = entry.id;
    const link = linkOf.get(id);
    const node = owner(id, names);
    const property = owner(id, properties) ?? properties.find((p) => id.startsWith(p + " "));
    let into: Box;
    if (link !== undefined) into = box("property", program.links[link]!.to);
    else if (property !== undefined && (node === undefined || property.length >= node.length)) into = box("property", property);
    else if (node !== undefined) into = box("node", node, named.get(node), what.get(node));
    else into = box("node", id, name, entry.node.op);
    into.parts.push(id);
    partOf.set(id, into);
  }

  // The wires: from what each node reads to the box it is part of.
  const order = [...new Set(program.order.map((entry) => partOf.get(entry.id)!.key))];
  const place = new Map(order.map((key, i) => [key, i]));
  const wires = new Map<string, Wire>();
  const wire = (from: Box, to: Box, group: string | undefined, back: boolean) => {
    if (from === to) return;
    const key = `${from.key}>${to.key}`;
    const found = wires.get(key);
    if (found === undefined || (found.back && !back)) wires.set(key, { from: from.key, to: to.key, group, back });
  };
  for (const source of sources) {
    const input = boxes.get(`input:${source.input}`);
    if (input !== undefined) wire(boxes.get(`source:${source.name}`)!, input, undefined, false);
  }
  for (const entry of program.order) {
    const to = partOf.get(entry.id)!;
    const link = linkOf.get(entry.id);
    const group = link !== undefined ? linkGroups[link] : to.group;
    for (const read of readsOf(entry)) {
      const from = read.kind === "node" ? partOf.get(read.id)
        : read.kind === "phase" ? partOf.get(read.group)
        : read.kind === "input" ? box("input", read.name)
        : undefined;
      if (from === undefined) continue;
      const back = entry.node.op === "previous" || from.kind === "property" ||
        (from.kind === "node" && to.kind === "node" && place.get(from.key)! > place.get(to.key)!);
      wire(from, to, group, back);
    }
  }

  // Columns: sources, inputs, then node boxes, then properties. A node box
  // goes as late as it can: just before the nearest box that reads it, so
  // wires stay short (its longest forward path from the inputs sets how many
  // columns there are, and where a box with no reader goes).
  const depth = new Map<string, number>();
  for (const key of order) {
    const b = boxes.get(key)!;
    if (b.kind !== "node") continue;
    let d = 0;
    for (const w of wires.values()) {
      if (w.to !== key || w.back) continue;
      const from = boxes.get(w.from)!;
      if (from.kind === "node") d = Math.max(d, (depth.get(w.from) ?? 0) + 1);
    }
    depth.set(key, d);
  }
  const deepest = Math.max(0, ...depth.values());
  const late = new Map<string, number>([...depth.keys()].map((key) => [key, deepest]));
  // Evaluation order is not always the wires' order, so settle by repeating.
  for (let changed = true; changed; ) {
    changed = false;
    for (const key of [...order].reverse()) {
      if (!late.has(key)) continue;
      let at = deepest;
      for (const w of wires.values()) {
        if (w.from !== key || w.back) continue;
        const reader = late.get(w.to);
        if (reader !== undefined) at = Math.min(at, reader - 1);
      }
      at = Math.max(at, depth.get(key)!);
      if (at !== late.get(key)) {
        late.set(key, at);
        changed = true;
      }
    }
  }
  const firstNode = sources.length > 0 ? 2 : 1;
  for (const b of boxes.values()) {
    b.column = b.kind === "source" ? 0
      : b.kind === "input" ? firstNode - 1
      : b.kind === "node" ? firstNode + late.get(b.key)!
      : firstNode + deepest + 1;
  }
  // Rows: down each column, by group, then in evaluation order.
  const rank = (b: Box) => (b.group === undefined ? 0 : groups.indexOf(b.group)) * 1e6 + (place.get(b.key) ?? 0);
  const columns = firstNode + deepest + 2;
  for (let c = 0; c < columns; c++) {
    [...boxes.values()].filter((b) => b.column === c).sort((a, b) => rank(a) - rank(b)).forEach((b, i) => (b.row = i));
  }

  return { boxes: [...boxes.values()], wires: [...wires.values()], groups, columns };
}
