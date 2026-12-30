// The scene: what runs together, as plain data, and one step of it all. A
// `SceneDefinition` names
//
//   entities   each with its definition and the racks assigned to it
//   templates  entities made many times: a pool of instances, woken by routes
//   routes     what events cause (see routes.ts)
//   inputs     the inputs it defines: each one's shape and shaping (inputs.ts)
//
// An entity hears the scene's inputs its nodes and racks read (a tap plays its
// pulse). It may also have feeds: nodes, stepped before it, that turn a tap or
// a sound into its parameters; its placement may replace them.
//
// Every entity has a position, in CSS pixels with y pointing down, relative
// to its parent if it names one (the parent is written on the child, so the
// entities form a tree), else to the scene's origin. An instance of a
// template takes as its parent the entity whose event spawned it, and its
// template's position is relative to that: rings follow the circle.
//
// It survives a JSON round trip. `createScene` checks it as data from JSON
// needs (names, the tree, finite positions, routes) and makes it run: each
// entity instantiated with its own state, each template's pool made up front.
//
// One frame goes through fixed phases, in this order:
//
//   1. signals   the page says what happened: the hand, keys, sources and
//                sounds each give signals, broadcast or aimed (inputs.ts)
//   2. step      `stepScene` delivers the signals, and what routes gave last
//                step, to every entity that listens; shapes each input that
//                has shaping; steps each entity's feeds, then the entity, in
//                the order listed (a repeated placement's copies together,
//                as lanes of one program: core/lanes.ts); then every live
//                instance of every template
//   3. events    it collects every entity's and instance's events, tagged with
//                who announced them; an instance whose life is up announces
//                "ended", and so, a step later, does one a spawn cut short
//   4. route     it applies the routes: their effects wait for the next step
//   5. place     if a route spawned an instance (or `moveEntity` moved an
//                entity), it works out every entity's and live instance's
//                position in the scene, from its own and its parents'
//   6. render    the page draws each entity from its surface, where it is placed
//
// No entity reads another during a step, so the order of phase 2 never
// changes the result.

import { carryLanes, carryState, compile, createLanes, createState, finiteInput, finish, isSettled, laneOutput, lanesSettled, LanesDiffer, laneView, step, stepLanes, type Lanes, type Pieces, type Source, type State } from "../core/index.ts";
import { buildRack, expandRepeats, instantiate, instantiating, eventRules, type Entity, type EntityDefinition, type Feeds, type Parameter, type Registry } from "./entity.ts";
import type { LibraryEntry } from "./arrange.ts";
import type { OwnFunctions } from "./formula.ts";
import { registryOf } from "./named.ts";
import { collectEvents, type EventRule } from "./events.ts";
import { createBars, stepBars, type Bars } from "./bars.ts";
import { createBeat, stepBeat, type Beat, type BeatDefinition } from "./beat.ts";
import { clear, createPool, isLive, nextToWake, stepPool, wake, type Pool } from "./pool.ts";
import { CLEARED, ENDED, givenValue, WAKE, type Route, type Routed, type SceneEvent, type SpawnRoute } from "./routes.ts";
import { heardAnywhere, mergeBy, rangeOfShape, reaches, shapingPatch, SHAPES, SIGNAL, type InputDefinitions, type Signal } from "./inputs.ts";
import type { Patch } from "../core/index.ts";
import { buildNodes, layout } from "./entity.ts";
import { travel, type Sent, type Reached, type Reaching } from "./reach.ts";
import { copiesNow, within } from "./where.ts";
import { isStill, lean, leaning, type Leaning, type Touching } from "./touched.ts";

/** A point in the scene, in CSS pixels; y points down. */
export interface Position {
  readonly x: number;
  readonly y: number;
}

/** One entity in a scene: what it is, which of its racks are assigned, and where it is. */
export interface Placement {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  /** Relative to its parent, or to the scene's origin if it has none. */
  readonly position: Position;
  /** The entity it belongs to and moves with. */
  readonly parent?: string;
  /** What the editor calls it ("small circle"), if not its name in the scene. */
  readonly label?: string;
  /** What feeds its parameters here, in place of its definition's; null for none. */
  readonly feeds?: Feeds | null;
  /** Placed many times, in a pattern (`PlacementRepeat`): each copy an entity of its own. */
  readonly repeat?: PlacementRepeat;
}

/**
 * A placement made many times, in a pattern round its position
 * (docs/visuals-gaps.md, point 1): a hexagonal field `rings` deep, a ring of
 * `count` at `radius`, or a grid. Each copy is an entity of its own, named
 * "<name> 1", "<name> 2" ..., so a tap lands on one copy and a broadcast
 * reaches them all. Each copy is told where it is, as parameters it may
 * expose and its feeds give: `index` (0 to count − 1), `share` (index /
 * count), `out` (0 at the middle to 1 at the edge) and `around` (its
 * direction from the middle, a share of a turn clockwise from the right).
 */
export type PlacementRepeat =
  | { readonly layout: "hex"; readonly rings: number; readonly gap: number }
  | { readonly layout: "ring"; readonly count: number; readonly radius: number }
  | { readonly layout: "grid"; readonly columns: number; readonly rows: number; readonly gap: number };

/** What each copy of a repeated placement is told, by parameter name. */
export const COPY_PARAMETERS = ["index", "share", "out", "around"] as const;

/**
 * An entity made many times: `size` instances, each live for `life` seconds
 * once woken. Each instance's parent is the entity whose event woke it, and
 * `position` is relative to that parent.
 */
export interface Template {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  readonly position: Position;
  readonly size: number;
  readonly life: number;
  /** What the editor calls it, if not its name in the scene. */
  readonly label?: string;
}

/** A scene as plain data. */
export interface SceneDefinition {
  readonly entities: Readonly<Record<string, Placement>>;
  readonly templates?: Readonly<Record<string, Template>>;
  readonly routes?: readonly Route[];
  /** Components of its own, by name: used anywhere in it and nowhere else, over the library's of the same name (named.ts). */
  readonly components?: Readonly<Record<string, LibraryEntry>>;
  /** Formulas of its own, by name: what each takes, and the formula. */
  readonly formulas?: OwnFunctions;
  /** The inputs it defines, by name. An input an entity listens to that is not here is private to it. */
  readonly inputs?: InputDefinitions;
  /** Its beat: how fast it goes, and what sets it (beat.ts). One of a second without it. */
  readonly beat?: BeatDefinition;
  /**
   * The entity that stands for the scene as a whole, by its name in
   * `entities` (docs/effects-plan.md): it has no components, and its effects
   * act on the finished picture. It steps and listens like any other.
   */
  readonly root?: string;
}

/** An entity as it runs in a scene. Replaced, not changed, when its racks change. */
export interface LiveEntity {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  readonly position: Position;
  readonly parent?: string;
  readonly label?: string;
  readonly entity: Entity;
  readonly rules: readonly EventRule[];
  readonly state: State;
  /** The feeds its placement gave, if any, in place of its definition's (null: none). */
  readonly placedFeeds?: Feeds | null;
  /** What feeds it, as placed: the placement's, else its definition's. */
  readonly feeds?: Feeds;
  /** Its feeds, running: their patch and memory. */
  readonly feed?: { readonly patch: Patch; readonly state: State };
  /** The scene's inputs its feeds read, and its parameters: everything it listens to. */
  readonly hears: readonly string[];
}

