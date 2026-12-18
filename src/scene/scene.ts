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
// It survives a JSON round trip. `createScene` makes it run: each entity
// instantiated with its own state, each template's pool made up front.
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
//                "ended"
//   4. route     it applies the routes: their effects wait for the next step
//   5. place     it works out every entity's and live instance's position in
//                the scene, from its own and its parents'
//   6. render    the page draws each entity from its surface, where it is placed
//
// No entity reads another during a step, so the order of phase 2 never
// changes the result.

import { carryState, createState, isSettled, step, type State } from "../core/index.ts";
import { instantiate, eventRules, type Entity, type EntityDefinition, type Registry } from "./entity.ts";
import { collectEvents, type EventRule } from "./events.ts";
import { createPool, isLive, stepPool, wake, type Pool } from "./pool.ts";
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
  /** Each instance's position in the scene, worked out each step. */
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
  /** Seconds the scene has run: every event is stamped with it. */
  time: number;
  /** Every entity's position in the scene, worked out each step and on every move. */
  readonly placed: Record<string, Position>;
}

/** What one step produced: every event, and what the routes did with them. */
export interface SceneStep {
  readonly events: readonly SceneEvent[];
  readonly routed: readonly Routed[];
}

function live(placement: Placement, registry: Registry): LiveEntity {
  const entity = instantiate(placement.definition, placement.racks, registry);
  return {
    definition: placement.definition,
    racks: [...placement.racks],
    position: placement.position,
    ...(placement.parent === undefined ? {} : { parent: placement.parent }),
    ...(placement.label === undefined ? {} : { label: placement.label }),
    entity,
    rules: eventRules(entity),
    state: createState(entity.patch),
  };
}

/** Check that every parent is an entity, and that no entity is its own ancestor. */
function checkTree(entities: Readonly<Record<string, Placement>>): void {
  for (const [name, placement] of Object.entries(entities)) {
    const seen = new Set([name]);
    for (let parent = placement.parent; parent !== undefined; parent = entities[parent]!.parent) {
      if (!Object.hasOwn(entities, parent)) throw new Error(`"${name}" belongs to "${parent}", which is not an entity`);
      if (seen.has(parent)) throw new Error(`"${name}" is its own ancestor`);
      seen.add(parent);
    }
  }
}

/** Phase 5: every entity's and live instance's position in the scene. */
function place(scene: Scene): void {
  const placed: Record<string, Position> = {};
  const at = (name: string): Position => {
    const known = placed[name];
    if (known !== undefined) return known;
    const entity = scene.entities[name]!;
    const parent = entity.parent === undefined ? { x: 0, y: 0 } : at(entity.parent);
    return (placed[name] = { x: parent.x + entity.position.x, y: parent.y + entity.position.y });
  };
  for (const name of Object.keys(scene.entities)) scene.placed[name] = at(name);
  for (const template of Object.values(scene.templates)) {
    template.pool.instances.forEach((instance, i) => {
      if (!isLive(template.pool, instance)) return;
      const parent = template.parents[i] === undefined ? { x: 0, y: 0 } : placed[template.parents[i]!]!;
      template.placed[i] = { x: parent.x + template.position.x, y: parent.y + template.position.y };
    });
  }
}

/** The events `definition` could ever announce: with every rack it offers assigned. */
function possibleEvents(definition: EntityDefinition, registry: Registry): ReadonlySet<string> {
  return new Set(Object.keys(instantiate(definition, Object.keys(definition.racks ?? {}), registry).exposes.events));
}

/**
 * Check that every route names things that exist: who it listens to, an event
 * they could announce (with any of their racks), the template it spawns,
 * or the entity and declared input it gives, and a carried value.
 */
function checkRoutes(definition: SceneDefinition, registry: Registry): void {
  const entities = definition.entities;
  const templates = definition.templates ?? {};
  for (const route of definition.routes ?? []) {
    const what = `the route from "${route.from}" on "${route.on}"`;
    const source = Object.hasOwn(entities, route.from) ? entities[route.from] : Object.hasOwn(templates, route.from) ? templates[route.from] : undefined;
    if (source === undefined) throw new Error(`${what} listens to "${route.from}", which is not an entity or template`);
    const events = possibleEvents(source.definition, registry);
    const isTemplate = Object.hasOwn(templates, route.from);
    if (!events.has(route.on) && !(isTemplate && route.on === ENDED)) throw new Error(`${what}: "${route.from}" never announces "${route.on}"`);
    if ("spawn" in route) {
      if (!Object.hasOwn(templates, route.spawn)) throw new Error(`${what} spawns "${route.spawn}", which is not a template`);
    } else {
      const target = Object.hasOwn(entities, route.give.to) ? entities[route.give.to] : undefined;
      if (target === undefined) throw new Error(`${what} gives to "${route.give.to}", which is not an entity`);
      const inputs = target.definition.exposes.inputs;
      if (inputs !== undefined && !Object.hasOwn(inputs, route.give.input)) throw new Error(`${what} gives "${route.give.input}", which "${route.give.to}" does not take`);
    }
  }
}

