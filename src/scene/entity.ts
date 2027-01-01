// Entities: the things in a scene. An entity is defined as plain data, an
// `EntityDefinition`, which can be saved as JSON, loaded and edited. Its nodes
// are written three ways, each one plain data:
//
//   { op: ... }                 a primitive node, as the core takes it
//   { preset: "gate", ... }     a named preset with its settings
//   { states: {...}, initial }  states, compiled into a group node
//   { expression: "pulse", in: {...}, knobs: {...} }
//                               a named motion, used (expression.ts)
//
// Its racks, the ones that can be assigned to it, are named too: a
// library rack with its settings ({ rack: "breathing", ... }), or the
// entity's own, written out (nodes, links, events).
//
// `instantiate` turns a definition into an `Entity`: a patch and its surface,
// with the chosen racks assigned. Names are looked up in a `Registry`,
// passed in, so this module knows no preset by name; the library's is
// `LIBRARY` in src/library/registry.ts.
//
// The surface, `exposes`, is all the rest of the scene may use:
//
//   properties  the values a renderer reads (radius, glow, colour ...)
//   events      named moments, each a flag of the patch, carrying values
//   parameters  values it is given by name, each with its range: a template's
//               as it is spawned (where a ring starts), a copy's place
//
// Entities see each other only through events: nothing outside reads an
// entity's nodes or states. A change of state that matters outside is
// announced as an event ("excited"), so its insides can be renamed or rebuilt
// without breaking anything that listens.

import type { SensesDefinition } from "./senses.ts";
import { rulesOfEach, rulesWritten, type Rules } from "./rules.ts";
import { rackWords } from "./motions.ts";
import { arrangeAll, ARRANGEMENT_BUDGET, composeLive, formulaBody, formulaNodes, controlLook, copyCentres, isMadeLink, isMadeNode, pathName, withControl, withControlLook, type ArrangementRoot, type Clip, type LibraryEntry, type Looks } from "./arrange.ts";
import { heardIn, resolveHeld, withComponents } from "./component.ts";
import { compose, type Rack } from "./rack.ts";
import { asHeard, checkReach, copyScope, isThing, ownOf, says, type Reach, type Reached, type ReachedParts, type Spread } from "./reach.ts";
import type { Touching } from "./touched.ts";
import { chartNodes, ownInputs, ownRefs, readingOf, TOUCHED, type Body, type Chart, type Charted } from "./chart.ts";
import { checkEvents, type EventRule } from "./events.ts";
import { buildExpression, checkWires, expressionOf, isExpressionUse, type ExpressionDefinition, type ExpressionUse, type OnSound } from "./expression.ts";
import type { LayOut } from "./flex.ts";
import { evaluate, namesIn, readsSent, type Formula, type OwnFunctions } from "./formula.ts";
import { formulaIn, formulaRef } from "./named.ts";
import type { Shape } from "./inputs.ts";
import { SENDS, sentNodes } from "./sent.ts";
import { isLive, Sums, type Emit, type Val } from "./live.ts";
import { within } from "./where.ts";
import { compiling, finish, type Pieces } from "../core/index.ts";
import type { GroupNode, GroupPhase, Link, Node, Patch, Property, Range, Ref, State, Switch } from "../core/index.ts";

// ---------------------------------------------------------------- the surface

/** An event an entity announces: on steps where `when` is non-zero, carrying the named nodes' values. */
export interface ExposedEvent {
  readonly when: string;
  readonly carry?: Readonly<Record<string, string>>;
}

export interface Surface {
  readonly properties: readonly string[];
  readonly events: Readonly<Record<string, ExposedEvent>>;
  /**
   * Its parameters: the values it is given by name (where a ring starts), each with
   * the values it may take. Its nodes read them by name. Signals and its
   * feeds give them; an editor offers them.
   */
  readonly parameters?: Readonly<Record<string, Parameter>>;
}

/** A parameter: the values it may take, and what it means. */
export interface Parameter extends Range {
  /** One line saying what it is, for an editor ("how lively it is"). */
  readonly about?: string;
}

/** An entity as it runs: its patch, and the surface it shows the scene. */
export interface Entity {
  readonly patch: Patch;
  readonly exposes: Surface;
  /**
   * For each link of the patch, in order (as `compile` keeps them): the name of
   * the assigned rack that brought it, or null for the entity's own. Set by
   * `assemble`; an entity made by hand without racks may leave it out.
   */
  readonly linkRacks?: readonly (string | null)[];
}

// ---------------------------------------------------------------- definitions

/** A value that survives a JSON round trip. */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };

/** Settings for a named preset, phase or rack. */
export type Settings = Readonly<Record<string, Json>>;

/** A named preset: `{ preset: "gate", input: "press" }`. Its id is the key it is written under. */
export interface PresetUse {
  readonly preset: string;
  readonly [setting: string]: Json;
}

/** A named phase: `{ phase: "ramp", to: 0, duration: 0.4, curve: "easeOut" }`. */
export interface PhaseUse {
  readonly phase: string;
  readonly [setting: string]: Json;
}

/**
 * One state: the phase it runs, and where it goes. `on` maps a trigger (a
 * reference, read as a flag) or "done" (the phase has finished) to the next
 * state. Triggers are tried in the order states and their `on` are written.
 */
export interface StateDefinition {
  readonly phase: PhaseUse;
  readonly on?: Readonly<Record<string, string>>;
}

/** States, in the words of XState and SCXML; compiled into a group node. */
export interface StatesDefinition {
  readonly initial: string;
  readonly states: Readonly<Record<string, StateDefinition>>;
}

export type NodeDefinition = Node | PresetUse | StatesDefinition | ExpressionUse;

/** A rack written out with its entity: nodes, the links that drive properties, events. */
export interface OwnRack {
  /** One line saying what it does, for an editor. */
  readonly about?: string;
  readonly nodes: Readonly<Record<string, NodeDefinition>>;
  readonly links: readonly Link[];
  readonly events?: Readonly<Record<string, ExposedEvent>>;
}

/** A named rack from the registry: `{ rack: "breathing", id: "breath", ... }`; `about` is not a setting. */
export interface RackUse {
  readonly rack: string;
  readonly [setting: string]: Json;
}

/** Where a behaviour moves a property, from one of its outputs (the first if none is named), as a link does. */
export interface BehaviourMove {
  readonly to: string;
  readonly from?: string;
  readonly scale?: number;
  /** What changes its amount (`scale`), added to it. */
  readonly by?: readonly BehaviourWire[];
  /** Moves it by what `from` was this many seconds ago. */
  readonly ago?: number;
  readonly blend?: Link["blend"];
  readonly toward?: number;
  /** What it moves is the most it comes to: `scale` of that is taken away at rest, and given back as `from` goes to 1 (a bar that a beat fills). */
  readonly fills?: true;
}

/**
 * A behaviour: a motion from the library added to one of the entity's
 * components (`on`), with what drives each of its inputs (a scene's input, a
 * parameter, another property, a node; none for one that runs on its own
 * clock), its knobs, and what it moves: properties of that component or of
 * one nested in it. Assigned and removed as a rack; its node is the rack's
 * name, so its outputs are "<name>.<output>".
 */
export interface BehaviourUse {
  readonly behaviour: string;
  readonly on: string;
  readonly about?: string;
  readonly in?: Readonly<Record<string, string | number>>;
  /** What is added to its inputs, over what feeds them: other motions, or the scene's inputs, each by an amount. */
  readonly adds?: Readonly<Record<string, readonly BehaviourAdd[]>>;
  readonly knobs?: Readonly<Record<string, Json>>;
  /** None for a motion that only plays another (`adds`). */
  readonly moves: readonly BehaviourMove[];
  /** On a group: the copies that play it, those for which this formula of a copy's numbers is not 0. All of them if absent. */
  readonly slots?: Formula;
  readonly events?: Readonly<Record<string, ExposedEvent>>;
}

/**
 * One motion's say in another's input (docs/mockups/drives.html): `amount`
 * times `from`, another rack's output ("breathing.amount") or one of the
 * scene's inputs, added to what the input is. It is read a step late, so two
 * motions may play each other, and one itself, without a loop; a rack that is
 * off or gone adds nothing.
 */
export interface BehaviourAdd extends BehaviourWire {
  /** What changes its amount, added to it. */
  readonly by?: readonly BehaviourWire[];
}

/** A source and how much of it: another rack's output, or one of the scene's inputs. */
export interface BehaviourWire {
  readonly from: string;
  readonly amount: number;
}

/** All a behaviour reads, by name: what feeds its inputs, and the wires on them and on its amounts. */
export const sourcesOf = (use: BehaviourUse): string[] => [...heardIn(use), ...wiresOf(use).map(({ from }) => from)];

/** Every source `use` is given an amount of: on its inputs, and on its amounts. */
export function wiresOf(use: BehaviourUse): BehaviourWire[] {
  const adds = Object.values(use.adds ?? {}).flat();
  return [...adds, ...[...adds, ...use.moves].flatMap((item) => item.by ?? [])];
}

/**
 * How a mapping's input acts on its targets (docs/mappings-plan.md), after a
 * DAW's controller mapping:
 *
 *   set     each target follows the input across its range (a level, a
 *           direction); a moment or a span puts it at its strength's place,
 *           where it stays
 *   nudge   moves it along its range: by `amount` times the strength at each
 *           moment, at `amount` per second while a span or level is on (a
 *           direction says which way)
 *   toggle  flips it between the ends of its range each time the input comes
 *           on (a level: crosses ½)
 *   hold    at the end of its range while the input is on, back when it lets
 *           go; a moment holds for the glide (at least ¼ s), then comes back
 *           over as long again
 */
export type MappingMode = "set" | "nudge" | "toggle" | "hold";

/** A property a mapping sets, and the range the input spans on it: at 0 `from`, at 1 `at`. */
export interface MappingTarget {
  readonly to: string;
  readonly from: number;
  readonly at: number;
}

/**
 * A mapping: one of the scene's inputs, straight to properties, each over a
 * range of its own, in a mode. It sets the properties' base: links and
 * behaviours act on top. Assigned and removed as a rack; its node is the
 * rack's name, its position in the ranges (0 to 1).
 */
export interface MappingUse {
  /** The input it hears. */
  readonly map: string;
  /** The input's shape, as the scene defines it. A level if absent. */
  readonly shape?: Shape;
  /** Set if absent. */
  readonly mode?: MappingMode;
  /** For a nudge: how far a moment moves it, or how far it moves in a second. ¼ if absent. */
  readonly amount?: number;
  /** Seconds it takes each target to reach a new value. At once if absent. */
  readonly glide?: number;
  readonly about?: string;
  readonly targets: readonly MappingTarget[];
}

export type RackDefinition = OwnRack | RackUse | BehaviourUse | MappingUse;

export const isBehaviour = (rack: RackDefinition): rack is BehaviourUse => "behaviour" in rack;
export const isMapping = (rack: RackDefinition): rack is MappingUse => "map" in rack;

