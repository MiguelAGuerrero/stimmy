// The slips a scene as data can hold that nothing else says (docs/scene-check.md).
// Making a scene (`createScene`) refuses a kind, a motion, a knob or a property
// that is not there; these it lets through, and the scene is then quietly not
// what was written: a field misspelt, a motion played by an input nobody
// gives, a layer list naming what is gone, a value past its range.
//
// The fields are typed by what the engine reads, so one added there and not
// here does not compile.

import { BEATS, TEMPO, componentProperties, createScene, isArrangement, isBehaviour, isEntryUse, isHole, isMapping, type Arrangement, type ArrangementRoot, type BeatDefinition, type BehaviourMove, type BehaviourUse, type ComponentUse, type EntityDefinition, type EntryUse, type Hole, type LiveEntity, type Made, type MappingUse, type OwnRack, type Placement, type RackDefinition, type Registry, type Scene, type SceneDefinition, type ShapeMade } from "../../src/scene/index.ts";
import { BLENDS, THROUGH } from "../../src/library/index.ts";
import { VOICE_GIVES, voiceInput, type VoiceGives } from "../ui/voices.ts";

/** Every field of a T, each once: one missing, or one too many, is a type error. */
type Fields<T> = Readonly<Record<keyof Required<T>, true>>;

const SCENE: Fields<SceneDefinition> = { entities: true, templates: true, routes: true, inputs: true, root: true, beat: true, components: true, formulas: true };
const BEAT: Fields<BeatDefinition> = { bpm: true, bar: true, setBy: true, barBy: true, leansTo: true };
const PLACEMENT: Fields<Placement> = { definition: true, racks: true, position: true, parent: true, label: true, feeds: true, repeat: true };
const ENTITY: Fields<EntityDefinition> = { components: true, order: true, blend: true, repeats: true, arrangements: true, effects: true, charts: true, properties: true, rules: true, nodes: true, links: true, racks: true, feeds: true, exposes: true, reached: true, within: true, holding: true };
const COMPONENT: Fields<ComponentUse> = { kind: true, properties: true, parent: true, anchor: true, around: true, blend: true, clip: true, mask: true, hidden: true, strikes: true, plays: true, hears: true, made: true, traces: true, inside: true, fitted: true, of: true, knobs: true };
const BEHAVIOUR: Fields<BehaviourUse> = { behaviour: true, on: true, about: true, in: true, adds: true, knobs: true, moves: true, slots: true, events: true };
const MOVE: Fields<BehaviourMove> = { to: true, from: true, scale: true, by: true, ago: true, blend: true, toward: true, fills: true };
const MAPPING: Fields<MappingUse> = { map: true, shape: true, mode: true, amount: true, glide: true, about: true, targets: true };
const RACK: Fields<OwnRack> = { about: true, nodes: true, links: true, events: true };
/** What an entity's own arrangement says besides what any does. */
const ROOT: Readonly<Record<Exclude<keyof ArrangementRoot, keyof Arrangement | keyof EntryUse> | "parent" | "path" | "reach" | "functions", true>> = { parent: true, path: true, reach: true, functions: true, main: true };
const ARRANGEMENT: Fields<Arrangement> = { count: true, emits: true, steps: true, each: true, gives: true, path: true, open: true, fill: true, takes: true, given: true, alone: true, reach: true, as: true, instances: true, hands: true, where: true, fit: true, share: true, align: true, grow: true, template: true, own: true };
const ENTRY: Fields<EntryUse> = { use: true, knobs: true, id: true, path: true, over: true, fill: true, motion: true, sets: true, fit: true, share: true, align: true, grow: true, template: true, own: true, gives: true, off: true, where: true };
const SHAPE: Fields<ShapeMade> = { kind: true, properties: true, starts: true, fits: true, over: true, where: true, fit: true, share: true, align: true, grow: true, template: true, own: true, blend: true, clip: true, mask: true, hidden: true, plays: true, hears: true };
const HOLE: Fields<Hole> = { slot: true, called: true, else: true, where: true, fit: true, share: true, align: true, grow: true, template: true, own: true };