/** A template as it runs: its entity, the pool of its instances, and each instance's parent and place. */
export interface LiveTemplate {
  readonly definition: EntityDefinition;
  readonly label?: string;
  /** How many instances it has: the pool's size. */
  readonly size: number;
  readonly entity: Entity;
  readonly rules: readonly EventRule[];
  readonly pool: Pool;
  readonly position: Position;
  /** Each instance's parent: the entity whose event last woke it. */
  readonly parents: (string | undefined)[];
  /** The route that last woke each instance, if it follows its parent in anything. */
  readonly following: (SpawnRoute | undefined)[];
  /** Each instance's position in the scene, worked out when it is spawned or its parent moves; stale while it rests. */
  readonly placed: Position[];
}

/** A property as a group's copies have it: a value a copy, or with a stride of 0 one for all. */
interface ExposedColumn {
  readonly name: string;
  readonly values: Float64Array;
  readonly stride: 0 | 1;
}

/**
 * The copies of a repeated placement, running as lanes of one program
 * (docs/performance-plan.md, B): their patches step as one, and each copy's
 * `state` (and its feeds') in `entities` is a view of its lane.
 */
export interface LiveGroup {
  /** What the editor calls the group, if not its name: the repeated placement's label. */
  readonly label?: string;
  /** The copies' names, in lane order. */
  readonly copies: readonly string[];
  readonly lanes: Lanes;
  /** Their feeds, as lanes, if they have any. */
  readonly feed?: Lanes;
  /** Each property they expose, and its column: for reading a copy's surface without its view (`exposedInto`). */
  readonly exposed: readonly ExposedColumn[];
  /** Those of them that something moves: the rest stay as they are for as long as the group does. */
  readonly moving: readonly ExposedColumn[];
}

export interface Scene {
  readonly registry: Registry;
  /** Each repeated placement whose copies run as lanes, by its name. */
  readonly groups: Record<string, LiveGroup>;
  /** Each copy in a group: the group and its lane. */
  readonly copies: Record<string, { readonly group: string; readonly lane: number }>;
  /** In the order the definition lists them, which is the order they step in. */
  readonly entities: Record<string, LiveEntity>;
  readonly templates: Readonly<Record<string, LiveTemplate>>;
  readonly routes: readonly Route[];
  readonly inputs: InputDefinitions;
  /** The time everything in it shares (beat.ts). */
  readonly beat: Beat;
  /** What was played, on that beat (bars.ts). */
  readonly bars: Bars;
  /** The entity that stands for the scene as a whole, if it names one. */
  readonly root?: string;
  /** Signals routes gave during the last step, each aimed at its entity, delivered on the next. */
  pending: Signal[];
  /** Each shaped input's stream, by entity and input: its shaping's patch and memory. */
  readonly shaped: Record<string, Record<string, { readonly patch: Patch; readonly state: State }>>;
  /** What is on its way through the entities' groups, by entity and by group and input. */
  readonly reaching: Record<string, Record<string, Reaching>>;
  /** The looks of the entities' layouts that follow the touch, by entity and layout. */
  readonly leaning: Record<string, Record<string, Leaning>>;
  /** Instances a spawn cut short during the last step: each announces "ended" on the next. */
  cut: { readonly entity: string; readonly instance: number }[];
  /** Seconds the scene has run: every event is stamped with it. */
  time: number;
  /** Every entity's position in the scene, worked out when the scene is made, on every move and on every spawn. */
  readonly placed: Record<string, Position>;
}

/** What one step produced: every event, and what the routes did with them. */
export interface SceneStep {
  readonly events: readonly SceneEvent[];
  readonly routed: readonly Routed[];
}

const NO_INPUTS: Readonly<Record<string, number>> = {};
const ORIGIN: Position = { x: 0, y: 0 };

/** The feeds of a placement: its own, none if it says null, else its definition's. */
function feedsOf(placement: { readonly definition: EntityDefinition; readonly feeds?: Feeds | null }): Feeds | undefined {
  return placement.feeds === null ? undefined : placement.feeds ?? placement.definition.feeds;
}

/** Feeds as a patch of their own: their nodes, built; no properties. */
export function feedPatch(feeds: Feeds, registry: Registry): Patch {
  return { properties: {}, nodes: buildNodes(feeds.nodes, registry), links: [] };
}

/** The inputs a patch reads: every reference that names no node of it. */
export function inputsRead(patch: Patch): string[] {
  const names = new Set<string>();
  const note = (source: Source) => {
    if (source.kind === "input") names.add(source.name);
  };
  for (const entry of compile(patch).order) {
    Object.values(entry.sources).forEach(note);
    for (const phase of entry.group?.phases.values() ?? []) {
      for (const one of phase.steps) Object.values(one.sources).forEach(note);
      note(phase.output);
    }
    for (const trigger of entry.group?.triggers ?? []) note(trigger.when);
  }
  return [...names];
}

/** Check feeds against the entity they feed: each gives a parameter it has, from a node they have. */
function checkFeeds(who: string, feeds: Feeds, definition: EntityDefinition, patch: Patch): void {
  const parameters = definition.exposes.parameters ?? {};
  for (const [parameter, node] of Object.entries(feeds.gives)) {
    if (!Object.hasOwn(parameters, parameter)) throw new Error(`the feeds of "${who}" give "${parameter}", which is not one of its parameters`);
    if (!Object.hasOwn(patch.nodes ?? {}, node)) throw new Error(`the feeds of "${who}" give "${parameter}" from "${node}", which is not one of their nodes`);
  }
}

/**
 * What an entity listens to: its parameters, the scene's inputs its feeds
 * read, and those it reads itself, in its nodes, its links and the racks it
 * runs. A bare name that names nothing of its own is one of the scene's
 * inputs; a dotted one is part of a motion that is switched off, which
 * gives nothing.
 */
function hearsOf(definition: EntityDefinition, feed: Patch | undefined, patch: Patch): string[] {
  const heard = new Set(Object.keys(definition.exposes.parameters ?? {}));
  for (const name of feed === undefined ? [] : inputsRead(feed)) heard.add(name);
  // What a group's copies each hear for themselves (reach.ts) is given from the input itself.
  for (const { input } of definition.reached?.inputs ?? []) heard.add(input);
  // Nor does the engine play a voice that is touched (web/audio/played.ts): it only needs to be told of.
  for (const use of Object.values(definition.components ?? {})) for (const input of use.hears ?? []) heard.add(input);
  const own = [...patch.links.flatMap((link) => (typeof link.from === "string" ? [link.from] : [])), ...inputsRead(patch)];
  for (const name of own) {
    if (/^[~@]|[.=]/.test(name) || [patch.nodes, patch.properties, definition.racks].some((names) => names !== undefined && Object.hasOwn(names, name))) continue;
    heard.add(name);
  }
  return [...heard];
}

function live(written: Placement, registry: Registry, state?: (patch: Entity["patch"]) => State, feedState?: (patch: Patch) => State, name = "an entity"): LiveEntity {
  return finish(living(written, registry, state, feedState, name));
}
/** The same, a piece at a time. */
function* living(written: Placement, registry: Registry, state?: (patch: Entity["patch"]) => State, feedState?: (patch: Patch) => State, name = "an entity"): Pieces<LiveEntity> {
  const placement = written.definition.repeats === undefined && written.definition.arrangements === undefined ? written : { ...written, definition: expandRepeats(written.definition, registry) };
  yield;
  const entity = yield* instantiating(placement.definition, placement.racks, registry);
  yield;
  const feeds = feedsOf(placement);
  let feed: LiveEntity["feed"];
  if (feeds !== undefined) {
    const patch = feedPatch(feeds, registry);
    checkFeeds(name, feeds, placement.definition, patch);
    feed = { patch, state: feedState === undefined ? createState(patch) : feedState(patch) };
  }
  return {
    definition: placement.definition,
    racks: [...placement.racks],
    position: placement.position,
    ...(placement.parent === undefined ? {} : { parent: placement.parent }),
    ...(placement.label === undefined ? {} : { label: placement.label }),
    ...(placement.feeds === undefined ? {} : { placedFeeds: placement.feeds }),
    entity,
    rules: eventRules(entity),
    state: state === undefined ? createState(entity.patch) : state(entity.patch),
    ...(feeds === undefined ? {} : { feeds, feed }),
    hears: hearsOf(placement.definition, feed?.patch, entity.patch),
  };
}

