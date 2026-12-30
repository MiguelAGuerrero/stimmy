// The Graph's model (docs/mockups/graph-editor.html): what an entity does, as
// the editor shows it. Pure: no DOM, so it can be tested.
//
//   feeds    one row per motion something plays: the scene's inputs it
//            comes from (causes), the motions it passes through (parts),
//            the last of them itself, and what it moves
//   drivers  the rows of the modulation matrix: its racks, assigned or not,
//            its own nodes that drive a property, and what a template is
//            given as it is spawned (its parameters)
//   columns  the matrix's columns: every property, its component first
//   cells    a link: which row drives which column, by how much and how, and
//            where in the definition it is written, to edit it
//
// It reads the entity's definition (data) and its running patch, for which
// link is which; the page reads live values through the indices it gives.

import { createState, step, type Blend, type Patch } from "../../src/core/index.ts";
import { SENDS, buildAdds, buildNodes, coloursOf, isBehaviour, isWithin, componentKind, componentProperties, effectProperties, isExpressionUse, type EntityDefinition, type ExpressionDefinition, type ExpressionUse, type Feeds, type Json, type LiveEntity, type NodeDefinition, type PropertyType, type RackDefinition, type Registry, type Shape, type BehaviourUse } from "../../src/scene/index.ts";

/** Where something is written in a definition: keys and indices from its top. */
export type Path = readonly (string | number)[];

/** One of the motions a row passes through. */
export interface FeedPart {
  /** What the entity calls it: its rack. */
  readonly id: string;
  /** The motion in the library. */
  readonly name: string;
  /** What a person calls that: its label in the library, else its name. */
  readonly label: string;
}

export interface FeedRow {
  /** The motion the row is of, by its rack. */
  readonly name: string;
  /** The scene's inputs that play it, straight or through others, in the order met. */
  readonly causes: readonly string[];
  /** What it passes through, first to last: itself last. */
  readonly parts: readonly FeedPart[];
  /** The scene's inputs it reads itself, not through another motion. */
  readonly direct: readonly string[];
  /** The other motions that play it. */
  readonly by: readonly string[];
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
  /** Those motions as nodes to run by themselves, each giving its first output. */
  readonly played: Feeds;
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

/** A node written out in a few words. */
function describe(node: NodeDefinition): string {
  if ("op" in node) {
    const n = node as Record_;
    if (node.op === "multiply" && typeof n.b === "number") return `× ${n.b < 0 ? `−${-n.b}` : n.b}`;
    if (node.op === "add" && typeof n.b === "number") return `${n.b < 0 ? "−" : "+"} ${Math.abs(n.b)}`;
    return String(node.op);
  }
  return "states";
}

/** A behaviour as a use of its motion, without what is added to its controls. */
export const useOfBehaviour = (use: BehaviourUse): ExpressionUse => ({ expression: use.behaviour, ...(use.in === undefined ? {} : { in: use.in }), ...(use.knobs === undefined ? {} : { knobs: use.knobs }) });

/** The motions `racks` runs, as nodes on their own, what is added to their controls with them; each gives its first output. */
export function playedFeeds(definition: EntityDefinition, racks: readonly string[], registry: Registry): Feeds {
  const nodes: Record<string, NodeDefinition> = {};
  const gives: Record<string, string> = {};
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    if (!isBehaviour(use) || !racks.includes(rack)) continue;
    const added = buildAdds(use, registry, rack);
    Object.assign(nodes, added.nodes);
    nodes[rack] = useOfBehaviour({ ...use, ...(use.in === undefined && use.adds === undefined ? {} : { in: { ...use.in, ...added.in } }) });
    gives[rack] = `${rack}.${use.moves[0]?.from ?? Object.keys(registry.expressions?.[use.behaviour]?.outputs ?? {})[0]}`;
  }
  // The entity's own nodes they read (a shake as strong as an excitement), and what those read.
  const own = definition.nodes as Readonly<Record<string, NodeDefinition>>;
  const ids = new Set(Object.keys(own));
  const visit = (node: NodeDefinition) => {
    for (const ref of stringsIn((isExpressionUse(node) ? node.in ?? {} : node) as Json)) {
      const id = nodeOf(ref, ids);
      if (id === undefined || Object.hasOwn(nodes, id)) continue;
      nodes[id] = own[id]!;
      visit(own[id]!);
    }
  };
  for (const node of Object.values(nodes)) visit(node);
  return { nodes, gives };
}