/** What a property is, for an editor and a renderer: a length in pixels, an amount from 0 to 1, an angle in degrees (it wraps), or a plain number. */
export type PropertyType = "length" | "amount" | "angle" | "number";

/** A property a component kind can render: its type and what it means, with its rest and range. */
export interface PropertyKind extends Property {
  readonly type: PropertyType;
  /** What a person calls it, in plain words ("size" for a radius): the editor shows it rather than its name. */
  readonly label?: string;
  readonly about?: string;
  /**
   * Where the Inspector shows it (docs/mockups/lanes.html, after Unity and
   * Unreal): what a person looks for, not where it is stored. Shape when not said.
   */
  readonly section?: PropertySection;
  /** Rarely changed: under its section's Advanced fold, as Unreal's Details panel folds a category's rare properties. */
  readonly advanced?: boolean;
  /** Another of its kind's properties, without which it changes nothing: read, and offered by an editor, only while that one is above 0 (a stroke's colour, with its width). */
  readonly with?: string;
  /** It goes round, as an angle does: a link may take it on and on. */
  readonly wraps?: boolean;
  /** It is a count (a polygon's sides): drawn to the nearest whole number, and an editor sets it to whole numbers only. */
  readonly whole?: boolean;
  /** It is one of a few things rather than an amount: what each whole number from 0 stands for. An editor shows them to pick from. */
  readonly choices?: readonly string[];
  /** A point of a curve (`ComponentKind.curves`): worked out from the property whose curve it is, so an editor shows that one alone. */
  readonly inner?: true;
  /** Most never use it (where a stroke starts): an entity has it only of a component that says it, or that something linked to it does, so what is never used costs nothing. Without it, it is as it rests. */
  readonly spare?: true;
}

/** The Inspector's sections, in its order: where it is, its form, how it looks, how it sounds. */
export type PropertySection = "transform" | "shape" | "appearance" | "sound";
export const SECTIONS: readonly PropertySection[] = ["transform", "shape", "appearance", "sound"];

/**
 * A kind of component (a disc, a ring): every property it can render, and
 * the roles code outside it may ask about, so nothing else names a kind or
 * its properties: how far it reaches, its colours, the glyph that stands for it.
 */
export interface ComponentKind {
  readonly about: string;
  readonly properties: Readonly<Record<string, PropertyKind>>;
  /** Its length that says how far it reaches from its centre ("radius"): what a touch, a frame and a nested component measure. A kind that is heard has none. */
  readonly reach?: string;
  /** Its length that a corner of its box changes, its proportions kept, when not its reach (a glow's spread: its reach is only where it starts). */
  readonly sized?: string;
  /** For one that lies along its turn from its place, `reach` long: its length that says how thick it is. */
  readonly thick?: string;
  /**
   * Heard rather than seen: the audio renderer plays it from its properties
   * (web/audio/voices.ts), the drawing leaves it out, and it reaches nowhere.
   */
  readonly heard?: boolean;
  /** Heard, and no sound of its own: how the sounds played over the scene are bent, by its properties (web/audio/bend.ts). */
  readonly bends?: true;
  /** It gives light, adding to what is beneath it; another seen kind is a body, and covers it. */
  readonly light?: boolean;
  /** Neither drawn nor heard: a point others nest in (a pivot), with no reach. */
  readonly unseen?: boolean;
  /** An unseen kind that is drawn all the same while any of these properties of it is above 0: a path with a stroke or a fill. */
  readonly seenBy?: readonly string[];
  /** Unseen, and a layer all the same: what is beneath it is changed by its properties (an effect, src/library/effects.ts). */
  readonly filter?: true;
  /** Where it is changes nothing: it has no place, turn or scale to set. */
  readonly nowhere?: true;
  /**
   * Its properties that a formula may make a curve of, reading `along` (0 at one end of the shape, 1 at the other), and
   * at how many points it is worked out: kept as `<name>1` ... , each added to the property itself (src/scene/curved.ts).
   */
  readonly curves?: Readonly<Record<string, number>>;
  /** Its colours, each three of its properties, "<name>.l", ".c" and ".h" (OKLCH); the first is its colour. */
  readonly colours?: readonly string[];
  /** A character that stands for it in a list. */
  readonly glyph?: string;
  /** Its colours in plain words, by name ("fill" is "colour"). */
  readonly colourLabels?: Readonly<Record<string, string>>;
  /** The box round it, what an editor outlines and a finger drags to move it: with one, it can be moved and turned in place. */
  readonly box?: ShapeBox;
  /** What of it is shaped by dragging on the scene, besides its place and turn. */
  readonly handles?: readonly ShapeHandle[];
}

/**
 * The sides of a shape's box (docs/implementation-steps.md, step 232), each a
 * formula of the kind's properties by name, as the shape is drawn: in its own
 * frame, its place at 0, y down, before its scale and its turn.
 */
export interface ShapeBox {
  readonly left: Formula;
  readonly right: Formula;
  readonly top: Formula;
  readonly bottom: Formula;
}

/**
 * A handle on a shape: where it sits, and what dragging it does, in the same
 * frame and names as the box. What it does also reads `x` and `y`, where the
 * finger has taken it, the properties staying as they were when it began.
 */
export interface ShapeHandle {
  readonly name: string;
  /** A point of the shape itself, drawn right on it; the others are its box's, drawn a little out from it. */
  readonly own?: boolean;
  /** Between two such points: drawn smaller than they are. */
  readonly between?: boolean;
  readonly x: Formula;
  readonly y: Formula;
  /** Each property it changes, and what to. */
  readonly set?: Readonly<Record<string, Formula>>;
  /** Where the shape's own place goes, if the handle carries it (a line's start). */
  readonly move?: { readonly x: Formula; readonly y: Formula };
  /** Degrees added to its turn. */
  readonly turn?: Formula;
  /** There only while this is above 0 (a corner past how many there are). */
  readonly when?: Formula;
}

/**
 * One component of an entity: its kind, and the rests and ranges it changes.
 * Nested under a `parent` (an earlier component of the same entity), its
 * place is the parent's: its x and y are moved and scaled with the parent's,
 * its scale multiplied by the parent's. Anchored at the parent's `edge`, its
 * reach is measured from the parent's reach rather than its centre: a ring
 * 24 px outside a disc stays 24 px outside however the disc grows.
 */
export interface ComponentUse {
  readonly kind: string;
  readonly properties?: Readonly<Record<string, Partial<Property>>>;
  readonly parent?: string;
  /** Where its reach is measured from: the parent's centre (the default) or its edge. */
  readonly anchor?: "centre" | "edge";
  /**
   * Anchored at an edge, whose: an earlier component's, in place of its parent's. A ring round a disc that is beside
   * it in a group, not nested in it, stays 24 px outside the disc however the disc grows. One that is gone, or not
   * earlier, is of no size: the reach is then from the centre.
   */
  readonly around?: string;
  /**
   * How it meets what is beneath it, with all that is nested in it: one of the
   * registry's `blends`. None: as its kind does, a body covering, light
   * adding. The engine does not read it (docs/layers-plan.md).
   */
  readonly blend?: string;
  /**
   * Shown only where the layer beneath it is, or only where that is not: the
   * nearest beneath it that is not clipped itself, which several may share. A
   * filter (`ComponentKind.filter`) "inside" one is done to it alone.
   */
  readonly clip?: Clip;
  /** Not shown itself: a shape for what is clipped to it. */
  readonly mask?: true;
  /** Not drawn, nor what is nested in it or clipped to it. */
  readonly hidden?: true;
  /**
   * Events of its entity that strike it: a heard component plays a note at
   * each (a voice's pluck, web/audio/voices.ts). The engine does not read it.
   */
  readonly strikes?: readonly string[];
  /**
   * What a heard component plays when its entity is touched: the audio
   * renderer's own data (web/sources/voice.ts), kept with the component and
   * not read by the engine. Without it, it sounds by itself.
   */
  readonly plays?: object;
  /** The inputs it is played by, which its entity then listens to as if something in it read them. */
  readonly hears?: readonly string[];
  /**
   * The arrangement that made it (`EntityDefinition.arrangements`): it is
   * made again from the arrangement whenever the definition is expanded, so
   * it is changed through the arrangement, not by itself.
   */
  readonly made?: string;
  /** For a path that draws itself, with a stroke or a fill: the layout whose line it is (`guideOf`). Made with it, never written. */
  readonly traces?: object;
  /** For an arrangement's control: it is inside a component, there for its own motions, and changed where the component is. */
  readonly inside?: true;
  /** Made as large as its room (`fit`): what each of its properties was multiplied by, so an edit of what is seen can be written as what was asked for. */
  readonly fitted?: Readonly<Record<string, number>>;
  /** For an arrangement's control (src/scene/arrange.ts, `controlsOf`): the kind whose properties it has, itself unseen. */
  readonly of?: string;
  /** Properties of its own, besides its kind's: a path's steps' knobs. */
  readonly knobs?: Readonly<Record<string, PropertyKind>>;
}

/** A kind of effect on a picture already drawn (a kaleidoscope): its knobs, as a component kind's properties (docs/effects-plan.md). */
export interface EffectKind {
  readonly about: string;
  /** What it changes is where the scene is seen from, not the picture once drawn (a camera): a scene has one, and it has no place in the order. */
  readonly view?: true;
  readonly properties: Readonly<Record<string, PropertyKind>>;
}

/** One effect in use: its kind, and the rests and ranges it changes. */
export interface EffectUse {
  readonly kind: string;
  /** Switched off: its knobs are there, and it is not done. A renderer reads this; the engine does not. */
  readonly off?: boolean;
  readonly properties?: Readonly<Record<string, Partial<Property>>>;
}

/**
 * A block of components, nodes and links made `count` times
 * (docs/visuals-gaps.md, point 1). Each copy's names get the block's name
 * and the copy's number: in a block "petal", a component "petal" becomes
 * "petal 1", "petal 2" ... (its properties "petal 1.x" ...), and any other
 * name, a component "arm" or a node "turn", "petal 1 arm", "petal 1 turn"
 * .... A name the block
 * does not define (the entity's own nodes, parameters and components) is
 * left as it is, so every copy can read the same clock or nest in the same
 * component. Three values tell copies apart, wherever a reference may be:
 * "@index" (0 to count − 1), "@share" (index / count, a share of a turn) and
 * "@count". Expanded to plain components, nodes and links before anything
 * else reads the definition (`expandRepeats`).
 */
export interface RepeatDefinition {
  readonly count: number;
  readonly components?: Readonly<Record<string, ComponentUse>>;
  readonly nodes?: Readonly<Record<string, NodeDefinition>>;
  readonly links?: readonly Link[];
}

