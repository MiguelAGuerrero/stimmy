// The Graph's model (docs/mockups/graph-editor.html): what an entity does, as
// the editor shows it. Pure: no DOM, so it can be tested.
//
//   feeds    one row per parameter its feeds give: the scene's inputs it comes
//            from (causes), the expressions and presets it passes through
//            (parts), and the parameter
//   drivers  the rows of the modulation matrix: its parameters, then what it
//            does of its own accord (its own nodes that drive a property, and
//            its racks, assigned or not)
//   columns  the matrix's columns: every property, its component first
//   cells    a link: which row drives which column, by how much and how, and
//            where in the definition it is written, to edit it
//
// It reads the entity's definition (data) and its running patch, for which
// link is which; the page reads live values through the indices it gives.

import type { Blend } from "../../src/core/index.ts";
import { coloursOf, isExpressionUse, type EntityDefinition, type ExpressionDefinition, type ExpressionUse, type Json, type LiveEntity, type NodeDefinition, type Registry } from "../../src/scene/index.ts";

/** Where something is written in a definition: keys and indices from its top. */
export type Path = readonly (string | number)[];

/** One of a feed's parts: an expression or preset it uses, or its last step if it uses none. */
export interface FeedPart {
  /** Its id among the feeds' nodes. */
  readonly id: string;
  readonly kind: "expression" | "preset" | "op";
  /** The expression or preset's name, or the step written out ("× −1"). */
  readonly name: string;
}

export interface FeedRow {
  readonly parameter: string;
  /** The scene's inputs it reads, in the order met. */
  readonly causes: readonly string[];
  readonly parts: readonly FeedPart[];
}

export type DriverKind = "parameter" | "node" | "rack";

export interface Driver {
  /** A parameter's name, an own node's id, or a rack's name. */
  readonly key: string;
  readonly kind: DriverKind;
  readonly about?: string;
  /** For a rack: whether it is assigned now. */
  readonly assigned?: boolean;
  /** Where its value is read: a node of the running patch (an own node, a library rack's id). */
  readonly node?: string;
}

export interface Column {
  /** Its property, or for a colour the first of its channels. */
  readonly property: string;
  /** For a colour: its three channels (".l", ".c", ".h"), shown as one column. */
  readonly channels?: readonly string[];
  /** The component it belongs to, or none for the entity's own. */
  readonly component?: string;
  /** Its name within its component ("radius"), or the whole name. */
  readonly label: string;
}

export interface Cell {
  /** The link's index in the running patch, and in `State.links`. */
  readonly link: number;
  readonly driver: string;
  readonly property: string;
  readonly amount: number;
  readonly blend: Blend;
  readonly toward?: number;
  /** Where the link is written, and whether its blend may change (a rack's `drives` only add). */
  readonly path: Path;
  readonly blends: boolean;
}

export interface EntityGraph {
  readonly feeds: readonly FeedRow[];
  readonly drivers: readonly Driver[];
  readonly columns: readonly Column[];
  readonly cells: readonly Cell[];
}

type Record_ = Readonly<Record<string, Json>>;
const isRecord = (value: unknown): value is Record_ => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every string in a value, in order. */
function stringsIn(value: Json, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsIn(item as Json, out);
  else if (isRecord(value)) for (const item of Object.values(value)) stringsIn(item, out);
  return out;
}

/** The node among `ids` that `ref` reads: itself, or the longest dotted prefix of it ("pulse" of "pulse.amount"). */
function nodeOf(ref: string, ids: ReadonlySet<string>): string | undefined {
  const bare = ref.split("=")[0]!;
  for (let at = bare.length; at > 0; at = bare.lastIndexOf(".", at - 1)) {
    const id = bare.slice(0, at);
    if (ids.has(id)) return id;
  }
  return undefined;
}

/** A node written out in a few words, for a feed that uses no expression or preset. */
function describe(node: NodeDefinition): string {
  if ("op" in node) {
    const n = node as Record_;
    if (node.op === "multiply" && typeof n.b === "number") return `× ${n.b < 0 ? `−${-n.b}` : n.b}`;
    if (node.op === "add" && typeof n.b === "number") return `${n.b < 0 ? "−" : "+"} ${Math.abs(n.b)}`;
    return String(node.op);
  }
  return "states";
}

/** Presets that only turn an input into moments: not worth a box of their own. */
const QUIET = new Set(["gate"]);

