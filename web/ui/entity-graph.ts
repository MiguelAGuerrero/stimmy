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

import { createState, step, type Blend, type Patch } from "../../src/core/index.ts";
import { buildNodes, coloursOf, isWithin, componentKind, componentProperties, isExpressionUse, type EntityDefinition, type ExpressionDefinition, type ExpressionUse, type Feeds, type Json, type LiveEntity, type NodeDefinition, type PropertyType, type Registry, type Shape } from "../../src/scene/index.ts";

/** Where something is written in a definition: keys and indices from its top. */
export type Path = readonly (string | number)[];

/** One of a feed's parts: an expression or preset it uses, or its last step if it uses none. */
export interface FeedPart {
  /** Its id among the feeds' nodes. */
  readonly id: string;
  readonly kind: "expression" | "preset" | "op";
  /** The expression or preset's name, or the step written out ("× −1"). */
  readonly name: string;
  /** What a person calls it: its label in the library, else its name; a step in words ("reversed"). */
  readonly label: string;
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

/** A step in plain words, for a person: "reversed", "scaled by 2". */
function inWords(node: NodeDefinition): string {
  if ("op" in node) {
    const n = node as Record_;
    if (node.op === "multiply" && n.b === -1) return "reversed";
    if (node.op === "multiply" && n.b === 1) return "as it is";
    if (node.op === "multiply" && typeof n.b === "number") return `scaled by ${n.b}`;
    if (node.op === "add" && typeof n.b === "number") return `shifted by ${n.b}`;
    return String(node.op);
  }
  return "moods";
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
export function feedRows(live: LiveEntity, registry?: Registry): FeedRow[] {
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
      if (isExpressionUse(node)) parts.push({ id, kind: "expression", name: node.expression, label: registry?.expressions?.[node.expression]?.label ?? node.expression });
      else if ("preset" in node && !QUIET.has(node.preset)) parts.push({ id, kind: "preset", name: node.preset, label: registry?.presets[node.preset]?.label ?? node.preset });
      for (const ref of stringsIn(node as Json)) {
        const read = nodeOf(ref, ids);
        if (read !== undefined && read !== id) visit(read);
        else if (read === undefined && live.hears.includes(ref) && !parameters.has(ref) && !causes.includes(ref)) causes.push(ref);
      }
    };
    const start = nodeOf(giver, ids);
    if (start !== undefined) visit(start);
    else if (!causes.includes(giver)) causes.push(giver);
    if (parts.length === 0 && start !== undefined) parts.push({ id: start, kind: "op", name: describe(nodes[start]!), label: inWords(nodes[start]!) });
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
      } else if (typeof use.behaviour === "string") {
        path = ["racks", rack, "moves", k];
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

  return { feeds: feedRows(live, registry), drivers: [...drivers, ...ownDrivers, ...rackDrivers], columns: columnsOf(live, cells, coloursOf(live.definition, registry)), cells };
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
  // Read as written: a knob ("$fall") where a number goes is read as text, as a reference would be.
  return Object.entries(definition.nodes as Readonly<Record<string, NodeDefinition>>).map(([id, node]) => {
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

// ---------------------------------------------------------------- knobs (docs/mockups/graph-daw.html)

/** A property as a knob: one per property of a component, a colour's three channels as one. */
export interface Knob {
  /** Its property, or for a colour its first channel. */
  readonly property: string;
  readonly channels?: readonly string[];
  readonly component: string;
  /** What a person calls it: its kind's label for it, else its name. */
  readonly label: string;
  readonly about?: string;
  readonly type: PropertyType | "colour";
  /** Its rest; for a colour, each channel's. */
  readonly rest: number;
  readonly rests?: readonly number[];
  readonly min?: number;
  readonly max?: number;
  /** It goes round, as an angle does: a motion may take it on for ever (where a ring starts). */
  readonly wraps?: boolean;
}

/** A page of knobs: a component's. */
export interface KnobPage {
  readonly component: string;
  readonly kind: string;
  readonly knobs: readonly Knob[];
}

/**
 * The knobs of `live`, a page per component in the order written: each of its
 * kind's properties, a colour as one. Its place (x, y, scale) shows only when
 * something drives it, or `everyPlace` asks for it (the Inspector's lanes).
 */
export function knobPages(live: LiveEntity, registry: Registry, everyPlace = false): KnobPage[] {
  const driven = new Set(live.entity.patch.links.map((link) => link.to));
  const place = new Set(Object.keys(registry.place ?? {}));
  return Object.entries(live.definition.components ?? {}).map(([component, use]) => {
    const kind = componentKind(use, registry);
    const properties = componentProperties(use, registry);
    const colours = new Set(kind.colours ?? []);
    const knobs: Knob[] = [];
    const done = new Set<string>();
    for (const [key, property] of Object.entries(properties)) {
      if (done.has(key)) continue;
      const dot = key.lastIndexOf(".");
      const colour = dot > 0 && colours.has(key.slice(0, dot)) ? key.slice(0, dot) : undefined;
      if (colour !== undefined) {
        const keys = ["l", "c", "h"].map((channel) => `${colour}.${channel}`);
        for (const k of keys) done.add(k);
        knobs.push({
          property: `${component}.${keys[0]}`, channels: keys.map((k) => `${component}.${k}`), component, label: kind.colourLabels?.[colour] ?? colour,
          type: "colour", rest: properties[keys[0]!]!.rest, rests: keys.map((k) => properties[k]!.rest),
        });
        continue;
      }
      done.add(key);
      const id = `${component}.${key}`;
      if (place.has(key) && !driven.has(id) && !everyPlace) continue;
      knobs.push({
        property: id, component, label: property.label ?? key, type: property.type, rest: property.rest,
        ...(property.about === undefined ? {} : { about: property.about }),
        ...(property.range === undefined ? {} : { min: property.range.min, max: property.range.max }),
        ...(property.wraps === true ? { wraps: true } : {}),
      });
    }
    return { component, kind: use.kind, knobs };
  });
}

/** The cells of `graph` on `knob`, from any driver or from `driver`. */
export function cellsOn(graph: EntityGraph, knob: Knob, driver?: string): Cell[] {
  const properties = knob.channels ?? [knob.property];
  return graph.cells.filter((cell) => properties.includes(cell.property) && (driver === undefined || cell.driver === driver));
}

/** How far a new connection moves a knob: half its rest, or a quarter of its range; a colour, all the way. */
export function defaultDepth(knob: Knob): number {
  if (knob.type === "colour") return 1;
  if (knob.type === "angle") return 60;
  if (knob.rest > 0 && knob.type === "length") return +(knob.rest / 2).toFixed(2);
  const span = knob.min !== undefined && knob.max !== undefined ? knob.max - knob.min : 1;
  return +(span / 4).toFixed(3);
}

/** Where a driver's new link is read from, if it can have one: a parameter by name, an own node or rack by what its links read. */
function fromOf(live: LiveEntity, graph: EntityGraph, driver: Driver): string | undefined {
  if (driver.kind === "parameter") return driver.key;
  const cell = graph.cells.find((c) => c.driver === driver.key);
  if (cell !== undefined) return live.entity.patch.links[cell.link]!.from;
  return driver.kind === "node" ? driver.key : undefined;
}

/** Whether `driver` can be connected to `knob` from the editor. */
export function canConnect(live: LiveEntity, graph: EntityGraph, driver: Driver, knob: Knob): boolean {
  if (cellsOn(graph, knob, driver.key).length > 0) return false;
  if (driver.kind === "rack") {
    const use = ((live.definition.racks ?? {}) as Readonly<Record<string, Record_>>)[driver.key];
    if (use !== undefined && isRecord(use.drives)) return knob.type !== "colour";
    // A behaviour moves only its component and what hangs off it.
    if (use !== undefined && typeof use.behaviour === "string") return isWithin(live.definition, String(use.on), knob.component);
  }
  return fromOf(live, graph, driver) !== undefined;
}

/**
 * `live`'s definition with `driver` connected to `knob`, by `defaultDepth`: a
 * link added where the driver's links are written (the entity's own links, a
 * rack's links, or a rack's `drives`). A colour gets a mix of each channel
 * toward the colour opposite its rest. Undefined if it cannot be connected.
 */
export function connect(live: LiveEntity, graph: EntityGraph, driver: Driver, knob: Knob): EntityDefinition | undefined {
  if (!canConnect(live, graph, driver, knob)) return undefined;
  const definition = live.definition;
  const depth = defaultDepth(knob);
  let where: Path = ["links"];
  if (driver.kind === "rack") {
    const use = ((definition.racks ?? {}) as Readonly<Record<string, Record_>>)[driver.key]!;
    if (isRecord(use.drives)) return writeAt(definition, ["racks", driver.key, "drives", knob.property], depth);
    where = typeof use.behaviour === "string" ? ["racks", driver.key, "moves"] : ["racks", driver.key, "links"];
  }
  // A behaviour's moves name no source: they read its output.
  const from: Record<string, string> = where[where.length - 1] === "moves" ? {} : { from: fromOf(live, graph, driver)! };
  const added: Json[] = [];
  if (knob.channels !== undefined) {
    const [l, c, h] = knob.rests!;
    const toward = [l!, Math.max(c!, 0.15), h! + 180];
    knob.channels.forEach((to, i) => added.push({ ...from, to, scale: depth, blend: "mix", toward: +toward[i]!.toFixed(4) }));
  } else added.push({ ...from, to: knob.property, scale: depth });
  const existing = valueIn(definition as unknown as Json, where);
  return writeAt(definition, where, [...(Array.isArray(existing) ? existing : []), ...added]);
}

/** `definition` without these cells' links: removed from their lists, or their `drives` key deleted. */
export function disconnect(definition: EntityDefinition, cells: readonly Cell[]): EntityDefinition {
  let edited = definition;
  const byList = new Map<string, { list: Path; at: Set<number> }>();
  for (const cell of cells) {
    const last = cell.path[cell.path.length - 1];
    if (typeof last === "number") {
      const list = cell.path.slice(0, -1);
      const key = JSON.stringify(list);
      if (!byList.has(key)) byList.set(key, { list, at: new Set() });
      byList.get(key)!.at.add(last);
    } else edited = writeAt(edited, cell.path, undefined);
  }
  for (const { list, at } of byList.values()) {
    const items = valueIn(edited as unknown as Json, list);
    if (Array.isArray(items)) edited = writeAt(edited, list, items.filter((_, i) => !at.has(i)) as Json);
  }
  return edited;
}

/** The value at `path` in `value`, if there is one. */
function valueIn(value: Json | undefined, path: Path): Json | undefined {
  let at: Json | undefined = value;
  for (const key of path) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string, Json>)[String(key)];
  }
  return at;
}

// ---------------------------------------------------------------- a response, worked out

/** What a feed row does over a few seconds: what came in, what each part gave, and the parameter. */
export interface Example {
  readonly seconds: number;
  /** The time of each sample. */
  readonly times: readonly number[];
  /** Each input given, by name, at each sample. */
  readonly inputs: Readonly<Record<string, readonly number[]>>;
  /** Each part's output, by its id, at each sample. */
  readonly parts: Readonly<Record<string, readonly number[]>>;
  readonly parameter: readonly number[];
  /** Each watched reference (what starts a handle's time), at each sample. */
  readonly watched: Readonly<Record<string, readonly number[]>>;
}

/** How long an example runs. */
export const EXAMPLE_SECONDS = 4.5;

/**
 * An example of an input of `shape`, at `t` seconds: a moment is two beats, a
 * full one then a soft one, each one step long; a span is held at full, then
 * lighter, then let go; a level rises and falls; a direction leans one way and
 * back. Strength is the value: what the example shows is what it changes.
 */
export function exampleInput(shape: Shape, t: number, dt: number): number {
  const at = (when: number) => t >= when && t < when + dt;
  if (shape === "moment") return at(0.2) ? 1 : at(1.4) ? 0.5 : 0;
  if (shape === "span") return t >= 0.2 && t < 2 ? 1 : t >= 2 && t < 3.2 ? 0.5 : 0;
  if (shape === "direction") return Math.sin(Math.max(0, t - 0.2) * Math.PI / 1.4) * (t < 3 ? 1 : 0);
  return t < 0.2 ? 0 : t < 1.2 ? (t - 0.2) : t < 2.2 ? 1 - (t - 1.2) : 0;
}

/** The inputs a row's example plays: the moments and spans it reads, else everything it reads that is an input. */
export function playedBy(row: FeedRow, shapeOf: (input: string) => Shape | undefined): string[] {
  const given = row.causes.filter((cause) => shapeOf(cause) !== undefined);
  const sharp = given.filter((cause) => shapeOf(cause) === "moment" || shapeOf(cause) === "span");
  return sharp.length > 0 ? sharp : given;
}

/**
 * Run `feeds` alone on an example of `row`'s causes, as the engine would (it
 * is pure, so this is the same calculation): the inputs it plays (playedBy)
 * get their example, every other input 0. `shapeOf` names each input's shape
 * (the vocabulary); `watch` lists references to record as well.
 */
export function exampleOf(feeds: Feeds, row: FeedRow, registry: Registry, shapeOf: (input: string) => Shape | undefined, watch: readonly string[] = [], seconds = EXAMPLE_SECONDS, dt = 1 / 60): Example {
  const count = Math.floor(seconds / dt + 1e-9) + 1;
  const inputs = Object.fromEntries(playedBy(row, shapeOf).map((cause) => [cause, Array.from({ length: count }, (_, i) => exampleInput(shapeOf(cause)!, i * dt, dt))]));
  return runOn(feeds, row, registry, inputs, dt, watch);
}

/** What `row` gives, run on `inputs` (one value a step, every `dt`), and what each part and watched reference was. */
export function runOn(feeds: Feeds, row: FeedRow, registry: Registry, inputs: Readonly<Record<string, readonly number[]>>, dt: number, watch: readonly string[] = []): Example {
  const patch: Patch = { properties: {}, nodes: buildNodes(feeds.nodes, registry), links: [] };
  const state = createState(patch);
  const count = Math.max(0, ...Object.values(inputs).map((values) => values.length));
  const outOf = (part: FeedPart) => {
    if (part.kind !== "expression") return part.id;
    const first = Object.keys(expressionNamed(part.name, registry)?.outputs ?? {})[0];
    return first === undefined ? part.id : `${part.id}.${first}`;
  };
  const times: number[] = [];
  const parts: Record<string, number[]> = Object.fromEntries(row.parts.map((part) => [part.id, [] as number[]]));
  const watched: Record<string, number[]> = Object.fromEntries(watch.map((ref) => [ref, [] as number[]]));
  const watching = Object.keys(watched);
  const parameter: number[] = [];
  const giver = feeds.gives[row.parameter]!;
  for (let i = 0; i < count; i++) {
    const now: Record<string, number> = {};
    for (const [cause, values] of Object.entries(inputs)) now[cause] = values[i] ?? 0;
    step(patch, state, now, dt);
    times.push(i * dt);
    for (const part of row.parts) parts[part.id]!.push(state.nodes[outOf(part)]?.output ?? 0);
    for (const ref of watching) watched[ref]!.push(state.nodes[ref]?.output ?? now[ref] ?? 0);
    parameter.push(state.nodes[giver]?.output ?? 0);
  }
  return { seconds: (count - 1) * dt, times, inputs, parts, parameter, watched };
}

// ---------------------------------------------------------------- handles

/**
 * A setting of one of a row's expressions, drawn on its diagram: a time as a
 * span from what starts it, a curve as a point on the span it bends.
 */
export interface Handle {
  /** The part (the expression's use) and the knob. */
  readonly part: string;
  readonly key: string;
  readonly kind: "time" | "curve";
  /** Its value now, and the expression's own. */
  readonly value: number | string;
  readonly original: number | string;
  readonly min?: number;
  /** For a time: the reference whose firing starts it, as the running feeds name it. */
  readonly starts?: string;
  /** For a curve: the time handle's key whose span it bends. */
  readonly bends?: string;
}

/** The handles of `row`: each time and curve knob its expressions say where to draw (`starts`, `bends`). */
export function handlesOf(feeds: Feeds, row: FeedRow, registry: Registry): Handle[] {
  const out: Handle[] = [];
  for (const part of row.parts) {
    if (part.kind !== "expression") continue;
    const definition = expressionNamed(part.name, registry);
    const use = feeds.nodes[part.id];
    if (definition === undefined || use === undefined || !isExpressionUse(use)) continue;
    for (const [key, knob] of Object.entries(definition.knobs ?? {})) {
      const value = (use.knobs?.[key] ?? knob.default) as Json;
      if (knob.starts !== undefined && typeof value === "number" && typeof knob.default === "number") {
        // An input of the expression is read where its use is fed from; anything else is one of its own nodes.
        const fed = Object.hasOwn(definition.inputs, knob.starts) ? use.in?.[knob.starts] : `${part.id}.${knob.starts}`;
        if (typeof fed !== "string") continue;
        out.push({ part: part.id, key, kind: "time", value, original: knob.default, starts: fed, ...(knob.min === undefined ? {} : { min: knob.min }) });
      } else if (knob.bends !== undefined && typeof value === "string" && typeof knob.default === "string") {
        out.push({ part: part.id, key, kind: "curve", value, original: knob.default, bends: knob.bends });
      }
    }
  }
  return out;
}

/** `feeds` with one knob of one use set (or, undefined, back to the expression's own). */
export function feedsWith(feeds: Feeds, part: string, key: string, value: Json | undefined): Feeds {
  const use = feeds.nodes[part] as ExpressionUse;
  const knobs: Record<string, Json> = { ...(use.knobs ?? {}) };
  if (value === undefined) delete knobs[key];
  else knobs[key] = value;
  const { knobs: _, ...rest } = use;
  const next: ExpressionUse = Object.keys(knobs).length > 0 ? { ...rest, knobs } : rest;
  return { ...feeds, nodes: { ...feeds.nodes, [part]: next as NodeDefinition } };
}

/** `feeds` with every handle of `row` back to its expression's own. */
export function feedsAsWritten(feeds: Feeds, handles: readonly Handle[]): Feeds {
  return handles.reduce((at, handle) => feedsWith(at, handle.part, handle.key, undefined), feeds);
}

/** The steps at which `values` fires: where it rises above 0. */
export function firings(values: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) if (values[i]! > 0 && (i === 0 || values[i - 1]! <= 0)) out.push(i);
  return out;
}

/**
 * The firings of what starts a time handle at which the time acts: from each
 * firing, the run carries on with the time changed a little, and the time acts
 * there if the answer moves before the next firing. A build and a spring back
 * are both started when the hold changes; this tells the changes each shapes.
 * `example` must have been run on `feeds` with `handle.starts` watched, every
 * `dt`.
 */
export function actsAt(feeds: Feeds, row: FeedRow, registry: Registry, handle: Handle, example: Example, dt: number): number[] {
  const fired = firings(example.watched[handle.starts!] ?? []);
  if (fired.length === 0) return [];
  const patch: Patch = { properties: {}, nodes: buildNodes(feeds.nodes, registry), links: [] };
  const nudged: Patch = { properties: {}, nodes: buildNodes(feedsWith(feeds, handle.part, handle.key, (handle.value as number) * 1.25).nodes, registry), links: [] };
  const giver = feeds.gives[row.parameter]!;
  const inputsAt = (i: number) => Object.fromEntries(Object.entries(example.inputs).map(([cause, values]) => [cause, values[i] ?? 0]));
  // The run as it was, kept just before each firing.
  const state = createState(patch);
  const before = new Map<number, typeof state>();
  for (let i = 0; i <= fired[fired.length - 1]!; i++) {
    if (fired.includes(i)) before.set(i, structuredClone(state));
    step(patch, state, inputsAt(i), dt);
  }
  const acts: number[] = [];
  fired.forEach((f, k) => {
    const until = fired[k + 1] ?? example.parameter.length;
    const from = before.get(f)!;
    for (let i = f; i < until; i++) {
      step(nudged, from, inputsAt(i), dt);
      if (Math.abs((from.nodes[giver]?.output ?? 0) - example.parameter[i]!) > 1e-4) { acts.push(f); return; }
    }
  });
  return acts;
}