/** An entity as plain data. */
export interface EntityDefinition {
  /**
   * Its components, by name, in the order they are drawn: each gives it a
   * property per thing its kind renders, named "<component>.<property>"
   * ("disc.radius"), and its place ("disc.x", "disc.y", "disc.scale").
   * They are exposed without being listed.
   */
  readonly components?: Readonly<Record<string, ComponentUse>>;
  /**
   * Its components and groups, by name, back to front, where that is not the
   * order they are written in (src/scene/layers.ts): one not named here is in
   * front of those that are, one before its own parent behind it.
   */
  readonly order?: readonly string[];
  /** How all of it, as one picture, meets what is beneath it (docs/layers-plan.md); its own property `opacity`, if it has one, fades it. */
  readonly blend?: string;
  /** Blocks made many times, by name (`RepeatDefinition`): their copies come after `components`, in order. */
  readonly repeats?: Readonly<Record<string, RepeatDefinition>>;
  /**
   * Arrangements, by name (src/scene/arrange.ts, docs/components-plan.md): a
   * fixed count of copies placed by formulas, made into components after
   * the repeats' when the definition is expanded. Kept in the expanded
   * definition, so an editor can change them and expand it again.
   */
  readonly arrangements?: Readonly<Record<string, ArrangementRoot>>;
  /**
   * Effects on its picture once drawn, by name, in the order they are done
   * (docs/effects-plan.md): each knob a property, "<effect>.<property>".
   * Only a scene's root has them so far: there they act on the whole picture.
   */
  readonly effects?: Readonly<Record<string, EffectUse>>;
  /** Its states, a diagram for each component (or group's path) that has them; "" is the whole entity (src/scene/chart.ts). Always on. */
  readonly charts?: Readonly<Record<string, Chart>>;
  /** Properties of its own, besides its components'. */
  readonly properties: Readonly<Record<string, Property>>;
  /** Its rules: values worked out by a line of formula each, by name (rules.ts): what an arrow, a link or a formula of it reads. */
  readonly rules?: Rules;
  readonly nodes: Readonly<Record<string, NodeDefinition>>;
  readonly links: readonly Link[];
  /** The racks that can be assigned to it, by name. */
  readonly racks?: Readonly<Record<string, RackDefinition>>;
  /**
   * What feeds its parameters by default, from the scene's inputs: placed
   * with it, and replaced by a scene that says otherwise (scene.ts).
   */
  readonly feeds?: Feeds;
  readonly exposes: Surface;
  /** What its groups' reaches make (src/scene/reach.ts), in an expanded definition only: never written, never kept. */
  readonly reached?: ReachedParts;
  /** The motions of the components its groups use (component.ts), always on: made afresh each time it is expanded, never kept. */
  readonly within?: Readonly<Record<string, RackDefinition>>;
  /** Made with the arrangements, never written: those of `racks` that move whatever a path holds, moving what it holds now (`resolveHeld`). */
  readonly holding?: Readonly<Record<string, RackDefinition>>;
}

/**
 * What feeds an entity's parameters: nodes that read the scene's inputs (a
 * tap, a hold, a sound's marks), and the node that gives each parameter.
 * Stepped before the entity, each step, with its own memory; what it gives is
 * merged with any signal for the same parameter. No scene of
 * the page uses them: what a tap plays is a motion on the entity (step 212).
 */
export interface Feeds {
  /** One line saying what it does, for an editor. */
  readonly about?: string;
  readonly nodes: Readonly<Record<string, NodeDefinition>>;
  /** Parameter → the node that gives it. */
  readonly gives: Readonly<Record<string, string>>;
}

// ---------------------------------------------------------------- the registry

/** An entity's states, what they are on by name: its own, and those its components bring that it does not say otherwise of. */
export const chartsOf = ({ charts, reached }: EntityDefinition): Readonly<Record<string, Chart>> => ({ ...reached?.charts, ...charts });

/** What a preset does, by what it takes in and gives out: the folder it is filed in. */
export type PresetKind = "generator" | "detector" | "response";

/** A named thing: the settings it accepts, and how it is built from them. */
export interface Entry<T> {
  readonly settings: readonly string[];
  readonly build: T;
  /** For a preset, and for a rack built of one: what kind of device it is. Shown by the editor. */
  readonly kind?: PresetKind;
  /** What a person calls it, in plain words ("quick taps add up"): the editor shows it rather than its name. */
  readonly label?: string;
}

/** What names mean. Every build gets the registry too, for settings that are themselves phases. */
export interface Registry {
  readonly presets: Readonly<Record<string, Entry<(id: string, settings: Settings, registry: Registry) => Record<string, Node>>>>;
  readonly phases: Readonly<Record<string, Entry<(settings: Settings, registry: Registry) => GroupPhase>>>;
  readonly racks: Readonly<Record<string, Entry<(settings: Settings, registry: Registry) => Rack>>>;
  /** Motions, as data: groups of nodes with their own inputs, outputs and knobs. */
  readonly expressions?: Readonly<Record<string, ExpressionDefinition>>;
  /** Component kinds, as data: what an entity can be made of. */
  readonly components?: Readonly<Record<string, ComponentKind>>;
  /** Effect kinds, as data: what can be done to a picture once drawn. */
  readonly effects?: Readonly<Record<string, EffectKind>>;
  /** What every component has besides its kind's properties: its place. */
  readonly place?: Readonly<Record<string, PropertyKind>>;
  /** What one has besides where it says so: when it sends (src/scene/sent.ts). */
  readonly sends?: PropertyKind;
  /** Library entries, as data: named steps, shapes and compositions that arrangements use (src/scene/arrange.ts). */
  readonly entries?: Readonly<Record<string, LibraryEntry>>;
  /** Formulas of the scene's own, by name (named.ts). */
  readonly functions?: OwnFunctions;
  /** How a formula reads the running scene, as data: time, a hold, a tap, a finger (src/scene/senses.ts). */
  readonly senses?: SensesDefinition;
  /** What lays out the rooms of a row, a column, cells and a stack (src/scene/flex.ts). */
  readonly layOut?: LayOut;
  /** How large the scene is, where whoever draws it says: a group that fills it (`fit: "fill"`) is laid out in it, as CSS's root is the viewport. */
  readonly room?: { readonly w: number; readonly h: number };
  /** When a motion with these knobs lands on the sound `id`, where whoever plays the sounds knows them; without it, such a motion is at rest. */
  readonly landsOn?: (id: string, knobs: Readonly<Record<string, Json>>) => OnSound;
}

function lookup<T>(kind: string, entries: Readonly<Record<string, Entry<T>>>, name: string, settings: Settings): T {
  const entry = Object.hasOwn(entries, name) ? entries[name] : undefined;
  if (entry === undefined) throw new Error(`no ${kind} is called "${name}"`);
  for (const key of Object.keys(settings)) {
    if (!entry.settings.includes(key)) throw new Error(`the ${kind} "${name}" has no setting "${key}"`);
  }
  return entry.build;
}

function without(use: Readonly<Record<string, Json>>, key: string): Settings {
  const { [key]: _, ...settings } = use;
  return settings;
}

/** A named phase, built. */
export function buildPhase(use: PhaseUse, registry: Registry): GroupPhase {
  return lookup("phase", registry.phases, use.phase, without(use, "phase"))(without(use, "phase"), registry);
}

/** States as a group node: each state's phase, and a switch for each of its `on`. */
export function buildStates(definition: StatesDefinition, registry: Registry): GroupNode {
  if (!(definition.initial in definition.states)) throw new Error(`the initial state "${definition.initial}" is not a state`);
  const phases: Record<string, GroupPhase> = {};
  const switches: Switch[] = [];
  for (const [name, state] of Object.entries(definition.states)) {
    phases[name] = buildPhase(state.phase, registry);
    for (const [when, to] of Object.entries(state.on ?? {})) {
      if (!(to in definition.states)) throw new Error(`the state "${name}" goes to "${to}", which is not a state`);
      switches.push({ from: name, when, to });
    }
  }
  return { op: "group", start: definition.initial, phases, switches };
}

/** Node definitions as the core's nodes: primitives as they are, presets and states built. */
export function buildNodes(definitions: Readonly<Record<string, NodeDefinition>>, registry: Registry): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  const add = (id: string, node: Node) => {
    if (id in nodes) throw new Error(`the node "${id}" is defined twice`);
    nodes[id] = node;
  };
  checkWires(definitions, registry);
  for (const [id, definition] of Object.entries(definitions)) {
    if (isExpressionUse(definition)) {
      for (const [name, node] of Object.entries(buildExpression(id, definition, registry, buildNodes))) add(name, node);
    } else if ("preset" in definition) {
      const settings = without(definition, "preset");
      const built = lookup("preset", registry.presets, definition.preset, settings)(id, settings, registry);
      for (const [name, node] of Object.entries(built)) add(name, node);
    } else if ("states" in definition) {
      add(id, buildStates(definition, registry));
    } else {
      add(id, definition);
    }
  }
  return nodes;
}

/**
 * A behaviour that some groups' copies each play for themselves: once as it
 * is, for all it moves besides, and once a copy, hearing what that copy
 * hears and moving that copy's own properties.
 */
function* buildSpread(use: BehaviourUse, registry: Registry, name: string, spreads: readonly Spread[], rests: (component: string) => ComponentPlace | undefined): Pieces<Rack> {
  const { events: _events, ...silent } = use;
  const rest = use.moves.filter((move) => !spreads.some((spread) => spread.own.has(move.to)));
  // One that hears what a copy's thing sounds has nothing to hear for all of them at once.
  const alone = rest.length === 0 && sourcesOf(use).some((from) => spreads.some(({ arrangement }) => isThing(from, arrangement)));
  const built: Rack[] = [alone ? { nodes: {}, links: [] } : buildRack({ ...use, moves: rest }, registry, name, movedAt(use, rests))];
  for (const spread of spreads) {
    const moves = use.moves.filter((move) => spread.own.has(move.to));
    const path = rests(spread.path ?? pathName(spread.arrangement));
    for (let i = 0; i < spread.copies; i++) {
      if (spread.plays?.[i] === false) continue;
      yield;
      built.push(buildRack({
        ...silent,
        ...(use.in === undefined ? {} : { in: Object.fromEntries(Object.entries(use.in).map(([port, from]) => [port, asHeard(from, spread, i)])) }),
        ...(use.adds === undefined ? {} : { adds: Object.fromEntries(Object.entries(use.adds).map(([port, adds]) => [port, adds.map((add) => ({ ...heardWire(add, spread, i), ...(add.by === undefined ? {} : { by: add.by.map((wire) => heardWire(wire, spread, i)) }) }))])) }),
        ...(spread.each === undefined ? {} : { knobs: { ...use.knobs, [spread.each]: Number(use.knobs?.[spread.each] ?? registry.expressions![use.behaviour]!.knobs![spread.each]!.default) + i } }),
        moves: moves.map((move) => ({ ...move, to: ownOf(spread.arrangement, i, move.to), ...(move.by === undefined ? {} : { by: move.by.map((wire) => heardWire(wire, spread, i)) }) })),
      }, registry, ownOf(spread.arrangement, i, name), path === undefined ? undefined : from(path, spread.at[i]!)));
    }
  }
  return { nodes: Object.assign({}, ...built.map((rack) => rack.nodes)), links: built.flatMap((rack) => rack.links), ...(built[0]!.events === undefined ? {} : { events: built[0]!.events }) };
}

