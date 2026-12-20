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
// runs backwards: it is a loop, drawn as one. So is a direct read that closes
// a cycle between boxes (one box's parts read another's and are read by it).

import { compile, type Blend, type CompiledNode, type Source } from "../../src/core/index.ts";
import { buildRack, isBehaviour, isMapping, type LiveEntity, type Registry } from "../../src/scene/index.ts";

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
  readonly type: string;
  column: number;
  row: number;
}

export interface Wire {
  readonly from: string;
  readonly to: string;
  /** The group whose node or link does the reading. */
  readonly group?: string;
  /** Reads a property, or through `previous`, or closes a cycle of boxes: a loop. */
  readonly back: boolean;
}

export interface PatchGraph {
  readonly boxes: readonly Box[];
  readonly wires: readonly Wire[];
  /** The groups in order: the entity, then its assigned racks. */
  readonly groups: readonly string[];
  /** The number of columns. */
  readonly columns: number;
  /** Each compiled node's primitive op, by id, for the parts list. */
  readonly ops: ReadonlyMap<string, string>;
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
  const types = new Map<string, string>();
  for (const [id, node] of Object.entries(definition.nodes)) {
    named.set(id, name);
    types.set(id, "preset" in node ? node.preset : "states" in node ? "states" : "expression" in node ? node.expression : node.op);
  }
  // Each link's group, as instantiate recorded it (review finding 34.M5).
  const linkGroups: string[] = (live.entity.linkRacks ?? live.entity.patch.links.map(() => null)).map((rack) => rack ?? name);
  const offered = definition.racks ?? {};
  for (const rack of Object.keys(offered).filter((b) => live.racks.includes(b))) {
    const use = offered[rack]!;
    const built = buildRack(use, registry, rack);
    groups.push(rack);
    if (isBehaviour(use) || isMapping(use)) {
      for (const id of topLevel(Object.keys(built.nodes))) {
        named.set(id, rack);
        types.set(id, isMapping(use) ? "mapping" : use.behaviour);
      }
    } else if (!("rack" in use)) {
      for (const [id, node] of Object.entries(use.nodes)) {
        named.set(id, rack);
        types.set(id, "preset" in node ? node.preset : "states" in node ? "states" : "expression" in node ? node.expression : node.op);
      }
    } else {
      for (const id of topLevel(Object.keys(built.nodes))) {
        named.set(id, rack);
        types.set(id, String(use.rack));
      }
    }
  }
  return { groups, named, types, linkGroups };
}

/** One link into a property: what drives it, and the group that brought it. */
export interface Modulation {
  /** The link's index in the compiled patch, and in `State.links`. */
  readonly link: number;
  readonly from: string;
  readonly to: string;
  readonly group: string;
  /** How it combines with the property's other links (add if absent), and, for a mix, toward what. */
  readonly blend: Blend;
  readonly toward?: number;
}

/** Every link into the properties of `live`, with its group, and the groups in order. */
export function modulations(name: string, live: LiveEntity, registry: Registry): { groups: readonly string[]; links: readonly Modulation[] } {
  const { groups, linkGroups } = owners(name, live, registry);
  const written = live.entity.patch.links;
  const links = compile(live.entity.patch).links.map((link, i) => ({
    link: i, from: link.from, to: link.to, group: linkGroups[i] ?? name,
    blend: written[i]?.blend ?? "add", ...(written[i]?.toward === undefined ? {} : { toward: written[i]!.toward }),
  }));
  return { groups, links };
}