/** What is wrong with `scene`, a line each, with where; none if nothing is. What stops it being made at all is the first such thing. */
export function slipsIn(scene: SceneDefinition, registry: Registry): string[] {
  const slips = new Set<string>();
  const fields = (where: string, it: object, known: Readonly<Record<string, true>>) => {
    for (const key of Object.keys(it)) if (!Object.hasOwn(known, key)) slips.add(`${where} has a field "${key}", which nothing reads`);
  };
  const blended = (where: string, blend: string | undefined) => {
    if (blend !== undefined && blend !== THROUGH && !Object.hasOwn(BLENDS, blend)) slips.add(`${where} has the blend "${blend}", and there is none of that name`);
  };
  const made = (where: string, it: Made | ArrangementRoot, more: Readonly<Record<string, true>> = {}): void => {
    fields(where, it, { ...more, ...(isArrangement(it) ? ARRANGEMENT : isEntryUse(it) ? ENTRY : isHole(it) ? HOLE : SHAPE) });
    if ("blend" in it) blended(where, it.blend as string | undefined);
    if (isArrangement(it)) for (const [name, held] of Object.entries(it.each)) made(`${where} › ${name}`, held);
    if (isHole(it) && it.else !== undefined) made(`${where} › ${it.slot}`, it.else);
    if ("fill" in it) for (const [name, held] of Object.entries(it.fill ?? {})) made(`${where} › ${name}`, held as Made);
  };
  const rack = (where: string, it: RackDefinition) => {
    if (isBehaviour(it)) {
      fields(where, it, BEHAVIOUR);
      it.moves.forEach((move) => fields(`${where}, moving ${move.to},`, move, MOVE));
    } else if (isMapping(it)) fields(where, it, MAPPING);
    else if (!("rack" in it)) fields(where, it, RACK);
  };
  const entity = (name: string, definition: EntityDefinition, assigned: readonly string[]) => {
    fields(name, definition, ENTITY);
    blended(name, definition.blend);
    const { components = {}, arrangements = {}, repeats = {}, racks = {}, order = [] } = definition;
    for (const [key, use] of Object.entries(components)) {
      fields(`${name}: ${key}`, use, COMPONENT);
      blended(`${name}: ${key}`, use.blend);
    }
    for (const [key, root] of Object.entries(arrangements)) made(`${name}: ${key}`, root, ROOT);
    for (const [key, it] of Object.entries(racks)) {
      rack(`${name}: the motion ${key}`, it);
      if (!assigned.includes(key)) slips.add(`${name}: the motion ${key} is written and never switched on (its placement's racks)`);
    }
    // A repeat's copies are named by their number: too many to say here.
    if (Object.keys(repeats).length === 0) for (const layer of order) if (!Object.hasOwn(components, layer) && !Object.hasOwn(arrangements, layer)) slips.add(`${name}: the order names ${layer}, which is not there`);
  };

  fields("the scene", scene, SCENE);
  if (scene.beat !== undefined) fields("the beat", scene.beat, BEAT);
  for (const [name, placed] of Object.entries(scene.entities)) {
    fields(name, placed, PLACEMENT);
    entity(name, placed.definition, placed.racks);
  }
  for (const [name, { definition, racks }] of Object.entries(scene.templates ?? {})) entity(name, definition, racks);
  for (const [name, { makes, racks = {} }] of Object.entries(scene.components ?? {})) {
    made(`the component ${name}`, makes as Made);
    for (const [key, it] of Object.entries(racks)) rack(`the component ${name}: the motion ${key}`, it);
  }

  let world: Scene;
  try {
    world = createScene(scene, registry);
  } catch (error) {
    return [...slips, `it cannot be made: ${error instanceof Error ? error.message : String(error)}`];
  }
  for (const [name, live] of Object.entries(world.entities)) {
    const given = (scene.routes ?? []).flatMap((route) => ("give" in route && route.give.to === name ? [route.give.input] : []));
    running(world.copies[name]?.group ?? name, live, world, new Set(given), registry, slips);
  }
  return [...slips];
}

/** The slips only seen once it is made: what is listened to and never given, and values past their range. */
function running(name: string, live: LiveEntity, world: Scene, given: ReadonlySet<string>, registry: Registry, slips: Set<string>): void {
  const { definition, entity: { patch } } = live;
  const { components = {}, exposes: { parameters = {} } } = definition;
  const voices = new Set(Object.keys(components).flatMap((voice) => (Object.keys(VOICE_GIVES) as VoiceGives[]).map((gives) => voiceInput(voice, gives))));
  // A number written as text is read as a name: said below for what it is.
  for (const input of live.hears) if (Number.isNaN(Number(input)) && input !== BEATS && input !== TEMPO && !Object.hasOwn(world.inputs, input) && !Object.hasOwn(parameters, input) && !given.has(input) && !voices.has(input)) slips.add(`${name}: something listens to "${input}", which nothing gives`);
  /** A group's copies say it once, for the first. */
  const said = new Set<string>();
  for (const [property, { rest, range }] of Object.entries(patch.properties)) {
    const alike = property.replace(/ › | \(each\)| \d+/g, " ").replace(/ +/g, " ");
    const say = (what: string) => {
      if (!said.has(alike)) slips.add(`${name}: ${property} is ${what}`);
      said.add(alike);
    };
    const dot = property.lastIndexOf(".");
    const use = components[property.slice(0, dot)];
    // A whole number is read off a formula's by leaving out what is past the point.
    const past = use !== undefined && componentProperties(use, registry)[property.slice(dot + 1)]?.whole === true ? 1 : 1e-6;
    if (typeof rest !== "number" || !Number.isFinite(rest)) say(`${JSON.stringify(rest)}, not a number`);
    else if (range !== undefined && (rest < range.min - 1e-6 || rest >= range.max + past)) say(`${+rest.toPrecision(3)}, past its range of ${range.min} to ${range.max}`);
  }
}