const heardWire = <T extends BehaviourWire>(wire: T, spread: Spread, i: number): T => ({ ...wire, from: asHeard(wire.from, spread, i) });

/** `at`, in the frame of `place`, from the middle of the entity. */
function from(place: ComponentPlace, at: { readonly x: number; readonly y: number }): { x: number; y: number } {
  const turn = (place.angle * Math.PI) / 180;
  const [x, y] = [at.x * place.scale, at.y * place.scale];
  return { x: place.x + x * Math.cos(turn) - y * Math.sin(turn), y: place.y + x * Math.sin(turn) + y * Math.cos(turn) };
}
/** Where what a behaviour moves is at rest: the component of its first move, or the group it is in. */
function movedAt(use: BehaviourUse, rests: (component: string) => ComponentPlace | undefined): ComponentPlace | undefined {
  const to = use.moves[0]?.to;
  return to === undefined ? undefined : rests(to.slice(0, to.indexOf("."))) ?? rests(use.on);
}

/** A rack definition, built; a behaviour's node is named `name`, and what it moves is `at` a place at rest. */
export function buildRack(definition: RackDefinition, registry: Registry, name = "behaviour", at?: { readonly x: number; readonly y: number }): Rack {
  if (isMapping(definition)) return buildMapping(definition, name);
  if (isBehaviour(definition)) {
    const added = buildAdds(definition, registry, name);
    const given: Record<string, string | number> = { ...definition.in, ...added.in };
    // A place is heard from the middle of the entity, and is given from the middle of what is moved.
    const { measured } = expressionOf({ expression: definition.behaviour }, registry);
    if (measured !== undefined && at !== undefined) for (const [port, off] of [[measured.across, -at.x], [measured.up, at.y]] as const) {
      if (off === 0 || typeof given[port] !== "string") continue;
      const here = `${name}<${port}`;
      added.nodes[here] = { op: "add", a: given[port], b: off / measured.far };
      given[port] = here;
    }
    const use: ExpressionUse = { expression: definition.behaviour, ...(Object.keys(given).length === 0 ? {} : { in: given }), ...(definition.knobs === undefined ? {} : { knobs: definition.knobs }) };
    const outputs = Object.keys(expressionOf(use, registry).outputs);
    const amounts: Record<string, Node> = {};
    const links: Link[] = definition.moves.map((move, i) => {
      const from = move.from ?? outputs[0]!;
      if (!outputs.includes(from)) throw new Error(`the behaviour "${definition.behaviour}" has no output "${from}"`);
      let source = `${name}.${from}`;
      if (move.ago !== undefined && move.ago > 0) {
        amounts[`${amountNode(name, move.to)}.ago`] = { op: "delay", x: source, seconds: move.ago };
        source = `${amountNode(name, move.to)}.ago`;
      }
      if (move.fills === true) {
        amounts[`${amountNode(name, move.to)}.short`] = { op: "add", a: source, b: -1 };
        source = `${amountNode(name, move.to)}.short`;
      }
      const wired = (move.by ?? []).length === 0 ? undefined : buildAmount(move, i, source, expressionOf(use, registry).grows?.includes(from) === true, name, amounts);
      return { from: wired ?? source, to: move.to, scale: wired === undefined ? move.scale ?? 1 : 1, ...(move.fills === true ? { blend: "multiply" as const } : move.blend === undefined ? {} : { blend: move.blend }), ...(move.toward === undefined ? {} : { toward: move.toward }) };
    });
    return { nodes: { ...added.nodes, ...buildNodes({ [name]: use }, registry), ...amounts }, links, ...(definition.events === undefined ? {} : { events: definition.events }) };
  }
  if ("rack" in definition) {
    const settings = without(without(definition, "rack"), "about");
    return lookup("rack", registry.racks, definition.rack, settings)(settings, registry);
  }
  return { nodes: buildNodes(definition.nodes, registry), links: definition.links, events: definition.events };
}

/** `base` plus each wire's amount of its source, read a step late, as nodes named by `at`: where the sum is. */
function buildSum(base: string | number, wires: readonly BehaviourAdd[], at: (part: string) => string, nodes: Record<string, Node>): string {
  let sum: string | number = base;
  wires.forEach(({ from, amount, by = [] }, i) => {
    const much = by.length === 0 ? amount : buildSum(amount, by, (part) => at(`amount${i}.${part}`), nodes);
    nodes[at(`was${i}`)] = { op: "previous", x: from };
    nodes[at(`by${i}`)] = { op: "multiply", a: at(`was${i}`), b: much };
    nodes[at(`sum${i}`)] = { op: "add", a: sum, b: at(`by${i}`) };
    sum = at(`sum${i}`);
  });
  return String(sum);
}

/** The nodes of a move whose amount is changed (`by`): where what it moves the property by is. */
function buildAmount(move: BehaviourMove, index: number, from: string, grows: boolean, name: string, nodes: Record<string, Node>): string {
  const at = (part: string) => `${amountNode(name, move.to)}.${part}`;
  if (Object.hasOwn(nodes, at("now"))) throw new Error(`the behaviour "${name}" moves "${move.to}" twice, and its amount there is changed (move ${index + 1})`);
  const sum = buildSum(move.scale ?? 1, move.by!, at, nodes);
  // A mix goes from none of it to all of it.
  nodes[at("now")] = move.blend === "mix" ? { op: "clamp", x: sum, min: 0, max: 1 } : { op: "add", a: sum, b: 0 };
  if (!grows) {
    nodes[at("moved")] = { op: "multiply", a: from, b: at("now") };
    return at("moved");
  }
  // Only what it has gone since the last step is at the amount now, so a wheel changes pace rather than jumping.
  nodes[at("before")] = { op: "previous", x: from };
  nodes[at("back")] = { op: "multiply", a: at("before"), b: -1 };
  nodes[at("gone")] = { op: "add", a: from, b: at("back") };
  nodes[at("more")] = { op: "multiply", a: at("gone"), b: at("now") };
  nodes[at("last")] = { op: "previous", x: at("moved") };
  nodes[at("moved")] = { op: "add", a: at("last"), b: at("more") };
  return at("moved");
}

/** Where the amount of `rack` on the property `to`, when something changes it, is worked out: "<this>.now" is what it is. */
export const amountNode = (rack: string, to: string): string => `${rack}>${to}`;

/** What a behaviour's `adds` come to: nodes that sum them, and the inputs fed by those sums, kept to each input's range. */
export function buildAdds(use: BehaviourUse, registry: Registry, name: string): { nodes: Record<string, Node>; in: Record<string, string> } {
  const nodes: Record<string, Node> = {};
  const fed: Record<string, string> = {};
  for (const [port, adds] of Object.entries(use.adds ?? {})) {
    const inputs = expressionOf({ expression: use.behaviour }, registry).inputs;
    if (!Object.hasOwn(inputs, port)) throw new Error(`the behaviour "${use.behaviour}" has no input "${port}"`);
    if (adds.length === 0) continue;
    const input = inputs[port]!;
    const { min, max } = typeof input === "string" ? {} as { min?: number; max?: number } : input;
    const at = (part: string) => `${name}+${port}.${part}`;
    let sum = buildSum(use.in?.[port] ?? (typeof input === "string" ? 0 : input.default), adds, at, nodes);
    if (min !== undefined && max !== undefined) {
      nodes[at("kept")] = { op: "clamp", x: sum, min, max };
      sum = at("kept");
    }
    fed[port] = sum;
  }
  return { nodes, in: fed };
}

/**
 * A mapping as nodes and links: `name` is its position in its targets'
 * ranges, 0 to 1, worked out from its input by its mode; each target is set
 * to `from` plus that position times the range, eased by the glide.
 */
function buildMapping(use: MappingUse, name: string): Rack {
  const input = use.map;
  const shape = use.shape ?? "level";
  const mode = use.mode ?? "set";
  const amount = use.amount ?? 0.25;
  const glide = use.glide ?? 0;
  const at = (part: string) => `${name}.${part}`;
  const nodes: Record<string, Node> = {};
  // Its strength, 0 to 1; a direction's place, 0 to 1 with rest in the middle.
  nodes[at("strength")] = { op: "clamp", x: input, min: 0, max: 1 };
  if (shape === "direction") {
    nodes[at("half")] = { op: "multiply", a: input, b: 0.5 };
    nodes[at("place")] = { op: "add", a: at("half"), b: 0.5 };
    nodes[at("strength")] = { op: "clamp", x: at("place"), min: 0, max: 1 };
  }
  // When it comes on: above 0, or a level above ½.
  const threshold = shape === "level" ? 0.5 : 0;
  Object.assign(nodes, {
    [at("on")]: { op: "compare", a: input, test: ">", b: threshold },
    [at("was")]: { op: "previous", x: at("on") },
    [at("rose")]: { op: "compare", a: at("on"), test: ">", b: at("was") },
  } satisfies Record<string, Node>);
  const moment = shape === "moment";
  if (mode === "set") {
    if (moment || shape === "span") nodes[name] = { op: "latch", value: at("strength"), when: at("rose"), initial: 0 };
    else nodes[name] = { op: "add", a: at("strength"), b: 0 };
  } else if (mode === "nudge") {
    nodes[at("dt")] = { op: "age", reset: 1 };
    nodes[at("rate")] = shape === "direction" ? { op: "multiply", a: input, b: amount } : { op: "multiply", a: at("strength"), b: amount };
    nodes[at("by")] = moment ? { op: "add", a: at("rate"), b: 0 } : { op: "multiply", a: at("rate"), b: at("dt") };
    nodes[at("last")] = { op: "previous", x: name };
    nodes[at("sum")] = { op: "add", a: at("last"), b: at("by") };
    nodes[name] = { op: "clamp", x: at("sum"), min: 0, max: 1 };
  } else if (mode === "toggle") {
    nodes[at("last")] = { op: "previous", x: name };
    nodes[at("flip")] = { op: "multiply", a: at("last"), b: -1 };
    nodes[at("other")] = { op: "add", a: at("flip"), b: 1 };
    nodes[name] = { op: "mix", a: at("last"), b: at("other"), t: at("rose") };
  } else if (moment) {
    // Held for the glide (at least ¼ s), then back over as long again.
    const back = Math.max(glide, 0.25);
    nodes[at("since")] = { op: "age", reset: at("rose") };
    nodes[at("fired")] = { op: "latch", value: 1, when: at("rose"), initial: 0 };
    nodes[at("left")] = { op: "multiply", a: at("since"), b: -1 / back };
    nodes[at("fall")] = { op: "add", a: at("left"), b: 2 };
    nodes[at("held")] = { op: "clamp", x: at("fall"), min: 0, max: 1 };
    nodes[name] = { op: "multiply", a: at("held"), b: at("fired") };
  } else {
    nodes[name] = { op: "add", a: at("on"), b: 0 };
  }
  const transition = glide > 0 && !(mode === "hold" && moment) ? { transition: { duration: glide, curve: "easeOut" as const } } : {};
  const links: Link[] = use.targets.map((target) => ({ from: name, to: target.to, scale: target.at - target.from, blend: "set", offset: target.from, ...transition }));
  return { nodes, links };
}