/** Check that no name is both an entity and a template. */
function checkNames(definition: SceneDefinition): void {
  for (const name of Object.keys(definition.templates ?? {})) {
    if (Object.hasOwn(definition.entities, name)) throw new Error(`"${name}" is both an entity and a template`);
  }
}

/** Whether a definition makes anything to be seen or heard. */
const hasComponents = (definition: EntityDefinition): boolean =>
  Object.keys({ ...definition.components, ...definition.repeats, ...definition.arrangements }).length > 0;

/** Check that `name`, `definition`, keeps to what a root may be, and that only a root has effects. */
function checkEffects(name: string, definition: EntityDefinition, root: string | undefined): void {
  if (name === root) {
    if (hasComponents(definition)) throw new Error(`"${name}" is the scene's root, which has no components: place them in an entity of their own`);
  } else if (Object.keys(definition.effects ?? {}).length > 0) {
    throw new Error(`"${name}" has effects, which only a scene's root can have so far`);
  }
}

/** Check the scene's root and its entities' effects, as written: before a repeated placement's copies are made. */
function checkRoot(definition: SceneDefinition): void {
  const { root, entities } = definition;
  if (root !== undefined) {
    const placement = Object.hasOwn(entities, root) ? entities[root] : undefined;
    if (placement === undefined) throw new Error(`the scene's root "${root}" is not one of its entities`);
    if (placement.repeat !== undefined) throw new Error(`the scene's root "${root}" is repeated: a scene has one`);
    if (placement.parent !== undefined) throw new Error(`the scene's root "${root}" belongs to "${placement.parent}": a root belongs to nothing`);
  }
  for (const [name, one] of Object.entries({ ...entities, ...definition.templates })) checkEffects(name, one.definition, root);
}

/** Check that every parent is an entity, and that no entity is its own ancestor. */
function checkTree(entities: Readonly<Record<string, Placement>>): void {
  for (const [name, placement] of Object.entries(entities)) {
    const seen = new Set([name]);
    for (let parent = placement.parent; parent !== undefined; parent = entities[parent]!.parent) {
      if (!Object.hasOwn(entities, parent)) throw new Error(`"${name}" belongs to "${parent}", which is not an entity`);
      // The walk from `name` has come back to `parent`: it is the one in the cycle, `name` may only lead to it.
      if (seen.has(parent)) throw new Error(`"${parent}" is its own ancestor${parent === name ? "" : ` (reached from "${name}")`}`);
      seen.add(parent);
    }
  }
}

/** Check that `position` has a finite x and y: JSON can bring a missing one, and NaN would hide the entity. */
function checkPosition(name: string, position: Position | undefined): void {
  if (typeof position !== "object" || position === null) throw new Error(`"${name}" has no position`);
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    throw new Error(`"${name}" is at (${position.x}, ${position.y}): x and y must be finite numbers`);
  }
}

/** Phase 5: every entity's and live instance's position in the scene. */
function place(scene: Scene): void {
  const placed: Record<string, Position> = {};
  const at = (name: string): Position => {
    const known = placed[name];
    if (known !== undefined) return known;
    const entity = scene.entities[name]!;
    const parent = entity.parent === undefined ? ORIGIN : at(entity.parent);
    return (placed[name] = { x: parent.x + entity.position.x, y: parent.y + entity.position.y });
  };
  for (const name in scene.entities) scene.placed[name] = at(name);
  for (const name in scene.templates) {
    const template = scene.templates[name]!;
    const { pool } = template;
    for (let i = 0; i < pool.instances.length; i++) {
      if (!isLive(pool, pool.instances[i]!)) continue;
      const spawner = template.parents[i];
      const parent = spawner === undefined ? ORIGIN : placed[spawner]!;
      template.placed[i] = { x: parent.x + template.position.x, y: parent.y + template.position.y };
    }
  }
}


/** The events an entity's definition could ever announce, with every rack it offers assigned: each with the names of the values it carries. */
type PossibleEvents = ReadonlyMap<string, readonly string[]>;

/**
 * The events `definition` could ever announce: its own and every offered
 * rack's. Read from the definition, building only the library racks it names.
 */
function possibleEvents(definition: EntityDefinition, registry: Registry): PossibleEvents {
  const events = new Map<string, readonly string[]>();
  const add = (all: Readonly<Record<string, { readonly carry?: Readonly<Record<string, string>> }>> | undefined) => {
    for (const [name, event] of Object.entries(all ?? {})) events.set(name, Object.keys(event.carry ?? {}));
  };
  add(definition.exposes.events);
  for (const rack of Object.values(definition.racks ?? {})) add("rack" in rack ? buildRack(rack, registry).events : "map" in rack ? undefined : rack.events);
  return events;
}

/** What a route may name: entities and templates, by their definitions. */
interface Named {
  readonly entities: Readonly<Record<string, { readonly definition: EntityDefinition; readonly feeds?: Feeds | null; readonly racks?: readonly string[] }>>;
  readonly templates: Readonly<Record<string, { readonly definition: EntityDefinition }>>;
}

/**
 * Check that a route names things that exist: who it listens to, an event
 * they could announce (with any of their racks), and either the template it
 * spawns, whose every input (but "wake") the event carries, or the entity and
 * declared input it gives, with a value the event carries or a number in the
 * input's range. `eventsOf` gives the possible events of an entity or template.
 */
function checkRoute(route: Route, named: Named, eventsOf: (name: string) => PossibleEvents, registry: Registry): void {
  const { entities, templates } = named;
  const what = `the route from "${route.from}" on "${route.on}"`;
  if (["spawn", "give", "clear"].filter((does) => does in route).length !== 1) throw new Error(`${what} must do one thing: spawn, give or clear`);
  const isTemplate = Object.hasOwn(templates, route.from);
  if (!Object.hasOwn(entities, route.from) && !isTemplate) throw new Error(`${what} listens to "${route.from}", which is not an entity or template`);
  const carried = isTemplate && route.on === ENDED ? [] : eventsOf(route.from).get(route.on);
  if (carried === undefined) throw new Error(`${what}: "${route.from}" never announces "${route.on}"`);
  if ("spawn" in route) {
    const template = Object.hasOwn(templates, route.spawn) ? templates[route.spawn] : undefined;
    if (template === undefined) throw new Error(`${what} spawns "${route.spawn}", which is not a template`);
    for (const input of Object.keys(template.definition.exposes.parameters ?? {})) {
      if (input !== WAKE && input !== CLEARED && !carried.includes(input)) throw new Error(`${what} spawns "${route.spawn}", which takes "${input}", but "${route.on}" does not carry it`);
    }
    for (const input of route.follows ?? []) {
      if (isTemplate) throw new Error(`${what} follows "${input}", but only what an entity spawns can follow it`);
      if (!carried.includes(input)) throw new Error(`${what} follows "${input}", which "${route.on}" does not carry`);
      if (!Object.hasOwn(template.definition.exposes.parameters ?? {}, input)) throw new Error(`${what} follows "${input}", which "${route.spawn}" does not take`);
    }
  } else if ("clear" in route) {
    if (!Object.hasOwn(templates, route.clear)) throw new Error(`${what} clears "${route.clear}", which is not a template`);
    if (isTemplate) throw new Error(`${what} clears "${route.clear}", but only an entity clears what it spawned`);
    if (route.over !== undefined && !(Number.isFinite(route.over) && route.over >= 0)) throw new Error(`${what} clears over ${route.over} seconds: it must be 0 or more`);
  } else {
    const { to, input, value } = route.give;
    const target = Object.hasOwn(entities, to) ? entities[to] : undefined;
    if (target === undefined) throw new Error(`${what} gives to "${to}", which is not an entity`);
    const inputs = target.definition.exposes.parameters;
    const feeds = feedsOf(target);
    // With every rack it offers, assigned or not: which run changes nothing here.
    const hears = hearsOf(target.definition, feeds === undefined ? undefined : feedPatch(feeds, registry), instantiate(target.definition, Object.keys(target.definition.racks ?? {}), registry).patch);
    if (!hears.includes(input)) throw new Error(`${what} gives "${input}", which "${to}" does not take`);
    if (typeof value === "string") {
      if (!carried.includes(value)) throw new Error(`${what} gives "${value}", which "${route.on}" does not carry`);
    } else {
      const range = inputs?.[input];
      if (!Number.isFinite(value)) throw new Error(`${what} gives ${value}, which is not a number`);
      if (range !== undefined && (value < range.min || value > range.max)) {
        throw new Error(`${what} gives ${value}, outside "${input}"'s range ${range.min} to ${range.max}`);
      }
    }
  }
}