/** The rows of `live`: each motion one of the scene's inputs plays, straight or through others, with what it comes from and through. */
export function feedRows(live: LiveEntity, registry: Registry): FeedRow[] {
  const { nodes, gives } = playedFeeds(live.definition, live.racks, registry);
  const ids = new Set(Object.keys(nodes));
  const rows: FeedRow[] = [];
  for (const name of Object.keys(gives)) {
    const causes: string[] = [];
    const parts: FeedPart[] = [];
    const direct: string[] = [];
    const by: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string, own: boolean) => {
      if (seen.has(id)) return;
      seen.add(id);
      const node = nodes[id]!;
      const read = isExpressionUse(node) ? Object.values(node.in ?? {}) : stringsIn(node as Json);
      for (const ref of read) {
        if (typeof ref !== "string") continue;
        const from = nodeOf(ref, ids);
        if (from !== undefined) {
          const other = Object.hasOwn(gives, from) && from !== name;
          if (own && other && !by.includes(from)) by.push(from);
          visit(from, own && !other);
        } else if (live.hears.includes(ref)) {
          if (!causes.includes(ref)) causes.push(ref);
          if (own && !direct.includes(ref)) direct.push(ref);
        }
      }
      if (isExpressionUse(node) && Object.hasOwn(gives, id)) parts.push({ id, name: node.expression, label: registry.expressions?.[node.expression]?.label ?? node.expression });
    };
    visit(name, true);
    if (causes.length > 0) rows.push({ name, causes, direct, by, parts: [...parts.filter((part) => part.id !== name), ...parts.filter((part) => part.id === name)] });
  }
  return rows;
}

/** What an event feeds: a motion that takes its input, and those that one plays in turn. */
export interface Fed {
  readonly row: FeedRow;
  /** The other inputs it reads beside the event ("amount"). */
  readonly beside: readonly string[];
  readonly plays: readonly Fed[];
}

/**
 * `rows` by the event that plays each: every tap or hold a motion reads
 * itself, or, where it reads none, the motions that play it; one played by
 * neither is under each of the levels it follows. Events first met first.
 */
export function byEvent(rows: readonly FeedRow[], shapeOf: (input: string) => Shape | undefined): { event: string; fed: Fed[] }[] {
  const acts = (input: string) => shapeOf(input) === "moment" || shapeOf(input) === "span";
  const events = new Map<string, Fed[]>();
  const under = (row: FeedRow, on: readonly string[]): readonly Fed[] =>
    rows.filter((r) => !r.direct.some(acts) && r.by.includes(row.name) && !on.includes(r.name))
      .map((r) => ({ row: r, beside: r.direct, plays: under(r, [...on, r.name]) }));
  for (const row of rows) {
    const played = row.direct.filter(acts);
    const placed = played.length > 0 ? played : row.by.some((name) => rows.some((r) => r.name === name)) ? [] : row.direct;
    for (const event of placed) {
      const list = events.get(event) ?? [];
      events.set(event, [...list, { row, beside: row.direct.filter((input) => input !== event && !placed.includes(input)), plays: under(row, [row.name]) }]);
    }
  }
  return [...events].map(([event, fed]) => ({ event, fed }));
}

/**
 * The properties the motion `rack` moves: by its own moves, by links that
 * read it, and through the entity's own nodes (a pulse that quickens a clock
 * that turns a wheel). What it plays has a row of its own.
 */