/** An effect as it is used, its knobs with what its use changes. */
export function effectProperties(use: EffectUse, registry: Registry): Record<string, PropertyKind> {
  const kinds = registry.effects ?? {};
  const kind = Object.hasOwn(kinds, use.kind) ? kinds[use.kind] : undefined;
  if (kind === undefined) throw new Error(`no effect kind is called "${use.kind}"`);
  const out: Record<string, PropertyKind> = { ...kind.properties };
  for (const [key, changed] of Object.entries(use.properties ?? {})) {
    if (!Object.hasOwn(kind.properties, key)) throw new Error(`the effect ${use.kind} has no property "${key}"`);
    out[key] = { ...kind.properties[key]!, ...changed };
  }
  return out;
}

/** The properties an entity's effects give it, named "<effect>.<property>". */
export function propertiesOfEffects(definition: EntityDefinition, registry: Registry): Record<string, Property> {
  const out: Record<string, Property> = {};
  for (const [name, use] of Object.entries(definition.effects ?? {})) {
    if (Object.hasOwn(definition.components ?? {}, name)) throw new Error(`"${name}" is both a component and an effect`);
    for (const [key, kind] of Object.entries(effectProperties(use, registry))) {
      const id = `${name}.${key}`;
      if (Object.hasOwn(definition.properties, id)) throw new Error(`the property "${id}" is both its own and its effect's`);
      out[id] = { rest: kind.rest, ...(kind.range === undefined ? {} : { range: kind.range }), ...(kind.maxRate === undefined ? {} : { maxRate: kind.maxRate }) };
    }
  }
  return out;
}

/** A component's kind, from the registry. */
export function componentKind(use: ComponentUse, registry: Registry): ComponentKind {
  const kinds = registry.components ?? {};
  const kind = Object.hasOwn(kinds, use.kind) ? kinds[use.kind] : undefined;
  if (kind === undefined) throw new Error(`no component kind is called "${use.kind}"`);
  if (use.of === undefined) return kind;
  // A control: the properties and colours of the kind it stands for, and none of its looks.
  let controls = controlKinds.get(registry);
  if (controls === undefined) controlKinds.set(registry, (controls = new Map()));
  let control = controls.get(use.of);
  if (control === undefined) {
    const { reach: _reach, heard: _heard, filter: _filter, ...of } = componentKind({ kind: use.of }, registry);
    controls.set(use.of, (control = { ...of, ...kind, properties: of.properties }));
  }
  return control;
}
const controlKinds = new WeakMap<Registry, Map<string, ComponentKind>>();

/** Each component's properties, kept by its use and registry: `layout` reads them every frame. Both are plain data that is never changed, so a use's properties never change either. */
const propertiesKept = new WeakMap<Registry, WeakMap<ComponentUse, Readonly<Record<string, PropertyKind>>>>();

/** Every property a component has, its kind's and its place, by its own name ("radius"), as it is used. */
export function componentProperties(use: ComponentUse, registry: Registry): Readonly<Record<string, PropertyKind>> {
  let byUse = propertiesKept.get(registry);
  if (byUse === undefined) propertiesKept.set(registry, (byUse = new WeakMap()));
  let kept = byUse.get(use);
  if (kept === undefined) byUse.set(use, (kept = propertiesOf(use, registry)));
  return kept;
}

/** Whether a component is a shape, or a control of shapes: what may send (sent.ts). */
const maySend = (use: ComponentUse, registry: Registry): boolean => use.properties?.[SENDS] !== undefined || use.kind === "each" || componentKind(use, registry).reach !== undefined;
/** The components that do: one that says when, or that something linked to it does. The rest keep no property for it, so what is never used costs nothing. */
const sending = (definition: Used): ((name: string) => boolean) => {
  const uses = using(definition);
  return (name) => uses(name, SENDS);
};
type Used = Pick<EntityDefinition, "components" | "links" | "racks">;
/** Whether a component says one of its properties, or something linked moves or reads it. */
function using(definition: Used): (name: string, key: string) => boolean {
  let moved: string | undefined;
  const known = new Map<string, boolean>();
  return (name, key) => {
    if (definition.components?.[name]?.properties?.[key] !== undefined) return true;
    moved ??= JSON.stringify([definition.links, definition.racks]) ?? "";
    let any = known.get(key);
    if (any === undefined) known.set(key, (any = moved.includes(key)));
    return any && moved.includes(JSON.stringify(`${name}.${key}`));
  };
}

function propertiesOf(use: ComponentUse, registry: Registry): Record<string, PropertyKind> {
  const all = { ...componentKind(use, registry).properties, ...use.knobs, ...(registry.place ?? {}), ...(registry.sends !== undefined && maySend(use, registry) ? { [SENDS]: registry.sends } : {}) };
  const out: Record<string, PropertyKind> = {};
  for (const key of Object.keys(use.properties ?? {})) {
    if (!Object.hasOwn(all, key)) throw new Error(`a ${use.kind} has no property "${key}"`);
  }
  for (const [key, kind] of Object.entries(all)) {
    const changed = use.properties?.[key];
    out[key] = changed === undefined ? kind : { ...kind, ...changed };
  }
  return out;
}

/** What the patch needs of a component's property, kept by its kind: hundreds of copies, and every edit, share it. */
const propertyKept = new WeakMap<PropertyKind, Property>();
function propertyOf(kind: PropertyKind): Property {
  let kept = propertyKept.get(kind);
  if (kept === undefined) {
    const { type: _, about: __, label: ___, section: ____, advanced: _____, with: ________, wraps: ______, choices: _______, spare: __________, ...property } = kind;
    // What goes round is not held at its range's end: how far through its film a fire is goes on and on.
    const { range: _________, ...round } = property;
    propertyKept.set(kind, (kept = kind.wraps === true ? round : property));
  }
  return kept;
}

/** Each definition's component properties, kept by the definition: one edit asks for them several times over. */
const propertiesGiven = new WeakMap<Registry, WeakMap<EntityDefinition, Readonly<Record<string, Property>>>>();

/** The properties an entity's components give it, named "<component>.<property>". */
export function propertiesOfComponents(definition: EntityDefinition, registry: Registry): Readonly<Record<string, Property>> {
  return finish(gatheringProperties(definition, registry));
}
/** The same, a piece at a time. */
function* gatheringProperties(definition: EntityDefinition, registry: Registry): Pieces<Readonly<Record<string, Property>>> {
  let byDefinition = propertiesGiven.get(registry);
  if (byDefinition === undefined) propertiesGiven.set(registry, (byDefinition = new WeakMap()));
  const kept = byDefinition.get(definition);
  if (kept !== undefined) return kept;
  const out: Record<string, Property> = {};
  let gone = 0;
  const uses = using(definition);
  for (const [name, use] of Object.entries(definition.components ?? {})) {
    if (++gone % 16 === 0) yield;
    for (const [key, kind] of Object.entries(componentProperties(use, registry))) {
      if ((kind.spare === true || (key === SENDS && kind === registry.sends)) && !uses(name, key)) continue;
      const id = `${name}.${key}`;
      if (Object.hasOwn(definition.properties, id)) throw new Error(`the property "${id}" is both its own and its component's`);
      out[id] = propertyOf(kind);
    }
  }
  byDefinition.set(definition, out);
  return out;
}

/** Where a component is drawn, from its entity's centre: its offset, its scale, its turn in degrees clockwise, and how far it reaches. */
export interface ComponentPlace {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly angle: number;
  readonly reach: number;
}

/**
 * Where each of an entity's components is, from the values it exposes
 * (a value missing is taken at its rest). A component's reach is its kind's
 * reach property times its scale, and up and down, times its height alone
 * (`tall`), if it has one. A nested component is placed in its
 * parent's frame, as in Unity and Unreal: its offset turned by the parent's
 * angle and scaled by its scale, and its own angle added to the parent's.
 * Pure: the renderer, a touch and a frame all read it, and none of them
 * names a kind or a property.
 */
export function layout(
  definition: EntityDefinition,
  values: Readonly<Record<string, number>>,
  registry: Registry,
  /** Places to write into, kept by a caller that lays out every frame (the renderer), so nothing is made. */
  into?: Record<string, ComponentPlace>,
): Record<string, ComponentPlace> {
  const out = (into ?? {}) as Record<string, Placing>;
  for (const it of layingOf(definition, registry)) {
    const parent = it.parent === undefined ? NOWHERE : out[it.parent];
    if (parent === undefined) throw new Error(`the component "${it.name}" is nested in "${it.parent}", which is not an earlier component`);
    const scale = parent.scale * (values[it.scale] ?? it.rests.scale);
    const dx = (values[it.x] ?? it.rests.x) * parent.scale;
    const dy = (values[it.y] ?? it.rests.y) * parent.scale;
    // Clockwise on the screen, whose y points down.
    const turn = (parent.angle * Math.PI) / 180;
    const cos = parent.angle === 0 ? 1 : Math.cos(turn);
    const sin = parent.angle === 0 ? 0 : Math.sin(turn);
    const edge = !it.edged ? 0 : it.around === undefined ? parent.reach : out[it.around]?.reach ?? 0;
    const reach = it.reach === undefined ? 0 : (edge + (values[it.reach] ?? it.rests.reach) * scale) * (it.tall === undefined ? 1 : Math.max(0.01, values[it.tall] ?? it.rests.tall));
    const kept = (out[it.name] ??= { x: 0, y: 0, scale: 1, angle: 0, reach: 0 });
    const x = parent.x + dx * cos - dy * sin;
    const y = parent.y + dx * sin + dy * cos;
    const angle = parent.angle + (values[it.angle] ?? it.rests.angle);
    kept.x = x;
    kept.y = y;
    kept.scale = scale;
    kept.angle = angle;
    kept.reach = reach;
  }
  return out;
}

type Placing = { -readonly [K in keyof ComponentPlace]: ComponentPlace[K] };
const NOWHERE: ComponentPlace = { x: 0, y: 0, scale: 1, angle: 0, reach: 0 };
/** What laying out one component reads: the full names of its values, and what each is where none is given. */
interface Laying {
  readonly name: string;
  readonly parent: string | undefined;
  readonly around: string | undefined;
  /** Its reach is measured from an edge. */
  readonly edged: boolean;
  readonly x: string;
  readonly y: string;
  readonly scale: string;
  readonly angle: string;
  readonly reach: string | undefined;
  readonly tall: string | undefined;
  readonly rests: Readonly<Record<"x" | "y" | "scale" | "angle" | "reach" | "tall", number>>;
}
const layingKept = new WeakMap<Registry, WeakMap<object, readonly Laying[]>>();
/** The same for every component of a definition, worked out once: it is laid out every frame, hundreds of components at a time. */
function layingOf({ components }: EntityDefinition, registry: Registry): readonly Laying[] {
  if (components === undefined) return [];
  let byComponents = layingKept.get(registry);
  if (byComponents === undefined) layingKept.set(registry, (byComponents = new WeakMap()));
  let kept = byComponents.get(components);
  if (kept === undefined) {
    kept = Object.entries(components).map(([name, use]): Laying => {
      const kind = componentKind(use, registry);
      const properties = componentProperties(use, registry);
      const rest = (key: string | undefined) => (key === undefined ? 0 : properties[key]?.rest ?? 0);
      return {
        name,
        parent: use.parent,
        around: use.around,
        edged: use.anchor === "edge",
        x: `${name}.x`,
        y: `${name}.y`,
        scale: `${name}.scale`,
        angle: `${name}.angle`,
        reach: kind.reach === undefined ? undefined : `${name}.${kind.reach}`,
        tall: kind.properties.tall === undefined ? undefined : `${name}.tall`,
        rests: { x: rest("x"), y: rest("y"), scale: rest("scale"), angle: rest("angle"), reach: rest(kind.reach), tall: rest("tall") },
      };
    });
    byComponents.set(components, kept);
  }
  return kept;
}