/** Possible events by name, each source's worked out once. */
function eventsBy(named: Named, registry: Registry): (name: string) => PossibleEvents {
  const known = new Map<string, PossibleEvents>();
  return (name) => {
    let events = known.get(name);
    if (events === undefined) {
      const source = Object.hasOwn(named.entities, name) ? named.entities[name]! : named.templates[name]!;
      known.set(name, (events = possibleEvents(source.definition, registry)));
    }
    return events;
  };
}

/**
 * Check the inputs the scene defines: each has a known shape, and a shaping
 * that builds; and every entity or template listens to a defined input over
 * the range its shape gives.
 */
function checkInputs(definition: SceneDefinition, registry: Registry): void {
  const inputs = definition.inputs ?? {};
  for (const [name, input] of Object.entries(inputs)) {
    if (!SHAPES.includes(input.shape)) throw new Error(`the input "${name}" has the shape "${input.shape}", which is not one of ${SHAPES.join(", ")}`);
    const patch = shapingPatch(input, (nodes) => buildNodes(nodes, registry));
    if (patch !== undefined) createState(patch);
  }
  const listeners = { ...definition.entities, ...(definition.templates ?? {}) };
  for (const [who, { definition: entity }] of Object.entries(listeners)) {
    for (const [name, range] of Object.entries(entity.exposes.parameters ?? {})) {
      const input = Object.hasOwn(inputs, name) ? inputs[name] : undefined;
      if (input === undefined) continue;
      const shaped = rangeOfShape(input.shape);
      if (range.min !== shaped.min || range.max !== shaped.max) {
        throw new Error(`"${who}" listens to "${name}" from ${range.min} to ${range.max}, but a ${input.shape} goes from ${shaped.min} to ${shaped.max}`);
      }
    }
  }
}

/** How a scene runs; for tests that compare one way with another. */
export interface SceneOptions {
  /** Run a repeated placement's copies as lanes of one program (true by default). */
  readonly lanes?: boolean;
}

/** The scene `definition`, running: every entity built and given a fresh state, every pool made. */
export function createScene(written: SceneDefinition, registry: Registry, options: SceneOptions = {}): Scene {
  return finish(creatingScene(written, registry, options));
}

/** The same, a piece at a time: for a page that is drawing another meanwhile. */
export function* creatingScene(written: SceneDefinition, library: Registry, options: SceneOptions = {}): Pieces<Scene> {
  const registry = registryOf(written, library);
  checkRoot(written);
  // Repeats made first: from here on every placement and definition is plain.
  const definition = expandScene(written, library);
  yield;
  // Names first: a name that is both would otherwise be misread by the checks below.
  checkNames(definition);
  checkTree(definition.entities);
  for (const [name, placement] of Object.entries(definition.entities)) checkPosition(name, placement.position);
  const named: Named = { entities: definition.entities, templates: definition.templates ?? {} };
  const eventsOf = eventsBy(named, registry);
  for (const [name, template] of Object.entries(definition.templates ?? {})) {
    checkPosition(name, template.position);
    if (eventsOf(name).has(ENDED)) throw new Error(`the template "${name}" announces "${ENDED}" itself, which each instance announces when its life is up`);
  }
  for (const route of definition.routes ?? []) checkRoute(route, named, eventsOf, registry);
  checkInputs(definition, registry);
  const entities: Record<string, LiveEntity> = {};
  for (const [name, placement] of Object.entries(definition.entities)) entities[name] = yield* living(placement, registry, undefined, undefined, name);
  const templates: Record<string, LiveTemplate> = {};
  for (const [name, template] of Object.entries(definition.templates ?? {})) {
    const entity = yield* instantiating(template.definition, template.racks, registry);
    const pool = createPool(entity.patch, template.size, template.life);
    templates[name] = {
      definition: template.definition,
      ...(template.label === undefined ? {} : { label: template.label }),
      size: template.size,
      entity,
      rules: eventRules(entity),
      pool,
      position: template.position,
      parents: pool.instances.map(() => undefined),
      following: pool.instances.map(() => undefined),
      placed: pool.instances.map(() => template.position),
    };
  }
  const scene: Scene = { registry, entities, templates, groups: {}, copies: {}, routes: definition.routes ?? [], inputs: definition.inputs ?? {}, pending: [], shaped: {}, reaching: {}, leaning: {}, cut: [], time: 0, placed: {}, beat: createBeat(definition.beat), bars: createBars(), ...(definition.root === undefined ? {} : { root: definition.root }) };
  yield;
  if (options.lanes !== false) {
    for (const [name, placement] of Object.entries(written.entities)) {
      if (placement.repeat === undefined) continue;
      const copies: string[] = [];
      for (let k = 1; Object.hasOwn(entities, `${name} ${k}`); k++) copies.push(`${name} ${k}`);
      group(scene, name, copies, undefined, placement.label);
    }
  }
  place(scene);
  return scene;
}

/**
 * Run `copies` as lanes, carrying on from `from` (lanes they ran as before),
 * else from their own states. Copies that cannot be lanes (they differ in
 * more than constants, or only some have feeds) run alone, as any entity.
 */