/** The patch of `live`, named `name`, as a graph of boxes and wires, laid out. */
export function patchGraph(name: string, live: LiveEntity, registry: Registry, sources: readonly WiredSource[] = []): PatchGraph {
  const patch = live.entity.patch;
  const program = compile(patch);
  const { groups, named, types, linkGroups } = owners(name, live, registry);

  const boxes = new Map<string, Box>();
  const box = (kind: BoxKind, boxName: string, group?: string, type: string = kind): Box => {
    const key = `${kind}:${boxName}`;
    let found = boxes.get(key);
    if (found === undefined) {
      found = { key, kind, name: boxName, group, parts: [], type, column: 0, row: 0 };
      boxes.set(key, found);
    }
    return found;
  };
  for (const source of sources) box("source", source.name, undefined, "source");
  for (const input of Object.keys(live.entity.exposes.parameters ?? {})) box("input", input);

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
    else if (node !== undefined) into = box("node", node, named.get(node), types.get(node));
    else into = box("node", id, name, entry.node.op);
    into.parts.push(id);
    partOf.set(id, into);
  }

  // The wires: from what each node reads to the box it is part of. A read
  // through `previous`, or of a property, is one step late: the core lets it
  // close a loop, so it is drawn as one. Where a box also reads the same box
  // directly, the direct read wins.
  const place = new Map<string, number>();
  for (const entry of program.order) {
    const key = partOf.get(entry.id)!.key;
    if (!place.has(key)) place.set(key, place.size);
  }
  const wires = new Map<string, { from: string; to: string; group: string | undefined; back: boolean }>();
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
      wire(from, to, group, entry.node.op === "previous" || from.kind === "property");
    }
  }

  // The box graph of the direct reads can still have cycles: one box's parts
  // can read another's and be read by it, as the core evaluates part by part.
  // Find them (strongly connected components, Tarjan's), and inside each one
  // draw as loops the wires that run against evaluation order.
  const readers = new Map<string, string[]>([...boxes.keys()].map((key) => [key, []]));
  for (const w of wires.values()) if (!w.back) readers.get(w.from)!.push(w.to);
  const component = new Map<string, number>();
  {
    const index = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const onStack = new Set<string>();
    let components = 0;
    const visit = (key: string): void => {
      index.set(key, index.size);
      low.set(key, index.get(key)!);
      stack.push(key);
      onStack.add(key);
      for (const next of readers.get(key)!) {
        if (!index.has(next)) {
          visit(next);
          low.set(key, Math.min(low.get(key)!, low.get(next)!));
        } else if (onStack.has(next)) low.set(key, Math.min(low.get(key)!, index.get(next)!));
      }
      if (low.get(key) === index.get(key)) {
        for (let top = ""; top !== key; ) {
          top = stack.pop()!;
          onStack.delete(top);
          component.set(top, components);
        }
        components++;
      }
    };
    for (const key of boxes.keys()) if (!index.has(key)) visit(key);
  }
  for (const w of wires.values()) {
    if (!w.back && component.get(w.from) === component.get(w.to) && place.get(w.from)! > place.get(w.to)!) w.back = true;
  }
  // The direct reads now form no cycle: put the boxes in topological order.
  const forward = [...wires.values()].filter((w) => !w.back);
  const into = new Map<string, string[]>([...boxes.keys()].map((key) => [key, []]));
  const out = new Map<string, string[]>([...boxes.keys()].map((key) => [key, []]));
  for (const w of forward) {
    into.get(w.to)!.push(w.from);
    out.get(w.from)!.push(w.to);
  }
  const byPlace = (a: string, b: string) => (place.get(a) ?? -1) - (place.get(b) ?? -1);
  const waiting = new Map([...boxes.keys()].map((key) => [key, into.get(key)!.length]));
  const ready = [...boxes.keys()].filter((key) => waiting.get(key) === 0).sort(byPlace);
  const sorted: string[] = [];
  while (ready.length > 0) {
    const key = ready.shift()!;
    sorted.push(key);
    for (const next of out.get(key)!) {
      waiting.set(next, waiting.get(next)! - 1);
      if (waiting.get(next) === 0) ready.push(next);
    }
  }

  // Columns: sources, inputs, then node boxes, then properties. A node box's
  // depth is its longest path of direct reads from the inputs; the deepest
  // sets how many node columns there are.
  const isNode = (key: string) => boxes.get(key)!.kind === "node";
  const depth = new Map<string, number>();
  for (const key of sorted) {
    if (!isNode(key)) continue;
    depth.set(key, Math.max(0, ...into.get(key)!.filter(isNode).map((from) => depth.get(from)! + 1)));
  }
  const deepest = Math.max(0, ...depth.values());
  // Each node box goes as late as it can: just before its nearest reader, so
  // wires stay short. In reverse topological order, its readers are placed first.
  const column = new Map<string, number>();
  for (const key of [...sorted].reverse()) {
    if (!isNode(key)) continue;
    const readBy = out.get(key)!;
    column.set(key, readBy.length === 0 ? deepest : Math.min(...readBy.map((to) => (isNode(to) ? column.get(to)! : deepest + 1) - 1)));
  }
  const firstNode = sources.length > 0 ? 2 : 1;
  for (const b of boxes.values()) {
    b.column = b.kind === "source" ? 0
      : b.kind === "input" ? firstNode - 1
      : b.kind === "node" ? firstNode + column.get(b.key)!
      : firstNode + deepest + 1;
  }
  // Rows: down each column, by group, then in evaluation order.
  const rank = (b: Box) => (b.group === undefined ? 0 : groups.indexOf(b.group)) * 1e6 + (place.get(b.key) ?? 0);
  const columns = firstNode + deepest + 2;
  for (let c = 0; c < columns; c++) {
    [...boxes.values()].filter((b) => b.column === c).sort((a, b) => rank(a) - rank(b)).forEach((b, i) => (b.row = i));
  }

  return { boxes: [...boxes.values()], wires: [...wires.values()].map((w) => ({ ...w })), groups, columns,
    ops: new Map(program.order.map((entry) => [entry.id, entry.node.op as string])) };
}