export function movedBy(live: LiveEntity, rack: string): string[] {
  const { patch, linkRacks } = live.entity;
  const own = live.definition.nodes as Readonly<Record<string, NodeDefinition>>;
  const reached = new Set([rack]);
  const reads = (value: Json) => stringsIn(value).some((ref) => nodeOf(ref, reached) !== undefined);
  for (let more = true; more; ) {
    more = false;
    for (const [id, node] of Object.entries(own)) {
      if (reached.has(id) || !reads(node as Json)) continue;
      reached.add(id);
      more = true;
    }
  }
  return patch.links.flatMap((link, i) => linkRacks?.[i] === rack || (linkRacks?.[i] ?? null) === null && typeof link.from === "string" && nodeOf(link.from, reached) !== undefined ? [link.to] : []);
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
      // A copy's fixed offset is a link from a number: nothing drives it.
      if (typeof link.from !== "string") return;
      path = ["links", i];
      driver = Object.hasOwn(parameters, link.from) ? link.from : ownNode(link.from, definition);
      if (!known.has(driver)) {
        known.add(driver);
        ownDrivers.push({ key: driver, kind: "node", node: driver });
      }
    } else {
      // A component's motions are edited in it; what one plays of whatever a path holds, in the group's Played section.
      if (!Object.hasOwn(offered, rack) || Object.hasOwn(definition.holding ?? {}, rack)) return;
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

  return { feeds: feedRows(live, registry), played: playedFeeds(live.definition, live.racks, registry), drivers: [...rackDrivers, ...ownDrivers, ...drivers], columns: columnsOf(live, cells, coloursOf(live.definition, registry)), cells };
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

// ---------------------------------------------------------------- motions

/** A motion use found in a definition: where, and the use itself. */
export interface FoundUse {
  /** Where it is written in the entity's definition ("racks", "pulse"). */
  readonly path: Path;
  readonly id: string;
  readonly use: ExpressionUse;
}

/** Every motion use written in `definition`: its nodes, and its racks, each one's own nodes and itself if it is one. */
export function usesIn(definition: EntityDefinition): FoundUse[] {
  const found: FoundUse[] = [];
  const scan = (nodes: unknown, path: Path) => {
    if (!isRecord(nodes)) return;
    for (const [id, node] of Object.entries(nodes)) {
      if (isRecord(node) && isExpressionUse(node as NodeDefinition)) found.push({ path: [...path, id], id, use: node as unknown as ExpressionUse });
    }
  };
  scan(definition.nodes, ["nodes"]);
  for (const [rack, use] of Object.entries((definition.racks ?? {}) as Readonly<Record<string, Record_>>)) {
    scan(use.nodes, ["racks", rack, "nodes"]);
    if (isBehaviour(use as unknown as RackDefinition)) found.push({ path: ["racks", rack], id: rack, use: useOfBehaviour(use as unknown as BehaviourUse) });
  }
  return found;
}

/** How many uses of the motion `name` the given definitions hold: who would see a change to its inside. */
export function usersOf(name: string, definitions: readonly EntityDefinition[]): number {
  return definitions.reduce((sum, definition) => sum + usesIn(definition).filter((found) => found.use.expression === name).length, 0);
}

/** One part inside a motion: its id, what it is, and what feeds it. */
export interface InsidePart {
  readonly id: string;
  readonly kind: "expression" | "preset" | "states" | "op";
  readonly name: string;
  /** What it reads, by port where it has ports ("start ← beat"). */
  readonly reads: readonly { readonly port?: string; readonly from: string }[];
}

/** The parts of a motion's inside, in the order written. */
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

/** The motion a use names, from the registry; undefined if there is none. */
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
  /** A count: whole numbers only. */
  readonly whole?: boolean;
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
 * something drives it, or `everyPlace` asks for it (All, and the Timeline).
 */
export function knobPages(live: LiveEntity, registry: Registry, everyPlace = false): KnobPage[] {
  const driven = new Set(live.entity.patch.links.map((link) => link.to));
  const place = new Set(Object.keys(registry.place ?? {}));
  // What is inside a component is changed where the component is.
  return Object.entries(live.definition.components ?? {}).filter(([, use]) => use.inside !== true).map(([component, use]) => {
    const kind = componentKind(use, registry);
    const properties = componentProperties(use, registry);
    const colours = new Set(kind.colours ?? []);
    const knobs: Knob[] = [];
    const done = new Set<string>();
    for (const [key, property] of Object.entries(properties)) {
      if (done.has(key) || property.inner === true) continue;
      // When it sends, once it does.
      if (key === SENDS && use.properties?.[SENDS] === undefined && !driven.has(`${component}.${SENDS}`)) continue;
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
        ...(property.whole === true ? { whole: true } : {}),
      });
    }
    return { component, kind: use.kind, knobs };
  });
}