function group(scene: Scene, name: string, copies: readonly string[], from?: LiveGroup, label = from?.label): void {
  const lives = copies.map((copy) => scene.entities[copy]!);
  const withFeeds = lives.filter((live) => live.feed !== undefined).length;
  if (copies.length < 2 || (withFeeds !== 0 && withFeeds !== lives.length)) return;
  let lanes: Lanes;
  let feed: Lanes | undefined;
  try {
    const patches = lives.map((live) => live.entity.patch);
    const feeds = withFeeds === 0 ? undefined : lives.map((live) => live.feed!.patch);
    lanes = from === undefined ? createLanes(patches, lives.map((live) => live.state)) : carryLanes(from.lanes, patches);
    if (feeds !== undefined) {
      feed = from?.feed === undefined ? createLanes(feeds, lives.map((live) => live.feed!.state)) : carryLanes(from.feed, feeds);
    }
  } catch (error) {
    if (error instanceof LanesDiffer) return;
    throw error;
  }
  const exposed = lives[0]!.entity.exposes.properties.map((property) => {
    const node = lanes.state.nodes[property]!;
    return { name: property, values: node.output, stride: node.shared ? 0 as const : 1 as const };
  });
  const linked = new Set(lives[0]!.entity.patch.links.map((link) => link.to));
  const moving = exposed.filter(({ name: property, stride }) => stride === 1 || linked.has(property) || lives[0]!.entity.patch.properties[property]?.maxRate !== undefined);
  scene.groups[name] = { ...(label === undefined ? {} : { label }), copies, lanes, ...(feed === undefined ? {} : { feed }), exposed, moving };
  copies.forEach((copy, lane) => {
    scene.copies[copy] = { group: name, lane };
    const live = scene.entities[copy]!;
    scene.entities[copy] = {
      ...live,
      state: laneView(lanes, lane),
      ...(feed === undefined ? {} : { feed: { patch: live.feed!.patch, state: laneView(feed, lane) } }),
    };
  });
}

function find(scene: Scene, name: string): LiveEntity {
  const entity = Object.hasOwn(scene.entities, name) ? scene.entities[name] : undefined;
  if (entity === undefined) throw new Error(`the scene has no entity "${name}"`);
  return entity;
}

/**
 * Replace the entity `name` while the scene runs: a new definition, or new
 * racks, or both. Its patch is rebuilt; every node defined the same
 * before and after keeps its memory (see `carryState`), so the entity carries
 * on where it was. An edited property starts afresh from its new rest.
 * A new definition is checked against the routes that name the entity, and
 * refused, leaving the entity as it was, if one of them would no longer hold.
 */
export function replaceEntity(
  scene: Scene,
  name: string,
  change: { readonly definition?: EntityDefinition; readonly racks?: readonly string[] },
): LiveEntity {
  const before = find(scene, name);
  const copy = Object.hasOwn(scene.copies, name) ? scene.copies[name] : undefined;
  if (copy !== undefined) {
    // A copy in a group: the change is made to every copy, which run on as lanes.
    const running = scene.groups[copy.group]!;
    const changed = { ...change, racks: change.racks ?? before.racks };
    const others = running.copies;
    for (const one of others) checkReplace(scene, one, scene.entities[one]!, changed.definition ?? scene.entities[one]!.definition, changed.racks);
    // All or nothing: every copy is built aside first, so a copy that cannot be built leaves the group as it was.
    const built = others.map((one) => rebuilt(scene, one, scene.entities[one]!, changed.definition ?? scene.entities[one]!.definition, changed.racks, false));
    const was = { entities: others.map((one) => scene.entities[one]!), copies: others.map((one) => scene.copies[one]!) };
    delete scene.groups[copy.group];
    others.forEach((one, k) => {
      delete scene.copies[one];
      scene.entities[one] = built[k]!;
    });
    try {
      group(scene, copy.group, others, running);
    } catch (error) {
      delete scene.groups[copy.group];
      others.forEach((one, k) => {
        scene.entities[one] = was.entities[k]!;
        scene.copies[one] = was.copies[k]!;
      });
      scene.groups[copy.group] = running;
      throw error;
    }
    return scene.entities[name]!;
  }
  const definition = change.definition ?? before.definition;
  checkReplace(scene, name, before, definition, change.racks ?? before.racks);
  return (scene.entities[name] = rebuilt(scene, name, before, definition, change.racks ?? before.racks, true));
}

/** Check a new definition for `name` against the routes that name it. */
function checkReplace(scene: Scene, name: string, before: LiveEntity, definition: EntityDefinition, racks: readonly string[]): void {
  if (definition === before.definition) return;
  checkEffects(name, definition, scene.root);
  const named: Named = { entities: { ...scene.entities, [name]: { definition, racks } }, templates: scene.templates };
  const eventsOf = eventsBy(named, scene.registry);
  for (const route of scene.routes) {
    if (route.from === name || ("give" in route && route.give.to === name)) checkRoute(route, named, eventsOf, scene.registry);
  }
}

/** `before` built again with `definition` and `racks`; its memory carried over, or (for a copy, whose group carries it) fresh. */
function rebuilt(scene: Scene, name: string, before: LiveEntity, definition: EntityDefinition, racks: readonly string[], carry: boolean): LiveEntity {
  const placement: Placement = {
    definition,
    racks,
    position: before.position,
    ...(before.parent === undefined ? {} : { parent: before.parent }),
    ...(before.label === undefined ? {} : { label: before.label }),
    ...(before.placedFeeds === undefined ? {} : { feeds: before.placedFeeds }),
  };
  if (!carry) return live(placement, scene.registry, undefined, undefined, name);
  const feedState = before.feed === undefined ? undefined : (patch: Patch) => carryState(before.feed!.patch, before.feed!.state, patch);
  return live(placement, scene.registry, (patch) => carryState(before.entity.patch, before.state, patch), feedState, name);
}

/**
 * Move the entity `name` to `position`, relative to its parent; its children
 * move with it. A copy in a group moves the whole group: every copy by the
 * same amount, so the pattern keeps its shape.
 */
export function moveEntity(scene: Scene, name: string, position: Position): LiveEntity {
  const before = find(scene, name);
  checkPosition(name, position);
  const copy = Object.hasOwn(scene.copies, name) ? scene.copies[name] : undefined;
  if (copy === undefined) {
    scene.entities[name] = { ...before, position };
  } else {
    const dx = position.x - before.position.x;
    const dy = position.y - before.position.y;
    for (const one of scene.groups[copy.group]!.copies) {
      const live = scene.entities[one]!;
      const moved = one === name ? position : { x: live.position.x + dx, y: live.position.y + dy };
      checkPosition(one, moved);
      scene.entities[one] = { ...live, position: moved };
    }
  }
  place(scene);
  return scene.entities[name]!;
}

/** Change which racks the entity `name` has while the scene runs (see `replaceEntity`). */
export function assignRacks(scene: Scene, name: string, racks: readonly string[]): LiveEntity {
  return replaceEntity(scene, name, { racks });
}

/**
 * What each entity hears from `signals`: for every input it listens to, the
 * signals for that input that reach it, merged by the input's shape. An input
 * no signal gives is left out, and reads as 0. Unshaped: the raw values.
 */
export function gather(scene: Scene, signals: readonly Signal[]): Record<string, Record<string, number>> {
  // By signal, not by entity: a hand's signal is aimed at one, so a field of copies costs what it holds, not its square.
  const heard: Record<string, Record<string, number>> = {};
  for (const name in scene.entities) heard[name] = {};
  for (const { input, value: said, to, aside } of signals) {
    // A signal that is not a finite number is not heard: it would spoil the others merged with it.
    if (!Number.isFinite(said)) continue;
    const shape = Object.hasOwn(scene.inputs, input) ? scene.inputs[input]!.shape : undefined;
    const give = (name: string) => {
      if (!scene.entities[name]!.hears.includes(input)) return;
      const own = heard[name]!;
      const value = aside?.includes(name) ? 0 : said;
      own[input] = mergeBy(shape, own[input], value);
    };
    if (to === undefined || heardAnywhere(input, scene.inputs)) for (const name in scene.entities) give(name);
    else for (const name of to) if (Object.hasOwn(scene.entities, name)) give(name);
  }
  return heard;
}