/** How far an entity reaches from its centre: the farthest of its components' reaches, 0 if it has none. */
export function reachOf(definition: EntityDefinition, values: Readonly<Record<string, number>>, registry: Registry): number {
  return reachIn(layout(definition, values, registry));
}

/** The same, of components already laid out. */
export function reachIn(places: Readonly<Record<string, ComponentPlace>>): number {
  let most = 0;
  for (const name in places) {
    const { x, y, reach } = places[name]!;
    most = Math.max(most, Math.hypot(x, y) + reach);
  }
  return most;
}

/** Every colour its components have, by full name ("disc.fill"), in order. */
export function coloursOf(definition: EntityDefinition, registry: Registry): string[] {
  return Object.entries(definition.components ?? {}).flatMap(([name, use]) => (componentKind(use, registry).colours ?? []).map((colour) => `${name}.${colour}`));
}

/** An entity's colour, OKLCH: its first component's first colour, from its values; undefined if it has none. */
export function colourOf(definition: EntityDefinition, values: Readonly<Record<string, number>>, registry: Registry): { l: number; c: number; h: number } | undefined {
  const first = coloursOf(definition, registry)[0];
  if (first === undefined) return undefined;
  const [l, c, h] = [values[`${first}.l`], values[`${first}.c`], values[`${first}.h`]];
  return l === undefined || c === undefined || h === undefined ? undefined : { l, c, h };
}

/** The glyph of its first component's kind, if it has one. */
export function glyphOf(definition: EntityDefinition, registry: Registry): string | undefined {
  const first = Object.values(definition.components ?? {})[0];
  return first === undefined ? undefined : componentKind(first, registry).glyph;
}

/** What it looks like, in words: its components' kinds ("disc + ring"), or undefined if it has none. */
export function lookOf(definition: EntityDefinition): string | undefined {
  const kinds = Object.values(definition.components ?? {}).map((use) => use.kind);
  return kinds.length > 0 ? kinds.join(" + ") : undefined;
}

/**
 * `definition` with the property `name` set to `property`: in the component
 * or effect it belongs to ("disc.radius" changes the disc's), else among its own.
 */
export function withProperty(definition: EntityDefinition, name: string, property: Property, registry?: Registry): EntityDefinition {
  const dot = name.indexOf(".");
  const component = dot < 0 ? undefined : name.slice(0, dot);
  const use = component === undefined || !Object.hasOwn(definition.components ?? {}, component) ? undefined : definition.components![component]!;
  const effect = component === undefined || !Object.hasOwn(definition.effects ?? {}, component) ? undefined : definition.effects![component]!;
  if (effect !== undefined) return { ...definition, effects: { ...definition.effects, [component!]: { ...effect, properties: { ...effect.properties, [name.slice(dot + 1)]: property } } } };
  if (use === undefined) return { ...definition, properties: { ...definition.properties, [name]: property } };
  const key = name.slice(dot + 1);
  const components = { ...definition.components, [component!]: { ...use, properties: { ...use.properties, [key]: property } } };
  // What an arrangement made is made afresh with it: a control's value is kept where the arrangement writes it.
  const root = use.made === undefined ? undefined : definition.arrangements?.[use.made];
  if (root !== undefined && registry !== undefined) {
    const changed = withControl(use.made!, root, component!, key, property.rest, registry);
    if (changed !== undefined) return { ...definition, components, arrangements: { ...definition.arrangements, [use.made!]: changed } };
  }
  return { ...definition, components };
}

/** How the component `name` blends, is clipped or is a mask, or a group's control is, as it is written; undefined where it does not say. */
export function layerLook<K extends keyof Looks>(definition: EntityDefinition, name: string, key: K, registry: Registry): Looks[K] {
  const use = definition.components?.[name];
  const root = use?.made === undefined ? undefined : definition.arrangements?.[use.made];
  return root === undefined ? use?.[key] : controlLook(use!.made!, root, name, key, registry);
}

/** `definition` with the component `name`, or a group's control, saying so; undefined, saying nothing of it. */
export function withLayerLook<K extends keyof Looks>(definition: EntityDefinition, name: string, key: K, value: Looks[K], registry: Registry): EntityDefinition {
  const use = definition.components?.[name];
  if (use === undefined) return definition;
  const root = use.made === undefined ? undefined : definition.arrangements?.[use.made];
  if (root !== undefined) {
    const changed = withControlLook(use.made!, root, name, key, value, registry);
    return changed === undefined ? definition : { ...definition, arrangements: { ...definition.arrangements, [use.made!]: changed } };
  }
  const { [key]: _was, ...rest } = use;
  return { ...definition, components: { ...definition.components, [name]: (value === undefined ? rest : { ...rest, [key]: value }) as ComponentUse } };
}
export const blendOf = (definition: EntityDefinition, name: string, registry: Registry): string | undefined => layerLook(definition, name, "blend", registry);
export const withBlend = (definition: EntityDefinition, name: string, blend: string | undefined, registry: Registry): EntityDefinition => withLayerLook(definition, name, "blend", blend, registry);

/** Refuses a component nested in itself, in one not before it, or anchored without a parent. */
function checkNesting(definition: EntityDefinition): void {
  const seen = new Set<string>();
  for (const [name, use] of Object.entries(definition.components ?? {})) {
    if (use.parent !== undefined && !seen.has(use.parent)) throw new Error(`the component "${name}" is nested in "${use.parent}", which is not an earlier component`);
    if (use.anchor !== undefined && use.parent === undefined) throw new Error(`the component "${name}" is anchored but nested in nothing`);
    seen.add(name);
  }
}

/**
 * The entity `definition`, running: its nodes built, and the racks named
 * in `assigned` (in the order they are listed in the definition) assigned.
 */
export function instantiate(written: EntityDefinition, assigned: readonly string[], registry: Registry): Entity {
  return finish(instantiating(written, assigned, registry));
}

/** The same, a piece at a time. */
export function* instantiating(written: EntityDefinition, assigned: readonly string[], registry: Registry): Pieces<Entity> {
  const definition = expandRepeats(written, registry);
  yield;
  const available = { ...definition.racks, ...definition.holding, ...definition.within };
  for (const name of assigned) {
    if (!Object.hasOwn(available, name)) throw new Error(`the entity has no rack "${name}"`);
  }
  checkNesting(definition);
  const fromComponents = { ...(yield* gatheringProperties(definition, registry)), ...propertiesOfEffects(definition, registry) };
  yield;
  const { reached } = definition;
  const properties = { ...fromComponents, ...definition.properties, ...reached?.properties };
  const charts = { ...definition.charts, ...reached?.charts };
  const charted = Object.keys(charts).length === 0 && reached?.charted === undefined ? {} : chartNodes(charts, { properties, charted: reached?.charted ?? [] });
  const base: Entity = {
    patch: {
      properties,
      nodes: buildNodes({ ...definition.nodes, ...(definition.rules === undefined ? {} : rulesWritten(definition.rules, charts, registry.senses, definition.arrangements)), ...charted }, registry),
      links: reached === undefined ? definition.links : [...definition.links, ...reached.links],
    },
    exposes: { ...definition.exposes, properties: [...Object.keys(fromComponents), ...definition.exposes.properties] },
  };
  yield;
  const chosen: Record<string, Rack> = {};
  let places: ReturnType<typeof layout> | undefined;
  const rests = (component: string) => (places ??= layout(definition, {}, registry))[component];
  for (const name of Object.keys(available)) {
    const rack = available[name]!;
    if (isBehaviour(rack)) checkBehaviour(definition, name, rack);
    if (!assigned.includes(name) && !Object.hasOwn(definition.within ?? {}, name)) continue;
    const spreads = reached !== undefined && Object.hasOwn(reached.racks, name) ? reached.racks[name]! : undefined;
    yield;
    chosen[name] = spreads !== undefined && isBehaviour(rack) ? yield* buildSpread(rack, registry, name, spreads, rests) : buildRack(rack, registry, name, isBehaviour(rack) && registry.expressions?.[rack.behaviour]?.measured !== undefined ? movedAt(rack, rests) : undefined);
  }
  yield;
  const entity = assemble(base, chosen);
  yield* compiling(entity.patch);
  checkEntity(entity);
  return entity;
}

/** Whether `component` is `on`, or nested in it (by parent), among `definition`'s components. */
export function isWithin(definition: EntityDefinition, on: string, component: string): boolean {
  const components = definition.components ?? {};
  let at: string | undefined = component;
  while (at !== undefined && at !== on) at = components[at]?.parent;
  return at !== undefined && Object.hasOwn(components, on);
}

/**
 * A behaviour is on one of the entity's components (or a root's effects),
 * where it was first linked; it may move any property of the entity, so one motion can be shared
 * by several components (one breathing for the disc and the small dot beside
 * it), as one LFO turns several knobs (docs/mockups/links.html).
 */
function checkBehaviour(definition: EntityDefinition, name: string, behaviour: BehaviourUse): void {
  if (!Object.hasOwn(definition.components ?? {}, behaviour.on) && !Object.hasOwn(definition.effects ?? {}, behaviour.on)) throw new Error(`the behaviour "${name}" is on "${behaviour.on}", which is not one of its components`);
}

// ---------------------------------------------------------------- entities

/**
 * The entity `base` with `racks` assigned, by name, in the order given: their
 * nodes and links composed into its patch (see `compose`), each link
 * recorded with the rack that brought it, and the events they announce added
 * to its surface. An event name used twice is an error.
 */
export function assemble(base: Entity, racks: Readonly<Record<string, Rack>>): Entity {
  const names = Object.keys(racks);
  const built = Object.values(racks);
  const events: Record<string, ExposedEvent> = { ...base.exposes.events };
  for (const rack of built) {
    for (const [name, event] of Object.entries(rack.events ?? {})) {
      if (name in events) throw new Error(`the event "${name}" is announced twice`);
      events[name] = event;
    }
  }
  const { patch, linkFrom } = compose(base.patch, built);
  const own = base.linkRacks ?? base.patch.links.map(() => null);
  return {
    patch,
    exposes: { ...base.exposes, events },
    linkRacks: linkFrom.map((r, i) => (r < 0 ? own[i] ?? null : names[r]!)),
  };
}