/** The knobs of the entity's effects, a page each by the effect's name. */
export function effectKnobs(definition: EntityDefinition, registry: Registry): Knob[] {
  return Object.entries(definition.effects ?? {}).flatMap(([effect, use]) =>
    Object.entries(effectProperties(use, registry)).map(([key, property]): Knob => ({
      property: `${effect}.${key}`, component: effect, label: property.label ?? key, type: property.type, rest: property.rest,
      ...(property.range === undefined ? {} : { min: property.range.min, max: property.range.max }),
      ...(property.wraps === true ? { wraps: true } : {}),
      ...(property.whole === true ? { whole: true } : {}),
    })));
}

/** What the motion `rack` moves, as a person calls each: "size", "brightness"; a property on no page of `pages`, by its name. */
export function reachedBy(live: LiveEntity, pages: readonly KnobPage[], rack: string): string[] {
  const moved = new Set(movedBy(live, rack));
  const out = new Set<string>();
  for (const page of pages) {
    for (const knob of page.knobs) {
      const keys = knob.channels ?? [knob.property];
      if (!keys.some((key) => moved.has(key))) continue;
      out.add(knob.label);
      for (const key of keys) moved.delete(key);
    }
  }
  // A root's effects, and an entity's own properties.
  for (const property of moved) if (!pages.some((page) => property.startsWith(`${page.component}.`))) out.add(property.replace(".", " "));
  return [...out];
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
    const first = Object.keys(expressionNamed(part.name, registry)?.outputs ?? {})[0];
    return first === undefined ? part.id : `${part.id}.${first}`;
  };
  const times: number[] = [];
  const parts: Record<string, number[]> = Object.fromEntries(row.parts.map((part) => [part.id, [] as number[]]));
  const watched: Record<string, number[]> = Object.fromEntries(watch.map((ref) => [ref, [] as number[]]));
  const watching = Object.keys(watched);
  const parameter: number[] = [];
  const giver = feeds.gives[row.name]!;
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
 * A setting of one of a row's motions, drawn on its diagram: a time as a
 * span from what starts it, a curve as a point on the span it bends.
 */
export interface Handle {
  /** The part (the motion's use) and the knob. */
  readonly part: string;
  readonly key: string;
  readonly kind: "time" | "curve";
  /** Its value now, and the motion's own. */
  readonly value: number | string;
  readonly original: number | string;
  readonly min?: number;
  /** For a time: the reference whose firing starts it, as the running feeds name it. */
  readonly starts?: string;
  /** For a curve: the time handle's key whose span it bends. */
  readonly bends?: string;
}

/** The handles of `row`: each time and curve knob its motions say where to draw (`starts`, `bends`). */
export function handlesOf(feeds: Feeds, row: FeedRow, registry: Registry): Handle[] {
  const out: Handle[] = [];
  for (const part of row.parts) {
    const definition = expressionNamed(part.name, registry);
    const use = feeds.nodes[part.id];
    if (definition === undefined || use === undefined || !isExpressionUse(use)) continue;
    for (const [key, knob] of Object.entries(definition.knobs ?? {})) {
      const value = (use.knobs?.[key] ?? knob.default) as Json;
      if (knob.starts !== undefined && typeof value === "number" && typeof knob.default === "number") {
        // An input of the motion is read where its use is fed from; anything else is one of its own nodes.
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

/** `feeds` with one knob of one use set (or, undefined, back to the motion's own). */
export function feedsWith(feeds: Feeds, part: string, key: string, value: Json | undefined): Feeds {
  const use = feeds.nodes[part] as ExpressionUse;
  const knobs: Record<string, Json> = { ...(use.knobs ?? {}) };
  if (value === undefined) delete knobs[key];
  else knobs[key] = value;
  const { knobs: _, ...rest } = use;
  const next: ExpressionUse = Object.keys(knobs).length > 0 ? { ...rest, knobs } : rest;
  return { ...feeds, nodes: { ...feeds.nodes, [part]: next as NodeDefinition } };
}

/** `feeds` with every handle of `row` back to its motion's own. */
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
  const giver = feeds.gives[row.name]!;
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