const placesNow = (scene: Scene, name: string): ReturnType<typeof layout> => {
  const { definition, state } = scene.entities[name]!;
  return layout(definition, state.values, scene.registry);
};
/** The looks of the entity's layouts that follow the touch, into `heard` (src/scene/touched.ts): any tap or hold with a place is one. */
function leanCopies(scene: Scene, name: string, touching: readonly Touching[], signals: readonly Signal[], heard: Record<string, number>, dt: number): void {
  if (touching.length === 0) return void delete scene.leaning[name];
  const running = (scene.leaning[name] ??= {});
  for (const key in running) if (!touching.some((one) => one.name === key)) delete running[key];
  const touches = signals.filter(({ input, value, place }) => place !== undefined && value !== 0 && Number.isFinite(value) && Object.hasOwn(scene.inputs, input) && ["moment", "span"].includes(scene.inputs[input]!.shape)).filter((signal) => reaches(signal, name, scene.inputs));
  const places = touches.length === 0 ? {} : placesNow(scene, name);
  for (const one of touching) {
    const given = touches.map(({ input, value, by, place, to }) => ({ input, value, by: by ?? "", at: within(within(seenFrom(scene, name, to, place!), one.on === undefined ? undefined : places[one.on]), one.frame) }));
    // Which of its copies each is nearest goes by where they are now.
    const copies = given.length === 0 ? one.copies : copiesNow(one, scene.entities[name]!.definition, places, scene.registry);
    lean((running[one.name] ??= leaning(one)), one, given, copies, heard, dt, scene.registry);
  }
}

/** `place` on what was touched, the first of `to`, from the middle of the entity `name`. */
function seenFrom(scene: Scene, name: string, to: Signal["to"], place: Position): Position {
  if (to === undefined || to.includes(name) || !Object.hasOwn(scene.placed, to[0]!)) return place;
  const [touched, own] = [scene.placed[to[0]!]!, scene.placed[name]!];
  return { x: place.x + touched.x - own.x, y: place.y + touched.y - own.y };
}

/** What each copy of the entity's groups hears for itself this step, into `heard` (src/scene/reach.ts). Raw: an input's shaping is the entity's. */
function reachCopies(scene: Scene, name: string, reached: readonly Reached[], signals: readonly Signal[], heard: Record<string, number>, dt: number): void {
  const running = (scene.reaching[name] ??= {});
  const keyOf = (one: Reached) => JSON.stringify([one.arrangement, one.as ?? one.input]);
  for (const key in running) if (!reached.some((one) => keyOf(one) === key)) delete running[key];
  let places: ReturnType<typeof layout> | undefined;
  for (const one of reached) {
    const key = keyOf(one);
    const going = (running[key] ??= { touches: [], count: 0 });
    // Fewer or more copies than when they set out: nothing still on its way fits.
    if (going.touches.some((touch) => touch.waits.length !== one.copies.length)) going.touches.length = 0;
    const given: Sent[] = [];
    for (const signal of signals) {
      if (signal.input !== one.input || signal.value === 0 || !Number.isFinite(signal.value) || !reaches(signal, name, scene.inputs)) continue;
      // Into the frame of the group's path, as it is now.
      const at = signal.place === undefined ? undefined : within(seenFrom(scene, name, signal.to, signal.place), (places ??= placesNow(scene, name))[one.path]);
      given.push({ by: signal.by ?? "", value: signal.value, ...(at === undefined ? {} : { at }) });
    }
    if (given.length === 0 && going.touches.length === 0) continue;
    // Where its copies are now, for a touch that says where it landed.
    const copies = places === undefined || !given.some(({ at }) => at !== undefined) ? one.copies : copiesNow({ name: one.arrangement, on: one.path, copies: one.copies, names: one.names }, scene.entities[name]!.definition, places, scene.registry);
    travel(one, going, given, copies, Object.hasOwn(scene.inputs, one.input) ? scene.inputs[one.input]!.shape : undefined, heard, dt, scene.registry);
  }
}

/** `heard`, with each input that has shaping stepped through its stream for that entity. */
function shape(scene: Scene, name: string, heard: Record<string, number>, dt: number): Record<string, number> {
  const listens = scene.entities[name]!.hears;
  let shapedAny = false;
  const out = heard;
  for (const input of listens) {
    const definition = Object.hasOwn(scene.inputs, input) ? scene.inputs[input]! : undefined;
    if (definition?.shaping === undefined) continue;
    const streams = (scene.shaped[name] ??= {});
    let stream = streams[input];
    if (stream === undefined) {
      const patch = shapingPatch(definition, (nodes) => buildNodes(nodes, scene.registry))!;
      stream = streams[input] = { patch, state: createState(patch) };
    }
    out[input] = step(stream.patch, stream.state, { [SIGNAL]: heard[input] ?? 0 }, dt).value!;
    shapedAny = true;
  }
  return shapedAny ? out : heard;
}

/** A parameter's values merge as a direction's if it can go below 0, else as a level's. */
function shapeOfParameter(parameter: Parameter | undefined): "direction" | "level" {
  return parameter !== undefined && parameter.min < 0 ? "direction" : "level";
}

/**
 * Phase 2 for a group: each copy's inputs shaped and written into its lane,
 * its feeds stepped as lanes and merged into its parameters (as `fed`), then
 * the copies stepped as lanes.
 */
function stepGroup(scene: Scene, group: LiveGroup, heard: Record<string, Record<string, number>>, dt: number): void {
  const { lanes, feed } = group;
  const first = scene.entities[group.copies[0]!]!;
  const parameters = first.definition.exposes.parameters ?? {};
  const gives = first.feeds === undefined ? [] : Object.entries(first.feeds.gives).map(([parameter, node]) => ({ parameter, node, shape: shapeOfParameter(parameters[parameter]) }));
  const entityInputs = Object.entries(lanes.inputs);
  const feedInputs = feed === undefined ? [] : Object.entries(feed.inputs);
  const shaped: Record<string, number>[] = [];
  group.copies.forEach((name, lane) => {
    const inputs = shape(scene, name, heard[name] ?? NO_INPUTS, dt);
    shaped.push(inputs);
    for (const [input, column] of feedInputs) column[lane] = finiteInput(inputs[input]);
  });
  if (feed !== undefined) stepLanes(feed, dt);
  shaped.forEach((inputs, lane) => {
    for (const [input, column] of entityInputs) {
      let value = inputs[input];
      for (const give of gives) if (give.parameter === input) value = mergeBy(give.shape, value, laneOutput(feed!, give.node, lane));
      column[lane] = finiteInput(value);
    }
  });
  stepLanes(lanes, dt);
}

/** The events of a group's copies, in lane order, each copy's in rule order: only the rules that fire in some lane are read lane by lane. */
function groupEvents(group: LiveGroup, rules: readonly EventRule[], time: number, events: SceneEvent[]): void {
  const { lanes } = group;
  const firing = rules.filter((rule) => {
    const when = lanes.state.nodes[rule.when]!;
    return when.output.some((v) => v !== 0);
  });
  if (firing.length === 0) return;
  for (let lane = 0; lane < group.copies.length; lane++) {
    for (const rule of firing) {
      if (laneOutput(lanes, rule.when, lane) === 0) continue;
      const values: Record<string, number> = {};
      for (const as in rule.carry ?? {}) values[as] = laneOutput(lanes, rule.carry![as]!, lane);
      events.push({ name: rule.name, time, values, entity: group.copies[lane]! });
    }
  }
}