/** The feed rows of `live`: for each parameter its feeds give, what it comes from and through. */
export function feedRows(live: LiveEntity): FeedRow[] {
  const feeds = live.feeds;
  if (feeds === undefined) return [];
  const nodes = feeds.nodes as Readonly<Record<string, NodeDefinition>>;
  const ids = new Set(Object.keys(nodes));
  const parameters = new Set(Object.keys(live.entity.exposes.parameters ?? {}));
  const rows: FeedRow[] = [];
  for (const [parameter, giver] of Object.entries(feeds.gives)) {
    const causes: string[] = [];
    const parts: FeedPart[] = [];
    const seen = new Set<string>();
    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const node = nodes[id]!;
      if (isExpressionUse(node)) parts.push({ id, kind: "expression", name: node.expression });
      else if ("preset" in node && !QUIET.has(node.preset)) parts.push({ id, kind: "preset", name: node.preset });
      for (const ref of stringsIn(node as Json)) {
        const read = nodeOf(ref, ids);
        if (read !== undefined && read !== id) visit(read);
        else if (read === undefined && live.hears.includes(ref) && !parameters.has(ref) && !causes.includes(ref)) causes.push(ref);
      }
    };
    const start = nodeOf(giver, ids);
    if (start !== undefined) visit(start);
    else if (!causes.includes(giver)) causes.push(giver);
    if (parts.length === 0 && start !== undefined) parts.push({ id: start, kind: "op", name: describe(nodes[start]!) });
    rows.push({ parameter, causes, parts });
  }
  return rows;
}

/** The entity's node that a link from `from` comes out of: itself or its dotted prefix, if it is one. */
function ownNode(from: string, definition: EntityDefinition): string {
  return nodeOf(from, new Set(Object.keys(definition.nodes))) ?? from;
}

/** The entity graph of `live`: its feeds, and its modulation matrix. */
export function entityGraph(live: LiveEntity, registry: Registry): EntityGraph {
  const { definition, entity } = live;
  const parameters = entity.exposes.parameters ?? {};
  const drivers: Driver[] = Object.entries(parameters).map(([key, p]) => ({ key, kind: "parameter" as const, ...(p.about === undefined ? {} : { about: p.about }) }));
  const known = new Set(drivers.map((d) => d.key));

  // The running patch's links, in order: the definition's own, then each
  // assigned rack's, as `instantiate` recorded (linkRacks).
  const owners = entity.linkRacks ?? entity.patch.links.map(() => null);
  const offered = (definition.racks ?? {}) as Readonly<Record<string, Record_>>;
  const counts = new Map<string, number>();
  const cells: Cell[] = [];
  const ownDrivers: Driver[] = [];
  entity.patch.links.forEach((link, i) => {
    const rack = owners[i];
    let driver: string;
    let path: Path;
    let blends = true;
    if (rack === null || rack === undefined) {
      path = ["links", i];
      driver = Object.hasOwn(parameters, link.from) ? link.from : ownNode(link.from, definition);
      if (!known.has(driver)) {
        known.add(driver);
        ownDrivers.push({ key: driver, kind: "node", node: driver });
      }
    } else {
      driver = rack;
      const k = counts.get(rack) ?? 0;
      counts.set(rack, k + 1);
      const use = offered[rack]!;
      if (isRecord(use.drives)) {
        path = ["racks", rack, "drives", Object.keys(use.drives)[k]!];
        blends = false;
      } else {
        path = ["racks", rack, "links", k];
      }
    }
    cells.push({
      link: i, driver, property: link.to, amount: link.scale, blend: link.blend ?? "add",
      ...(link.toward === undefined ? {} : { toward: link.toward }), path, blends,
    });
  });
  const rackDrivers: Driver[] = Object.entries(offered).map(([key, use]) => ({
    key, kind: "rack" as const, assigned: live.racks.includes(key),
    ...(typeof use.about === "string" ? { about: use.about } : {}),
    ...(typeof use.id === "string" ? { node: use.id } : {}),
  }));

  return { feeds: feedRows(live), drivers: [...drivers, ...ownDrivers, ...rackDrivers], columns: columnsOf(live, cells, coloursOf(live.definition, registry)), cells };
}

/**
 * The matrix's columns: each property something drives, in the patch's order,
 * a colour (as its kind names it) as one column. Properties nothing drives (a
 * component's place, most often) are left out until something does.
 */
function columnsOf(live: LiveEntity, cells: readonly Cell[], colours: readonly string[]): Column[] {
  const components = new Set(Object.keys(live.definition.components ?? {}));
  const properties = Object.keys(live.entity.patch.properties);
  const driven = new Set(cells.map((cell) => cell.property));
  const columns: Column[] = [];
  const done = new Set<string>();
  for (const property of properties) {
    if (done.has(property)) continue;
    const dot = property.indexOf(".");
    const component = dot > 0 && components.has(property.slice(0, dot)) ? property.slice(0, dot) : undefined;
    const label = component === undefined ? property : property.slice(dot + 1);
    const colour = colours.find((name) => property.startsWith(`${name}.`));
    const channels = colour === undefined ? [] : ["l", "c", "h"].map((channel) => `${colour}.${channel}`);
    if (channels.length === 3 && channels.every((channel) => properties.includes(channel))) {
      for (const channel of channels) done.add(channel);
      if (!channels.some((channel) => driven.has(channel))) continue;
      const name = label.slice(0, -2);
      columns.push({ property: channels[0]!, channels, label: name, ...(component === undefined ? {} : { component }) });
      continue;
    }
    done.add(property);
    if (!driven.has(property)) continue;
    columns.push({ property, label, ...(component === undefined ? {} : { component }) });
  }
  return columns;
}