/** The entity's events as rules for the events module. */
export function eventRules(entity: Entity): EventRule[] {
  return Object.entries(entity.exposes.events).map(([name, event]) => ({ name, ...event }));
}

/**
 * Check that every exposed property is a property of the patch, every event
 * reads nodes that exist, and no input shares a name with a node.
 */
export function checkEntity(entity: Entity): void {
  for (const name of Object.keys(entity.exposes.parameters ?? {})) {
    if (name in entity.patch.properties || name in (entity.patch.nodes ?? {})) throw new Error(`the input "${name}" is also a node`);
  }
  for (const name of entity.exposes.properties) {
    if (!(name in entity.patch.properties)) throw new Error(`the exposed property "${name}" is not a property of the patch`);
  }
  checkEvents(entity.patch, eventRules(entity));
}

/** The exposed properties' values in `state`: all a renderer should read. */
export function exposedValues(entity: Entity, state: State): Record<string, number> {
  return Object.fromEntries(entity.exposes.properties.map((name) => [name, state.values[name]!]));
}

// ---------------------------------------------------------------- repeats

/** The three values that tell a repeat's copies apart, by the name a definition writes. */
const COPY_VALUES = ["@index", "@share", "@count"] as const;

/**
 * Fields whose text is a name from the library or the core, not a reference
 * to a node: an op, a preset, a phase, a motion, a curve, a wave's
 * shape, a comparison, a link's blend, and a state machine's first state.
 * A repeat leaves them as written, whatever a block calls its nodes.
 */
const NAME_FIELDS = new Set(["op", "preset", "phase", "expression", "curve", "shape", "test", "blend", "initial"]);

/** Each definition's repeats made, kept by the definition: plain data that is never changed, so every caller and every copy of a placement shares one expanded definition. */
const expanded = new WeakMap<EntityDefinition, EntityDefinition>();

/**
 * The definition with its repeats made: each block's components, nodes and
 * links copied `count` times, each copy's own names numbered from 1 (see
 * `RepeatDefinition`) and its
 * "@index", "@share" and "@count" written as numbers. Copies' components come
 * after the definition's own, block by block. A definition without repeats is
 * returned as it is, so expanding twice changes nothing.
 */
export function expandRepeats(definition: EntityDefinition, registry?: Registry): EntityDefinition {
  if (definition.repeats === undefined && definition.arrangements === undefined && (registry === undefined || !readsFormula(definition))) return definition;
  if (made.has(definition)) return definition;
  let out = expanded.get(definition);
  if (out === undefined) {
    out = definition.repeats === undefined ? definition : expand(definition);
    if (definition.arrangements !== undefined || (registry !== undefined && readsFormula(definition))) {
      if (registry === undefined) throw new Error("an entity with arrangements is expanded without a registry: its library entries and component kinds are needed");
      out = expandArrangements(out, registry);
    }
    expanded.set(definition, out);
    made.add(out);
  }
  return out;
}

/** Definitions that are the outcome of an expansion: expanding one again gives it back. */
const made = new WeakSet<EntityDefinition>();

const reading = new WeakMap<EntityDefinition, boolean>();
/** Whether a link, a motion or an arrow of the entity's reads one of the scene's formulas. */
function readsFormula(definition: EntityDefinition): boolean {
  let reads = reading.get(definition);
  if (reads === undefined) reading.set(definition, (reads = [...formulasRead(definition.racks ?? {}, definition.charts ?? {}, definition.links)].length > 0));
  return reads;
}
/** The scene's formulas that motions, states and links read, each once. */
function formulasRead(racks: Readonly<Record<string, RackDefinition>>, charts: Readonly<Record<string, Chart>>, links: readonly Link[]): Set<string> {
  const sources = [
    ...Object.values(racks).flatMap((rack) => (isBehaviour(rack) ? sourcesOf(rack) : isMapping(rack) ? [rack.map] : "links" in rack && Array.isArray(rack.links) ? (rack.links as readonly Link[]).map(({ from }) => from) : [])),
    ...Object.values(charts).flatMap((chart) => Object.values(chart.arrows).flatMap(({ when }) => when.map(({ read }) => read))),
    ...links.map(({ from }) => from),
  ];
  return new Set(sources.flatMap((from) => (typeof from === "string" ? formulaIn(from) ?? [] : [])));
}
/** What only one of a group's copies has: a formula that reads it is each copy's own. */
const COPYS = /^(?:i|n|t|u|depth|hash|index|count|position|throw|age|life|(?:at|cell|box|parent|previous|next|nearest)\..+)$/;

/**
 * The definition with its arrangements' components made, after its own: any
 * component an arrangement made before (`made`) is dropped first, so an
 * expanded definition whose arrangements were changed is made afresh.
 */
function expandArrangements(definition: EntityDefinition, registry: Registry): EntityDefinition {
  const components: Record<string, ComponentUse> = Object.fromEntries(Object.entries(definition.components ?? {}).filter(([, use]) => use.made === undefined));
  // The nodes and links earlier moves made go too: they are made afresh.
  const nodes: Record<string, NodeDefinition> = Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !isMadeNode(id)));
  const links: Link[] = definition.links.filter((link) => !isMadeLink(link, definition));
  const placed = Object.fromEntries(Object.entries(definition.arrangements ?? {}).map(([name, root]) => [name, withComponents(name, root, registry)]));
  const brought: Record<string, RackDefinition> = Object.assign({}, ...Object.values(placed).map(({ racks }) => racks));
  // Those that move whatever a path holds, moving what it does now.
  const resolved = resolveHeld({ ...definition.racks, ...brought }, placed, registry);
  const within = { ...brought, ...Object.fromEntries(Object.entries(resolved).filter(([rack]) => Object.hasOwn(brought, rack))) };
  const holding = Object.fromEntries(Object.entries(resolved).filter(([rack]) => !Object.hasOwn(brought, rack)));
  const offered = { ...definition.racks, ...holding, ...within };
  const driven = drivenBy({ ...definition, links, racks: offered });
  const eachOf = (use: BehaviourUse) => registry.expressions?.[use.behaviour]?.each;
  const words = rackWords(offered, registry, { ...nodes, ...definition.rules }, rulesOfEach(definition.rules, definition.arrangements));
  const controls: Record<string, ComponentUse> = {};
  const inputs: Reached[] = [];
  const racks: Record<string, Spread[]> = {};
  const properties: Record<string, Property> = {};
  const starts: Link[] = [];
  const touching: Touching[] = [];
  const stands = new Set<string>();
  const charted: Charted[] = [];
  let bodied = 0;
  // The states its components bring, on the groups that use them.
  const states: Record<string, Chart> = {};
  /** All the charts a group's copies have, by the paths they are on: the group's own, and those of what its copies hold. */
  const chartsOn = (as: string): [string, Chart][] => {
    const has = new Map<string, Chart>();
    const own = states[pathName(as)] ?? definition.charts?.[pathName(as)];
    if (own !== undefined) has.set(pathName(as), own);
    for (const { chartedOn } of Object.values(placed)) for (const [path, group] of Object.entries(chartedOn)) {
      const chart = states[path] ?? definition.charts?.[path];
      if (group === as && chart !== undefined) has.set(path, chart);
    }
    return [...has];
  };
  for (const { charts } of Object.values(placed)) for (const [path, chart] of Object.entries(charts)) {
    // Changed where it is used: those there are in place of the component's.
    if (!Object.hasOwn(definition.charts ?? {}, path)) states[path] = chart;
  }
  // The scene's formulas: which are read, and by the copies of which groups.
  const formulas = formulasRead(offered, { ...definition.charts, ...states }, links);
  const isCopys = new Set([...formulas].filter((name) => readsSent(formulaBody(name, registry)) || namesIn(formulaBody(name, registry)).some((read) => COPYS.test(read))));
  const kept = new Set<string>();
  let total = 0;
  for (const [name, root] of Object.entries(definition.arrangements ?? {})) {
    if (root.parent !== undefined && !Object.hasOwn(components, root.parent)) throw new Error(`the arrangement "${name}" is nested in "${root.parent}", which is not one of the entity's own components`);
    // The groups whose copies hear an input for themselves: this one, and those its components keep. Where both
    // say, this one does: what uses a component says who answers it.
    // One that says neither who nor when is as none: they answer together, as the group.
    const said = (of: Readonly<Record<string, Reach>> | undefined) => Object.entries(of ?? {}).filter(([, one]) => says(one));
    const above = said(root.reach);
    const groups = [[name, root, above] as const, ...Object.entries(placed[name]!.groups).map(([as, group]) => [as, group as ArrangementRoot, said(group.reach).filter(([input]) => !above.some(([one]) => one === input))] as const)]
      .map(([as, group, reach]) => {
        // Its states, if it has them: what each copy has of its own is played by each.
        const charts = chartsOn(as);
        const its = new Set(charts.flatMap(([path, chart]) => ownRefs(path, chart)));
        // The motions that hear an input this group's copies hear for themselves, and what they move.
        const playing = Object.entries(offered).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && ((entry[1].slots !== undefined && entry[1].on === pathName(as)) || eachOf(entry[1]) !== undefined || heardIn(entry[1]).some((input) => reach.some(([one]) => one === input)) || sourcesOf(entry[1]).some((from) => its.has(from) || readingOf(from)?.group === as || isThing(from, as) || (isCopys.has(formulaIn(from) ?? "") && (entry[1] as BehaviourUse).moves.some(({ to }) => to.startsWith(`${as} › `))))));
        const readings = [...new Set(playing.flatMap(([, use]) => sourcesOf(use)).filter((from) => readingOf(from)?.group === as))];
        const asked = [...formulasRead(Object.fromEntries(playing), Object.fromEntries(charts), [])];
        for (const one of asked) kept.add(one);
        return { as, group, reach, playing, charts, asked, its: [...its, ...readings, ...asked.map(formulaRef)], readings, each: new Set(playing.flatMap(([, use]) => use.moves.map((move) => move.to))) };
      })
      .filter(({ reach, playing, charts }) => reach.length > 0 || playing.length > 0 || charts.length > 0);
    const out = arrangeAll(name, root, registry, (property) => driven.has(property), new Map(groups.map(({ as, each }) => [as, each])), words, new Map(groups.filter(({ asked }) => asked.length > 0).map(({ as, asked }) => [as, asked])));
    for (const { as, group, reach, playing, charts, its: refs, readings } of groups) {
      const its = out.own.get(as) ?? {};
      const own = new Set(Object.keys(its));
      const names = out.instances.get(as);
      const at = { ...components, ...out.components };
      const centres = names === undefined ? copyCentres(group, registry) : instancesAt(names, name, at, registry);
      const placing = names === undefined ? {} : { names, path: pathName(name) };
      const copies = (centres.length === 0 ? [{ x: 0, y: 0 }] : centres).map((at, i, all) => copyScope(at, i, all.length));
      for (const [input, one] of reach) {
        checkReach(one, copies, registry);
        if (own.size > 0) inputs.push({ arrangement: as, input, reach: one, path: pathName(as), copies, ...placing });
      }
      if (charts.length > 0 || readings.length > 0) {
        const bodies = charts.length === 0 && !readings.some((from) => /@(touching|near)\(|› its /.test(from)) ? [] : names === undefined ? bodiesOf(as, copies.length, at, registry) : instanceBodies(names, name, at, registry, (node) => {
          const id = `~body ${bodied++}`;
          nodes[id] = node;
          return id;
        });
        // What its copies' motions read is made once, with the first.
        (charts.length === 0 ? [pathName(as)] : charts.map(([path]) => path)).forEach((path, k) => charted.push({ arrangement: as, path, copies, ...(names === undefined ? {} : { names }), bodies, readings: k === 0 ? readings : [] }));
      }
      for (const input of new Set(charts.flatMap(([, chart]) => ownInputs(chart)))) inputs.push({ arrangement: as, input, as: `${TOUCHED}${input}`, reach: { who: "i == nearest" }, path: pathName(as), copies, ...placing });
      for (const [rack, use] of playing) {
        if (use.moves.some((move) => own.has(move.to))) (racks[rack] ??= []).push({ copies: copies.length, ...(use.slots === undefined || use.on !== pathName(as) ? {} : { plays: copies.map((copy) => evaluate(use.slots!, copy) !== 0) }), inputs: [...reach.map(([input]) => input), ...refs], arrangement: as, own, ...(typeof eachOf(use) !== "string" ? {} : { each: eachOf(use) as string }), at: copies.map(({ x, y }) => ({ x: x!, y: y! })), ...placing });
      }
      for (const [ref, property] of Object.entries(its)) {
        copies.forEach((_, i) => {
          properties[ownOf(as, i, ref)] = property;
          // It starts from the group's, moved by all that moves every copy alike.
          starts.push({ from: ref, to: ownOf(as, i, ref), scale: 1, blend: "set" });
        });
      }
    }
    total += Object.keys(out.components).length;
    if (total > ARRANGEMENT_BUDGET) throw new Error(`the entity's arrangements make more than ${ARRANGEMENT_BUDGET} components`);
    for (const [part, use] of Object.entries(out.components)) {
      if (Object.hasOwn(components, part)) throw new Error(`the arrangement "${name}" makes the component "${part}", which the entity already has`);
      components[part] = use;
    }
    Object.assign(controls, out.controls);
    Object.assign(nodes, out.nodes);
    links.push(...out.links);
    touching.push(...out.touching);
    for (const one of out.stands) stands.add(one);
  }
  Object.assign(nodes, formulaNodes(formulas, registry, kept, words));
  for (const [part, use] of Object.entries(controls)) {
    if (Object.hasOwn(components, part)) throw new Error(`the arrangement "${use.made}" makes the component "${part}", which the entity already has`);
    components[part] = use;
  }
  // A component keeps only the insides its motions move: one that moves nothing there (a state) is on the group it came with.
  for (const [group, { racks: its }] of Object.entries(placed)) {
    for (const rack of Object.keys(its)) {
      const use = within[rack]!;
      if (!isBehaviour(use) || Object.hasOwn(components, use.on)) continue;
      const on = [...use.moves.map((move) => move.to.slice(0, move.to.indexOf("."))), pathName(group), group].find((name) => Object.hasOwn(components, name));
      if (on !== undefined) within[rack] = { ...use, on };
    }
  }
  Object.assign(nodes, sentNodes(components, sending({ components, links, racks: offered }), stands, (node) => Object.hasOwn(nodes, node), (component, property) => componentProperties(components[component]!, registry)[property]?.rest ?? 0, composeLive));
  const { reached: _reached, within: _within, holding: _holding, ...written } = definition;
  return { ...written, components, nodes, links, ...(Object.keys(within).length === 0 ? {} : { within }), ...(Object.keys(holding).length === 0 ? {} : { holding }), ...(inputs.length === 0 && Object.keys(racks).length === 0 && touching.length === 0 && charted.length === 0 && Object.keys(states).length === 0 ? {} : { reached: { inputs, racks, properties, links: starts, touching, ...(charted.length === 0 ? {} : { charted }), ...(Object.keys(states).length === 0 ? {} : { charts: states }) } }) };
}