/** `inputs`, with what the entity's feeds give, stepped on them, merged into its parameters. */
function fed(entity: LiveEntity, inputs: Record<string, number>, dt: number): Record<string, number> {
  const { patch, state } = entity.feed!;
  step(patch, state, inputs, dt);
  const out = inputs === NO_INPUTS ? {} : inputs;
  const parameters = entity.definition.exposes.parameters ?? {};
  for (const [parameter, node] of Object.entries(entity.feeds!.gives)) {
    out[parameter] = mergeBy(shapeOfParameter(parameters[parameter]), out[parameter], state.nodes[node]!.output);
  }
  return out;
}

/** What each live instance follows, given to it as its parent has it at the end of this step: it steps on it in the next, as on all a route does. */
function follow(scene: Scene): void {
  for (const name in scene.templates) {
    const { pool, parents, following } = scene.templates[name]!;
    for (let i = 0; i < pool.instances.length; i++) {
      const route = following[i];
      const instance = pool.instances[i]!;
      if (route === undefined || !isLive(pool, instance)) continue;
      const parent = scene.entities[parents[i]!];
      // An event its parent no longer has (its rack taken off) leaves what it gave as it was.
      const carry = parent?.rules.find((rule) => rule.name === route.on)?.carry;
      if (parent === undefined || carry === undefined) continue;
      for (const input of route.follows!) if (Object.hasOwn(carry, input)) instance.inputs[input] = parent.state.nodes[carry[input]!]!.output;
    }
  }
}

/**
 * Phases 2 to 5: deliver what is `played`, what the beat gives, and what routes gave last step, to every
 * entity that listens; shape the inputs that have shaping; step every entity
 * by `dt` seconds, then every live template instance; collect the events;
 * apply the routes, whose signals wait for the next step; and, if a route
 * spawned an instance, place the scene again.
 */
export function stepScene(scene: Scene, played: readonly Signal[], dt: number): SceneStep {
  const given = scene.pending;
  const beaten = [...played, ...stepBeat(scene.beat, scene.inputs, played, dt, given)];
  const told = stepBars(scene, given.length === 0 ? played : [...played, ...given]);
  const signals = told.length === 0 ? beaten : [...beaten, ...told];
  if (given.length > 0) scene.pending = [];
  const heard = gather(scene, given.length === 0 ? signals : [...signals, ...given]);
  for (const name in scene.entities) {
    const { reached } = scene.entities[name]!.definition;
    if (reached === undefined) {
      delete scene.reaching[name];
      delete scene.leaning[name];
      continue;
    }
    const now = given.length === 0 ? signals : [...signals, ...given];
    reachCopies(scene, name, reached.inputs, now, heard[name]!, dt);
    leanCopies(scene, name, reached.touching, now, heard[name]!, dt);
  }
  const cut = scene.cut;
  if (cut.length > 0) scene.cut = [];
  scene.time += dt;
  const time = scene.time;
  const events: SceneEvent[] = [];
  const copies = scene.copies;
  for (const name in scene.entities) {
    if (Object.hasOwn(copies, name)) continue;
    const entity = scene.entities[name]!;
    const inputs = shape(scene, name, heard[name] ?? NO_INPUTS, dt);
    step(entity.entity.patch, entity.state, entity.feed === undefined ? inputs : fed(entity, inputs, dt), dt);
  }
  for (const name in scene.groups) stepGroup(scene, scene.groups[name]!, heard, dt);
  for (const name in scene.entities) {
    const entity = scene.entities[name]!;
    if (entity.rules.length === 0) continue;
    const copy = Object.hasOwn(copies, name) ? copies[name]! : undefined;
    if (copy === undefined) {
      for (const event of collectEvents(entity.state, entity.rules)) events.push({ ...event, time, entity: name });
    } else if (copy.lane === 0) {
      // A group's copies are listed together, in lane order: their events, copy by copy, when the first comes.
      groupEvents(scene.groups[copy.group]!, entity.rules, time, events);
    }
  }
  // Each live instance steps, then announces its events, on its last step too; and "ended" once its life is up.
  const ended: SceneEvent[] = [];
  for (const { entity, instance } of cut) ended.push({ entity, instance, name: ENDED, time, values: {} });
  for (const name in scene.templates) {
    const template = scene.templates[name]!;
    const { pool } = template;
    // Every live instance steps at once, as lanes; then each announces, in order.
    stepPool(pool, dt);
    for (let i = 0; i < pool.instances.length; i++) {
      const instance = pool.instances[i]!;
      // Those that stepped: the pool marks them.
      if (pool.live[instance.lane] === 0) continue;
      for (const rule of template.rules) {
        if (laneOutput(pool.lanes, rule.when, instance.lane) === 0) continue;
        const values: Record<string, number> = {};
        for (const as in rule.carry ?? {}) values[as] = laneOutput(pool.lanes, rule.carry![as]!, instance.lane);
        events.push({ name: rule.name, time, values, entity: name, instance: i });
      }
      if (!isLive(pool, instance)) ended.push({ entity: name, instance: i, name: ENDED, time, values: {} });
    }
  }
  for (const event of ended) events.push(event);

  const routed: Routed[] = [];
  let spawned = false;
  for (const event of events) {
    for (const route of scene.routes) {
      if (route.from !== event.entity || route.on !== event.name) continue;
      if ("spawn" in route) {
        const template = scene.templates[route.spawn]!;
        const { pool } = template;
        const instance = nextToWake(pool);
        // A live instance that has stepped is cut short: its life ends, and says so on the next step.
        // One woken this very step never lived, so it does not end.
        const chosen = pool.instances[instance]!;
        if (isLive(pool, chosen) && !chosen.woken) scene.cut.push({ entity: route.spawn, instance });
        wake(pool, event.values);
        // Its parent is who announced the event; an instance's event makes it a sibling.
        template.following[instance] = (route.follows?.length ?? 0) > 0 ? route : undefined;
        template.parents[instance] = event.instance === undefined ? event.entity : scene.templates[event.entity]!.parents[event.instance];
        routed.push({ kind: "spawn", event, route, instance });
        spawned = true;
      } else if ("clear" in route) {
        const { pool, parents } = scene.templates[route.clear]!;
        let count = 0;
        pool.instances.forEach((instance, i) => {
          if (parents[i] !== event.entity || !isLive(pool, instance)) return;
          clear(pool, instance, route.over ?? 0);
          count++;
        });
        routed.push({ kind: "clear", event, route, count });
      } else {
        const carried = givenValue(route, event);
        if (carried === undefined) continue;
        const { to, input } = route.give;
        // A given value is held to the input's declared range.
        const range = Object.hasOwn(scene.entities[to]!.definition.exposes.parameters ?? {}, input) ? scene.entities[to]!.definition.exposes.parameters![input] : undefined;
        const value = range === undefined ? carried : Math.min(range.max, Math.max(range.min, carried));
        scene.pending.push({ input, value, to: [to] });
        routed.push({ kind: "give", event, route, value });
      }
    }
  }
  follow(scene);
  // Positions change only when something moves (`moveEntity`) or is spawned.
  if (spawned) place(scene);
  return { events, routed };
}

/**
 * The properties the entity `name` exposes, written into `out` (kept from
 * frame to frame by the caller, so nothing is made): what `exposedValues`
 * gives, read straight from its group's columns if it is a copy. With `kept`,
 * the caller's own beside `out`, what nothing moves is written only when the
 * copy's group is another than the last time.
 */
export function exposedInto(scene: Scene, name: string, out: Record<string, number>, kept?: { from?: unknown }): Record<string, number> {
  const copy = Object.hasOwn(scene.copies, name) ? scene.copies[name]! : undefined;
  if (copy !== undefined) {
    const group = scene.groups[copy.group]!;
    const columns = kept?.from === group ? group.moving : group.exposed;
    if (kept !== undefined) kept.from = group;
    for (let k = 0; k < columns.length; k++) {
      const column = columns[k]!;
      out[column.name] = column.values[copy.lane * column.stride]!;
    }
    return out;
  }
  if (kept !== undefined) kept.from = undefined;
  const live = scene.entities[name]!;
  for (const property of live.entity.exposes.properties) out[property] = live.state.values[property]!;
  return out;
}

