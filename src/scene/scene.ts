// The scene: what runs together, as plain data, and one step of it all. A
// `SceneDefinition` names
//
//   entities   each with its definition and the racks assigned to it
//   templates  entities made many times: a pool of instances, woken by routes
//   routes     what events cause (see routes.ts)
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
//   1. sources   the page steps its sources and merges them with the hand into
//                each entity's inputs (sources are at the scene's edge)
//   2. step      `stepScene` steps every entity, in the order listed, on its
//                inputs and on what routes gave it last step; then every live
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

import { carryState, createState, isSettled, step, type State } from "../core/index.ts";
import { buildRack, instantiate, eventRules, type Entity, type EntityDefinition, type Registry } from "./entity.ts";
import { collectEvents, type EventRule } from "./events.ts";
import { createPool, isLive, nextToWake, stepInstance, wake, type Pool } from "./pool.ts";
import { ENDED, givenValue, type Route, type Routed, type SceneEvent } from "./routes.ts";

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
}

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
  /** Each instance's position in the scene, worked out when it is spawned or its parent moves; stale while it rests. */
  readonly placed: Position[];
}

export interface Scene {
  readonly registry: Registry;
  /** In the order the definition lists them, which is the order they step in. */
  readonly entities: Record<string, LiveEntity>;
  readonly templates: Readonly<Record<string, LiveTemplate>>;
  readonly routes: readonly Route[];
  /** Inputs routes gave during the last step, by entity, read on the next. */
  pending: Record<string, Record<string, number>>;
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
/** The input every pool gives an instance on its first step. */
const WAKE = "wake";

function live(placement: Placement, registry: Registry, state?: (patch: Entity["patch"]) => State): LiveEntity {
  const entity = instantiate(placement.definition, placement.racks, registry);
  return {
    definition: placement.definition,
    racks: [...placement.racks],
    position: placement.position,
    ...(placement.parent === undefined ? {} : { parent: placement.parent }),
    ...(placement.label === undefined ? {} : { label: placement.label }),
    entity,
    rules: eventRules(entity),
    state: state === undefined ? createState(entity.patch) : state(entity.patch),
  };
}

/** Check that no name is both an entity and a template. */
function checkNames(definition: SceneDefinition): void {
  for (const name of Object.keys(definition.templates ?? {})) {
    if (Object.hasOwn(definition.entities, name)) throw new Error(`"${name}" is both an entity and a template`);
  }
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
  for (const rack of Object.values(definition.racks ?? {})) add("rack" in rack ? buildRack(rack, registry).events : rack.events);
  return events;
}

/** What a route may name: entities and templates, by their definitions. */
interface Named {
  readonly entities: Readonly<Record<string, { readonly definition: EntityDefinition }>>;
  readonly templates: Readonly<Record<string, { readonly definition: EntityDefinition }>>;
}

/**
 * Check that a route names things that exist: who it listens to, an event
 * they could announce (with any of their racks), and either the template it
 * spawns, whose every input (but "wake") the event carries, or the entity and
 * declared input it gives, with a value the event carries or a number in the
 * input's range. `eventsOf` gives the possible events of an entity or template.
 */
function checkRoute(route: Route, named: Named, eventsOf: (name: string) => PossibleEvents): void {
  const { entities, templates } = named;
  const what = `the route from "${route.from}" on "${route.on}"`;
  if (("spawn" in route) === ("give" in route)) throw new Error(`${what} must either spawn or give`);
  const isTemplate = Object.hasOwn(templates, route.from);
  if (!Object.hasOwn(entities, route.from) && !isTemplate) throw new Error(`${what} listens to "${route.from}", which is not an entity or template`);
  const carried = isTemplate && route.on === ENDED ? [] : eventsOf(route.from).get(route.on);
  if (carried === undefined) throw new Error(`${what}: "${route.from}" never announces "${route.on}"`);
  if ("spawn" in route) {
    const template = Object.hasOwn(templates, route.spawn) ? templates[route.spawn] : undefined;
    if (template === undefined) throw new Error(`${what} spawns "${route.spawn}", which is not a template`);
    for (const input of Object.keys(template.definition.exposes.inputs ?? {})) {
      if (input !== WAKE && !carried.includes(input)) throw new Error(`${what} spawns "${route.spawn}", which takes "${input}", but "${route.on}" does not carry it`);
    }
  } else {
    const { to, input, value } = route.give;
    const target = Object.hasOwn(entities, to) ? entities[to] : undefined;
    if (target === undefined) throw new Error(`${what} gives to "${to}", which is not an entity`);
    const inputs = target.definition.exposes.inputs;
    if (inputs !== undefined && !Object.hasOwn(inputs, input)) throw new Error(`${what} gives "${input}", which "${to}" does not take`);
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

/** The scene `definition`, running: every entity built and given a fresh state, every pool made. */
export function createScene(definition: SceneDefinition, registry: Registry): Scene {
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
  for (const route of definition.routes ?? []) checkRoute(route, named, eventsOf);
  const entities: Record<string, LiveEntity> = {};
  for (const [name, placement] of Object.entries(definition.entities)) entities[name] = live(placement, registry);
  const templates: Record<string, LiveTemplate> = {};
  for (const [name, template] of Object.entries(definition.templates ?? {})) {
    const entity = instantiate(template.definition, template.racks, registry);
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
      placed: pool.instances.map(() => template.position),
    };
  }
  const scene: Scene = { registry, entities, templates, routes: definition.routes ?? [], pending: {}, cut: [], time: 0, placed: {} };
  place(scene);
  return scene;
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
  const definition = change.definition ?? before.definition;
  if (change.definition !== undefined) {
    const named: Named = { entities: { ...scene.entities, [name]: { definition } }, templates: scene.templates };
    const eventsOf = eventsBy(named, scene.registry);
    for (const route of scene.routes) {
      if (route.from === name || ("give" in route && route.give.to === name)) checkRoute(route, named, eventsOf);
    }
  }
  const placement = { ...before, definition, racks: change.racks ?? before.racks };
  return (scene.entities[name] = live(placement, scene.registry, (patch) => carryState(before.entity.patch, before.state, patch)));
}

/** Move the entity `name` to `position`, relative to its parent; its children move with it. */
export function moveEntity(scene: Scene, name: string, position: Position): LiveEntity {
  const before = find(scene, name);
  checkPosition(name, position);
  const moved = (scene.entities[name] = { ...before, position });
  place(scene);
  return moved;
}

/** Change which racks the entity `name` has while the scene runs (see `replaceEntity`). */
export function assignRacks(scene: Scene, name: string, racks: readonly string[]): LiveEntity {
  return replaceEntity(scene, name, { racks });
}

/** `own` with `given` merged in: where both have an input, the larger wins. */
function merge(own: Readonly<Record<string, number>> | undefined, given: Readonly<Record<string, number>>): Record<string, number> {
  const inputs = { ...own };
  for (const input in given) {
    const value = given[input]!;
    const mine = inputs[input];
    inputs[input] = mine === undefined ? value : Math.max(mine, value);
  }
  return inputs;
}

function isEmpty(record: object): boolean {
  for (const _ in record) return false;
  return true;
}

/**
 * Phases 2 to 5: step every entity by `dt` seconds on its own inputs
 * (`inputs[name]`) and on what routes gave it last step (the larger of the
 * two wins), then every live template instance; collect the events; apply the
 * routes, whose effects wait for the next step; and, if a route spawned an
 * instance, place the scene again.
 */
export function stepScene(scene: Scene, inputs: Readonly<Record<string, Readonly<Record<string, number>>>>, dt: number): SceneStep {
  const given = scene.pending;
  if (!isEmpty(given)) scene.pending = {};
  const cut = scene.cut;
  if (cut.length > 0) scene.cut = [];
  scene.time += dt;
  const time = scene.time;
  const events: SceneEvent[] = [];
  for (const name in scene.entities) {
    const entity = scene.entities[name]!;
    const extra = given[name];
    step(entity.entity.patch, entity.state, extra === undefined ? (inputs[name] ?? NO_INPUTS) : merge(inputs[name], extra), dt);
  }
  for (const name in scene.entities) {
    const entity = scene.entities[name]!;
    if (entity.rules.length === 0) continue;
    for (const event of collectEvents(entity.state, entity.rules)) events.push({ ...event, time, entity: name });
  }
  // Each live instance steps, then announces its events, on its last step too; and "ended" once its life is up.
  const ended: SceneEvent[] = [];
  for (const { entity, instance } of cut) ended.push({ entity, instance, name: ENDED, time, values: {} });
  for (const name in scene.templates) {
    const template = scene.templates[name]!;
    const { pool } = template;
    for (let i = 0; i < pool.instances.length; i++) {
      const instance = pool.instances[i]!;
      if (!isLive(pool, instance)) continue;
      stepInstance(pool, instance, dt);
      if (template.rules.length > 0) {
        for (const event of collectEvents(instance.state, template.rules)) events.push({ ...event, time, entity: name, instance: i });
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
        template.parents[instance] = event.instance === undefined ? event.entity : scene.templates[event.entity]!.parents[event.instance];
        routed.push({ kind: "spawn", event, route, instance });
        spawned = true;
      } else {
        const carried = givenValue(route, event);
        if (carried === undefined) continue;
        const { to, input } = route.give;
        // A given value is held to the input's declared range.
        const range = scene.entities[to]!.definition.exposes.inputs?.[input];
        const value = range === undefined ? carried : Math.min(range.max, Math.max(range.min, carried));
        const inputs = (scene.pending[to] ??= {});
        const held = inputs[input];
        inputs[input] = held === undefined ? value : Math.max(held, value);
        routed.push({ kind: "give", event, route, value });
      }
    }
  }
  // Positions change only when something moves (`moveEntity`) or is spawned.
  if (spawned) place(scene);
  return { events, routed };
}

/** True when stepping again, with the same inputs, would change nothing in the scene. */
export function isSceneSettled(scene: Scene): boolean {
  if (!isEmpty(scene.pending) || scene.cut.length > 0) return false;
  for (const name in scene.entities) if (!isSettled(scene.entities[name]!.state)) return false;
  for (const name in scene.templates) {
    const { pool } = scene.templates[name]!;
    for (const instance of pool.instances) if (isLive(pool, instance)) return false;
  }
  return true;
}
