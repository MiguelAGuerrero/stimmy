// The scene: what runs together, as plain data, and one step of it all. A
// `SceneDefinition` names
//
//   entities   each with its definition and the behaviours assigned to it
//   templates  entities made many times: a pool of instances, woken by routes
//   routes     what events cause (see routes.ts)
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
//   5. render    the page draws each entity from its surface
//
// No entity reads another during a step, so the order of phase 2 never
// changes the result. A tree of entities and their positions are later steps
// of docs/scene-plan.md.

import { carryState, createState, isSettled, step, type State } from "../core/index.ts";
import { instantiate, eventRules, type Entity, type EntityDefinition, type Registry } from "./entity.ts";
import { collectEvents, type EventRule } from "./events.ts";
import { createPool, isLive, stepPool, wake, type Pool } from "./pool.ts";
import { ENDED, givenValue, type Route, type Routed, type SceneEvent } from "./routes.ts";

/** One entity in a scene: what it is, and which of its behaviours are assigned. */
export interface Placement {
  readonly definition: EntityDefinition;
  readonly behaviours: readonly string[];
}

/** An entity made many times: `size` instances, each live for `life` seconds once woken. */
export interface Template extends Placement {
  readonly size: number;
  readonly life: number;
}

/** A scene as plain data. */
export interface SceneDefinition {
  readonly entities: Readonly<Record<string, Placement>>;
  readonly templates?: Readonly<Record<string, Template>>;
  readonly routes?: readonly Route[];
}

/** An entity as it runs in a scene. Replaced, not changed, when its behaviours change. */
export interface LiveEntity {
  readonly definition: EntityDefinition;
  readonly behaviours: readonly string[];
  readonly entity: Entity;
  readonly rules: readonly EventRule[];
  readonly state: State;
}

/** A template as it runs: its entity, and the pool of its instances. */
export interface LiveTemplate {
  readonly entity: Entity;
  readonly rules: readonly EventRule[];
  readonly pool: Pool;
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
}

/** What one step produced: every event, and what the routes did with them. */
export interface SceneStep {
  readonly events: readonly SceneEvent[];
  readonly routed: readonly Routed[];
}

function live(definition: EntityDefinition, behaviours: readonly string[], registry: Registry): LiveEntity {
  const entity = instantiate(definition, behaviours, registry);
  return { definition, behaviours: [...behaviours], entity, rules: eventRules(entity), state: createState(entity.patch) };
}

/** The events `definition` could ever announce: with every behaviour it offers assigned. */
function possibleEvents(definition: EntityDefinition, registry: Registry): ReadonlySet<string> {
  return new Set(Object.keys(instantiate(definition, Object.keys(definition.behaviours ?? {}), registry).exposes.events));
}

/**
 * Check that every route names things that exist: who it listens to, an event
 * they could announce (with any of their behaviours), the template it spawns,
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
  checkRoutes(definition, registry);
  const entities: Record<string, LiveEntity> = {};
  for (const [name, placement] of Object.entries(definition.entities)) {
    entities[name] = live(placement.definition, placement.behaviours, registry);
  }
  const templates: Record<string, LiveTemplate> = {};
  for (const [name, template] of Object.entries(definition.templates ?? {})) {
    if (Object.hasOwn(entities, name)) throw new Error(`"${name}" is both an entity and a template`);
    const entity = instantiate(template.definition, template.behaviours, registry);
    templates[name] = { entity, rules: eventRules(entity), pool: createPool(entity.patch, template.size, template.life) };
  }
  return { registry, entities, templates, routes: definition.routes ?? [], pending: {}, time: 0 };
}

function find(scene: Scene, name: string): LiveEntity {
  const entity = Object.hasOwn(scene.entities, name) ? scene.entities[name] : undefined;
  if (entity === undefined) throw new Error(`the scene has no entity "${name}"`);
  return entity;
}

/**
 * Replace the entity `name` while the scene runs: a new definition, or new
 * behaviours, or both. Its patch is rebuilt; every node defined the same
 * before and after keeps its memory (see `carryState`), so the entity carries
 * on where it was. An edited property starts afresh from its new rest.
 */
export function replaceEntity(
  scene: Scene,
  name: string,
  change: { readonly definition?: EntityDefinition; readonly behaviours?: readonly string[] },
): LiveEntity {
  const before = find(scene, name);
  const after = live(change.definition ?? before.definition, change.behaviours ?? before.behaviours, scene.registry);
  const state = carryState(before.entity.patch, before.state, after.entity.patch);
  return (scene.entities[name] = { ...after, state });
}

/** Change which behaviours the entity `name` has while the scene runs (see `replaceEntity`). */
export function assignBehaviours(scene: Scene, name: string, behaviours: readonly string[]): LiveEntity {
  return replaceEntity(scene, name, { behaviours });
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
        routed.push({ event, route, instance: wake(scene.templates[route.spawn]!.pool, event.values) });
      } else {
        const value = givenValue(route, event);
        if (value === undefined) continue;
        const inputs = (scene.pending[route.give.to] ??= {});
        inputs[route.give.input] = Math.max(inputs[route.give.input] ?? 0, value);
        routed.push({ event, route, value });
      }
    }
  }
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