/** The scene `definition`, running: every entity built and given a fresh state, every pool made. */
export function createScene(definition: SceneDefinition, registry: Registry): Scene {
  checkTree(definition.entities);
  checkRoutes(definition, registry);
  const entities: Record<string, LiveEntity> = {};
  for (const [name, placement] of Object.entries(definition.entities)) entities[name] = live(placement, registry);
  const templates: Record<string, LiveTemplate> = {};
  for (const [name, template] of Object.entries(definition.templates ?? {})) {
    if (Object.hasOwn(entities, name)) throw new Error(`"${name}" is both an entity and a template`);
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
  const scene: Scene = { registry, entities, templates, routes: definition.routes ?? [], pending: {}, time: 0, placed: {} };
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
 */
export function replaceEntity(
  scene: Scene,
  name: string,
  change: { readonly definition?: EntityDefinition; readonly racks?: readonly string[] },
): LiveEntity {
  const before = find(scene, name);
  const after = live({ ...before, definition: change.definition ?? before.definition, racks: change.racks ?? before.racks }, scene.registry);
  const state = carryState(before.entity.patch, before.state, after.entity.patch);
  return (scene.entities[name] = { ...after, state });
}

/** Move the entity `name` to `position`, relative to its parent; its children move with it. */
export function moveEntity(scene: Scene, name: string, position: Position): LiveEntity {
  const moved = (scene.entities[name] = { ...find(scene, name), position });
  place(scene);
  return moved;
}

/** Change which racks the entity `name` has while the scene runs (see `replaceEntity`). */
export function assignRacks(scene: Scene, name: string, racks: readonly string[]): LiveEntity {
  return replaceEntity(scene, name, { racks });
}

/**
 * Phases 2 to 4: step every entity by `dt` seconds on its own inputs
 * (`inputs[name]`) and on what routes gave it last step (the larger of the
 * two wins), then every live template instance; collect the events; apply the
 * routes, whose effects wait for the next step.
 */
export function stepScene(scene: Scene, inputs: Readonly<Record<string, Readonly<Record<string, number>>>>, dt: number): SceneStep {
  const given = scene.pending;
  scene.pending = {};
  scene.time += dt;
  const time = scene.time;
  for (const [name, entity] of Object.entries(scene.entities)) {
    const own = { ...inputs[name] };
    for (const [input, value] of Object.entries(given[name] ?? {})) own[input] = Math.max(own[input] ?? 0, value);
    step(entity.entity.patch, entity.state, own, dt);
  }
  const ended: SceneEvent[] = [];
  for (const [name, template] of Object.entries(scene.templates)) {
    const wasLive = template.pool.instances.map((instance) => isLive(template.pool, instance));
    stepPool(template.pool, dt);
    template.pool.instances.forEach((instance, i) => {
      if (wasLive[i] && !isLive(template.pool, instance)) ended.push({ entity: name, instance: i, name: ENDED, time, values: {} });
    });
  }

  const events: SceneEvent[] = [];
  for (const [name, entity] of Object.entries(scene.entities)) {
    for (const event of collectEvents(entity.state, entity.rules)) events.push({ ...event, time, entity: name });
  }
  for (const [name, template] of Object.entries(scene.templates)) {
    template.pool.instances.forEach((instance, i) => {
      if (!isLive(template.pool, instance) || template.rules.length === 0) return;
      for (const event of collectEvents(instance.state, template.rules)) events.push({ ...event, time, entity: name, instance: i });
    });
  }
  events.push(...ended);

  const routed: Routed[] = [];
  for (const event of events) {
    for (const route of scene.routes) {
      if (route.from !== event.entity || route.on !== event.name) continue;
      if ("spawn" in route) {
        const template = scene.templates[route.spawn]!;
        const instance = wake(template.pool, event.values);
        // Its parent is who announced the event; an instance's event makes it a sibling.
        template.parents[instance] = event.instance === undefined ? event.entity : scene.templates[event.entity]!.parents[event.instance];
        routed.push({ event, route, instance });
      } else {
        const value = givenValue(route, event);
        if (value === undefined) continue;
        const inputs = (scene.pending[route.give.to] ??= {});
        inputs[route.give.input] = Math.max(inputs[route.give.input] ?? 0, value);
        routed.push({ event, route, value });
      }
    }
  }
  place(scene);
  return { events, routed };
}

/** True when stepping again, with the same inputs, would change nothing in the scene. */
export function isSceneSettled(scene: Scene): boolean {
  return (
    Object.keys(scene.pending).length === 0 &&
    Object.values(scene.entities).every((entity) => isSettled(entity.state)) &&
    Object.values(scene.templates).every(({ pool }) => pool.instances.every((instance) => !isLive(pool, instance)))
  );
}