/** The cells of `graph` in `column`, from `driver`. */
export function cellsAt(graph: EntityGraph, driver: string, column: Column): Cell[] {
  const properties = column.channels ?? [column.property];
  return graph.cells.filter((cell) => cell.driver === driver && properties.includes(cell.property));
}

// ---------------------------------------------------------------- expressions

/** An expression use found in a definition: where, and the use itself. */
export interface FoundUse {
  /** Where it is written in the entity's definition ("feeds", "nodes", ...). */
  readonly path: Path;
  readonly id: string;
  readonly use: ExpressionUse;
}

/** Every expression use written in `definition`: its nodes, its feeds' and its racks'. */
export function usesIn(definition: EntityDefinition): FoundUse[] {
  const found: FoundUse[] = [];
  const scan = (nodes: unknown, path: Path) => {
    if (!isRecord(nodes)) return;
    for (const [id, node] of Object.entries(nodes)) {
      if (isRecord(node) && isExpressionUse(node as NodeDefinition)) found.push({ path: [...path, id], id, use: node as unknown as ExpressionUse });
    }
  };
  scan(definition.nodes, ["nodes"]);
  scan(definition.feeds?.nodes, ["feeds", "nodes"]);
  for (const [rack, use] of Object.entries((definition.racks ?? {}) as Readonly<Record<string, Record_>>)) scan(use.nodes, ["racks", rack, "nodes"]);
  return found;
}

/** How many uses of the expression `name` the given definitions hold: who would see a change to its inside. */
export function usersOf(name: string, definitions: readonly EntityDefinition[]): number {
  return definitions.reduce((sum, definition) => sum + usesIn(definition).filter((found) => found.use.expression === name).length, 0);
}

/** One part inside an expression: its id, what it is, and what feeds it. */
export interface InsidePart {
  readonly id: string;
  readonly kind: "expression" | "preset" | "states" | "op";
  readonly name: string;
  /** What it reads, by port where it has ports ("start ← beat"). */
  readonly reads: readonly { readonly port?: string; readonly from: string }[];
}

/** The parts of an expression's inside, in the order written. */
export function insideOf(definition: ExpressionDefinition): InsidePart[] {
  const ids = new Set(Object.keys(definition.nodes));
  const ports = new Set(Object.keys(definition.inputs));
  const named = (ref: string) => {
    const id = nodeOf(ref, ids);
    return id !== undefined || ports.has(ref) ? ref : undefined;
  };
  return Object.entries(definition.nodes).map(([id, node]) => {
    if (isExpressionUse(node)) {
      const reads = Object.entries(node.in ?? {}).map(([port, from]) => ({ port, from: String(from) }));
      return { id, kind: "expression" as const, name: node.expression, reads };
    }
    const reads = [...new Set(stringsIn(node as Json).map(named).filter((ref): ref is string => ref !== undefined && nodeOf(ref, ids) !== id))].map((from) => ({ from }));
    if ("preset" in node) return { id, kind: "preset" as const, name: node.preset, reads };
    if ("states" in node) return { id, kind: "states" as const, name: "states", reads };
    return { id, kind: "op" as const, name: describe(node), reads };
  });
}

// ---------------------------------------------------------------- editing

/** `definition` with `value` written at `path` (undefined removes it). Arrays and records are copied on the way. */
export function writeAt(definition: EntityDefinition, path: Path, value: Json | undefined): EntityDefinition {
  const set = (at: Json | undefined, depth: number): Json | undefined => {
    if (depth === path.length) return value;
    const key = path[depth]!;
    if (Array.isArray(at) && typeof key === "number") return at.map((item, i) => (i === key ? set(item as Json, depth + 1) : item)) as Json;
    const record: Record<string, Json> = isRecord(at) ? { ...at } : {};
    const next = set(record[String(key)], depth + 1);
    if (next === undefined) delete record[String(key)];
    else record[String(key)] = next;
    return record;
  };
  return set(definition as unknown as Json, 0) as unknown as EntityDefinition;
}

/** `definition` with a cell's link changed: its amount, or how it blends (a mix moving toward `toward`). */
export function editCell(definition: EntityDefinition, cell: Cell, change: { amount?: number; blend?: Blend; toward?: number }): EntityDefinition {
  if (!cell.blends) return change.amount === undefined ? definition : writeAt(definition, cell.path, change.amount);
  let edited = definition;
  if (change.amount !== undefined) edited = writeAt(edited, [...cell.path, "scale"], change.amount);
  if (change.blend !== undefined) edited = writeAt(edited, [...cell.path, "blend"], change.blend === "add" ? undefined : change.blend);
  const blend = change.blend ?? cell.blend;
  if (blend === "mix") edited = writeAt(edited, [...cell.path, "toward"], change.toward ?? cell.toward ?? 0);
  else if (change.blend !== undefined) edited = writeAt(edited, [...cell.path, "toward"], undefined);
  return edited;
}

/** The expression a use names, from the registry; undefined if there is none. */
export function expressionNamed(name: string, registry: Registry): ExpressionDefinition | undefined {
  const all = registry.expressions ?? {};
  return Object.hasOwn(all, name) ? all[name] : undefined;
}