/**
 * Where each of a group's `n` copies is as it runs, and how large: the place of
 * what its first part hangs by from the group's path, and the size of the first
 * of its parts that has one. None of them, where any has no part.
 */
function bodiesOf(group: string, n: number, components: Readonly<Record<string, ComponentUse>>, registry: Registry): Body[] {
  const path = pathName(group);
  const parts = Object.entries(components);
  const out: Body[] = [];
  for (let i = 0; i < n; i++) {
    const its = parts.filter(([name]) => name.startsWith(`${group} ${i + 1} `));
    if (its.length === 0) return [];
    let hangs = its[0]![0];
    for (let up = components[hangs]?.parent; up !== undefined && up !== path && Object.hasOwn(components, up); up = components[up]!.parent) hangs = up;
    const radius = radiusOf(its.map(([name]) => name), components, registry);
    out.push({ x: `${hangs}.x`, y: `${hangs}.y`, radius, scale: `${hangs}.scale` });
  }
  return out;
}

/** The unseen component each instance of a component is nested in, where it is placed (`Arrangement.instances`). */
const standOf = (instance: string): string => `${instance} (pivot)`;
/** Where each of a component's instances is at rest, wherever it is nested, in the frame of the path of `group`. */
function instancesAt(names: readonly string[], group: string, components: Readonly<Record<string, ComponentUse>>, registry: Registry): { x: number; y: number }[] {
  const places = layout({ components, nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} } }, {}, registry);
  return names.map((name) => within(places[standOf(name)]!, places[pathName(group)]));
}
/** The same as it runs, and how large, for what reads where the instances are (`bodiesOf`): each of the frames it is in, one in another. */
function instanceBodies(names: readonly string[], group: string, components: Readonly<Record<string, ComponentUse>>, registry: Registry, emit: Emit): Body[] {
  const sums = new Sums(emit);
  const frames = new Map<string, Parameters<typeof composeLive>[0]>();
  const frameOf = (component: string): Parameters<typeof composeLive>[0] => {
    let frame = frames.get(component);
    if (frame === undefined) {
      const { parent } = components[component]!;
      const has = componentProperties(components[component]!, registry);
      const own = Object.fromEntries((["x", "y", "angle", "scale"] as const).map((key) => [key, { ref: `${component}.${key}`, at: has[key]!.rest }])) as unknown as Parameters<typeof composeLive>[0];
      frames.set(component, (frame = parent === undefined || parent === pathName(group) ? own : composeLive(frameOf(parent), own, sums)));
    }
    return frame;
  };
  const ref = (value: Val): Ref => (isLive(value) ? value.ref : value);
  const parts = Object.keys(components);
  return names.map((name) => {
    const { x, y, scale } = frameOf(standOf(name));
    return { x: ref(x), y: ref(y), scale: ref(scale), radius: radiusOf(parts.filter((part) => part.startsWith(`${name} `)), components, registry) };
  });
}
/** From the middle to the edge of the first of `parts` that has a size. */
function radiusOf(parts: readonly string[], components: Readonly<Record<string, ComponentUse>>, registry: Registry): Body["radius"] {
  const sized = parts.map((name) => ({ name, has: componentProperties(components[name]!, registry) })).find(({ has }) => has.radius !== undefined || has.spread !== undefined);
  // A light reaches past its edge: most of it is within one of its spreads and a half.
  return sized === undefined ? [] : [...(sized.has.radius === undefined ? [] : [{ ref: `${sized.name}.radius`, times: 1 }]), ...(sized.has.spread === undefined ? [] : [{ ref: `${sized.name}.spread`, times: 1.5 }])];
}

/** Every name the entity's links and racks mention, running or not: among them, each property something may drive. */
function drivenBy(definition: EntityDefinition): ReadonlySet<string> {
  const out = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === "string") out.add(value);
    else if (typeof value === "object" && value !== null) {
      for (const [key, inner] of Object.entries(value)) {
        out.add(key);
        visit(inner);
      }
    }
  };
  for (const link of definition.links) out.add(link.to);
  visit(definition.racks);
  return out;
}

function expand(definition: EntityDefinition): EntityDefinition {
  const repeats = definition.repeats!;
  const components: Record<string, ComponentUse> = { ...(definition.components ?? {}) };
  const nodes: Record<string, NodeDefinition> = { ...definition.nodes };
  const links: Link[] = [...definition.links];
  for (const [block, repeat] of Object.entries(repeats)) {
    if (!Number.isInteger(repeat.count) || repeat.count < 1) throw new Error(`the repeat "${block}" is made ${repeat.count} times: it must be a whole number, 1 or more`);
    const own = [...Object.keys(repeat.components ?? {}), ...Object.keys(repeat.nodes ?? {})];
    for (let i = 0; i < repeat.count; i++) {
      const values: Record<string, number> = { "@index": i, "@share": i / repeat.count, "@count": repeat.count };
      // The copy's name for one of the block's names: "<block> <n>" for the name the block shares, else "<block> <n> <name>".
      const own1 = (local: string) => (local === block ? `${block} ${i + 1}` : `${block} ${i + 1} ${local}`);
      const rename = (name: string): string => {
        for (const local of own) {
          if (name === local) return own1(local);
          if (name.startsWith(`${local}.`)) return `${own1(local)}${name.slice(local.length)}`;
        }
        return name;
      };
      // Every reference in a copy: a copy value becomes its number, a name of
      // the block its numbered name. Names from the library (NAME_FIELDS) are
      // left alone. In a state machine's `on`, the keys are its triggers
      // (references, but "done") and the values are states (names).
      const copy = (value: unknown, field?: string): unknown => {
        if (typeof value === "string") {
          if (field !== undefined && NAME_FIELDS.has(field)) return value;
          return (COPY_VALUES as readonly string[]).includes(value) ? values[value] : rename(value);
        }
        if (Array.isArray(value)) return value.map((inner) => copy(inner));
        if (value !== null && typeof value === "object") {
          if (field === "on") return Object.fromEntries(Object.entries(value).map(([trigger, state]) => [trigger === "done" ? trigger : rename(trigger), state]));
          return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, copy(inner, key)]));
        }
        return value;
      };
      for (const [name, use] of Object.entries(repeat.components ?? {})) {
        const made = rename(name);
        if (Object.hasOwn(components, made)) throw new Error(`the repeat "${block}" makes the component "${made}", which the entity already has`);
        components[made] = { ...use, ...(use.parent === undefined ? {} : { parent: rename(use.parent) }) };
      }
      for (const [name, node] of Object.entries(repeat.nodes ?? {})) {
        const made = rename(name);
        if (Object.hasOwn(nodes, made)) throw new Error(`the repeat "${block}" makes the node "${made}", which the entity already has`);
        nodes[made] = copy(node) as NodeDefinition;
      }
      for (const link of repeat.links ?? []) links.push(copy(link) as Link);
    }
  }
  const { repeats: _made, ...rest } = definition;
  return { ...rest, components, nodes, links };
}
