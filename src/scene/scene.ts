// The scene: the entities that run together, as plain data, and one step of
// them all. A `SceneDefinition` names each entity and gives its definition
// and the behaviours assigned to it; it survives a JSON round trip.
// `createScene` makes it run: each entity instantiated, with its own state.
//
// One frame goes through fixed phases, in this order:
//
//   1. sources   the page steps its sources and merges them with the hand
//                into each entity's inputs (sources are at the scene's edge)
//   2. step      `stepScene` steps every entity, in the order the definition
//                lists them, each on its own inputs
//   3. events    `stepScene` collects every entity's events, tagged with the
//                entity that announced them
//   4. react     the page applies reactions to them (pools of rings, today)
//   5. render    the page draws each entity from its surface
//
// No entity reads another during a step, so the order of phase 2 never
// changes the result. Routing events into other entities' inputs, a tree of
// entities and their positions are later steps of docs/scene-plan.md.

import { carryState, createState, isSettled, step, type State } from "../core/index.ts";
import { instantiate, eventRules, type Entity, type EntityDefinition, type Registry } from "./entity.ts";
import { collectEvents, type Event, type EventRule } from "./events.ts";

/** One entity in a scene: what it is, and which of its behaviours are assigned. */
export interface Placement {
  readonly definition: EntityDefinition;
  readonly behaviours: readonly string[];
}

/** A scene as plain data: its entities, by name. */
export interface SceneDefinition {
  readonly entities: Readonly<Record<string, Placement>>;
}

/** An entity as it runs in a scene. Replaced, not changed, when its behaviours change. */
export interface LiveEntity {
  readonly definition: EntityDefinition;
  readonly behaviours: readonly string[];
  readonly entity: Entity;
  readonly rules: readonly EventRule[];
  readonly state: State;
}

export interface Scene {
  readonly registry: Registry;
  /** In the order the definition lists them, which is the order they step in. */
  readonly entities: Record<string, LiveEntity>;
}

/** An event, and the entity that announced it. */
export interface SceneEvent extends Event {
  readonly entity: string;
}

function live(definition: EntityDefinition, behaviours: readonly string[], registry: Registry, state?: State): LiveEntity {
  const entity = instantiate(definition, behaviours, registry);
  return { definition, behaviours: [...behaviours], entity, rules: eventRules(entity), state: state ?? createState(entity.patch) };
}

/** The scene `definition`, running: every entity built and given a fresh state. */
export function createScene(definition: SceneDefinition, registry: Registry): Scene {
  const entities: Record<string, LiveEntity> = {};
  for (const [name, placement] of Object.entries(definition.entities)) {
    entities[name] = live(placement.definition, placement.behaviours, registry);
  }
  return { registry, entities };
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
 * Phases 2 and 3: step every entity by `dt` seconds on its own inputs
 * (`inputs[name]`; an entity with none listed gets none), then collect the
 * events each announced.
 */
export function stepScene(scene: Scene, inputs: Readonly<Record<string, Readonly<Record<string, number>>>>, dt: number): SceneEvent[] {
  for (const [name, entity] of Object.entries(scene.entities)) step(entity.entity.patch, entity.state, inputs[name] ?? {}, dt);
  const events: SceneEvent[] = [];
  for (const [name, entity] of Object.entries(scene.entities)) {
    for (const event of collectEvents(entity.state, entity.rules)) events.push({ ...event, entity: name });
  }
  return events;
}

/** True when stepping again, with the same inputs, would change no entity. */
export function isSceneSettled(scene: Scene): boolean {
  return Object.values(scene.entities).every((entity) => isSettled(entity.state));
}