/** True when stepping again, with the same inputs, would change nothing in the scene. */
export function isSceneSettled(scene: Scene): boolean {
  if (scene.pending.length > 0 || scene.cut.length > 0 || scene.bars.landed.length > 0) return false;
  for (const name in scene.reaching) for (const key in scene.reaching[name]) if (scene.reaching[name]![key]!.touches.length > 0) return false;
  for (const name in scene.leaning) for (const key in scene.leaning[name]) if (!isStill(scene.leaning[name]![key]!)) return false;
  for (const name in scene.entities) {
    if (Object.hasOwn(scene.copies, name)) continue;
    const entity = scene.entities[name]!;
    if (!isSettled(entity.state) || (entity.feed !== undefined && !isSettled(entity.feed.state))) return false;
  }
  for (const name in scene.groups) {
    const group = scene.groups[name]!;
    if (!lanesSettled(group.lanes) || (group.feed !== undefined && !lanesSettled(group.feed))) return false;
  }
  for (const name in scene.shaped) for (const input in scene.shaped[name]) if (!isSettled(scene.shaped[name]![input]!.state)) return false;
  for (const name in scene.templates) {
    const { pool } = scene.templates[name]!;
    for (const instance of pool.instances) if (isLive(pool, instance)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- repeats

/** Rounded to a thousandth: copies' places and values stay readable. */
const thousandth = (v: number) => Math.round(v * 1000) / 1000;

/** Where each copy of a pattern goes, from the placement's position, and what it is told. */
function patternOf(repeat: PlacementRepeat): { x: number; y: number; out: number; around: number }[] {
  const at = (x: number, y: number, out: number) => ({ x: thousandth(x), y: thousandth(y), out: thousandth(out), around: thousandth(x === 0 && y === 0 ? 0 : ((Math.atan2(y, x) / (2 * Math.PI)) + 1) % 1) });
  // Rings may be 0 (the middle alone); a count, columns or rows of 0 would make nothing.
  const whole = (v: number, what: string, least = 1) => {
    if (!Number.isInteger(v) || v < least) throw new Error(`a repeated placement's ${what} is ${v}: it must be a whole number, ${least} or more`);
  };
  if (repeat.layout === "hex") {
    whole(repeat.rings, "rings", 0);
    const out: ReturnType<typeof patternOf> = [];
    // Axial coordinates (q, r): rows across, each half a gap along from the last.
    for (let r = -repeat.rings; r <= repeat.rings; r++) {
      for (let q = Math.max(-repeat.rings, -r - repeat.rings); q <= Math.min(repeat.rings, -r + repeat.rings); q++) {
        const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        out.push(at(repeat.gap * (q + r / 2), repeat.gap * (Math.sqrt(3) / 2) * r, repeat.rings === 0 ? 0 : ring / repeat.rings));
      }
    }
    return out;
  }
  if (repeat.layout === "ring") {
    whole(repeat.count, "count");
    return Array.from({ length: repeat.count }, (_, i) => {
      const turn = (2 * Math.PI * i) / repeat.count;
      return at(repeat.radius * Math.cos(turn), repeat.radius * Math.sin(turn), 1);
    });
  }
  whole(repeat.columns, "columns");
  whole(repeat.rows, "rows");
  const out: ReturnType<typeof patternOf> = [];
  const [cx, cy] = [(repeat.columns - 1) / 2, (repeat.rows - 1) / 2];
  const far = Math.hypot(cx, cy) || 1;
  for (let row = 0; row < repeat.rows; row++) for (let column = 0; column < repeat.columns; column++) out.push(at(repeat.gap * (column - cx), repeat.gap * (row - cy), Math.hypot(column - cx, row - cy) / far));
  return out;
}

/**
 * The scene's placements with their repeats made: a placement with a
 * `repeat` becomes one plain placement a copy, named "<name> 1" ..., placed in
 * its pattern round its position and told where it is (`COPY_PARAMETERS`) by
 * constants added to its feeds, for the parameters its definition exposes.
 * Others are left as they are.
 */
export function expandPlacements(entities: Readonly<Record<string, Placement>>): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  for (const [name, placement] of Object.entries(entities)) {
    if (placement.repeat === undefined) {
      out[name] = placement;
      continue;
    }
    const { repeat, ...plain } = placement;
    const pattern = patternOf(repeat);
    const exposed = placement.definition.exposes.parameters ?? {};
    const told = COPY_PARAMETERS.filter((parameter) => Object.hasOwn(exposed, parameter));
    const base = feedsOf(placement) ?? { nodes: {}, gives: {} };
    pattern.forEach((place, index) => {
      const values: Record<(typeof COPY_PARAMETERS)[number], number> = { index, share: thousandth(index / pattern.length), out: place.out, around: place.around };
      const copyName = `${name} ${index + 1}`;
      if (Object.hasOwn(entities, copyName)) throw new Error(`the repeated placement "${name}" makes "${copyName}", which the scene already has`);
      out[copyName] = {
        ...plain,
        position: { x: thousandth(placement.position.x + place.x), y: thousandth(placement.position.y + place.y) },
        ...(placement.label === undefined ? {} : { label: `${placement.label} ${index + 1}` }),
        // Told nothing: its feeds as written (none written: its definition's, still followed).
        ...(told.length === 0 ? {} : { feeds: {
          ...base,
          nodes: { ...base.nodes, ...Object.fromEntries(told.map((parameter) => [`copy ${parameter}`, { op: "constant", value: values[parameter] }])) },
          gives: { ...base.gives, ...Object.fromEntries(told.map((parameter) => [parameter, `copy ${parameter}`])) },
        } }),
      };
    });
  }
  return out;
}

/**
 * The scene with every repeat made: placements' (`expandPlacements`) and
 * definitions' (`expandRepeats`, one expanded definition shared by every
 * copy). A repeated placement's own name is gone once its copies are made,
 * so a parent or a route that names it is refused: name a copy ("tile 1").
 * Naming every copy at once waits for copies to run as one group
 * (docs/performance-plan.md, B).
 */
export function expandScene(definition: SceneDefinition, library?: Registry): SceneDefinition {
  const registry = library === undefined ? undefined : registryOf(definition, library);
  const repeated = new Set(Object.entries(definition.entities).filter(([, placement]) => placement.repeat !== undefined).map(([name]) => name));
  const refuse = (what: string, name: string) => {
    if (repeated.has(name)) throw new Error(`${what} names "${name}", which is repeated: name one of its copies ("${name} 1" ...)`);
  };
  for (const [name, placement] of Object.entries(definition.entities)) if (placement.parent !== undefined) refuse(`the placement "${name}"`, placement.parent);
  for (const route of definition.routes ?? []) {
    refuse("a route", route.from);
    if ("give" in route) refuse("a route", route.give.to);
  }
  const entities = Object.fromEntries(Object.entries(expandPlacements(definition.entities)).map(([name, placement]) => [name, { ...placement, definition: expandRepeats(placement.definition, registry) }]));
  const templates = definition.templates === undefined ? undefined : Object.fromEntries(Object.entries(definition.templates).map(([name, template]) => [name, { ...template, definition: expandRepeats(template.definition, registry) }]));
  return { ...definition, entities, ...(templates === undefined ? {} : { templates }) };
}
