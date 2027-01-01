// Motions: a group of nodes with its own inputs, outputs and knobs, used
// as one unit, like a function (docs/expressions-plan.md). Written as plain
// data, an `ExpressionDefinition`, and named in the registry; used inside an
// entity, a rack or another motion as `{ expression: "pulse", in, knobs }`.
//
//   inputs   what it takes, by shape: { beat: "moment" }. Its nodes read an
//            input by its name; the use says what feeds it: a node, an
//            input of the scene, or a number. An input may have a default
//            ({ shape: "level", default: 1 }): left unfed, it holds that;
//            fed, it moves with what feeds it (docs/model-review.md, point 2).
//   outputs  what it gives, by shape: { amount: "level" }. Each is one of its
//            nodes, read from outside as "<use>.<output>".
//   knobs    its settings, each with a default: { fall: { default: 0.45 } }.
//            Written "$fall" anywhere in its nodes, replaced by the value at
//            the use before they are built. A setting fixes its structure (a
//            duration, a curve) and cannot be fed; what can move is an input.
//   nodes    as an entity's: primitives, presets, states, or other motions.
//
// A motion is closed: its nodes read only each other and its inputs, so
// a use can be placed anywhere. Its nodes are placed under the use's name
// ("pulse.rise.amount"), as a preset's are. Nothing here runs: a use builds
// into ordinary nodes, compiled and stepped like any others.
//
// Order is structure, not grammar: "then" is one motion's `done` feeding
// another's `start`; "both" is two wires out of one output; "when" is a
// moment input.
//
// The names here still say "expression", what a motion was called until step
// 402: scenes kept on a device say `{ expression: "pulse" }`.

import { renameRefs, type Node, type Ref } from "../core/index.ts";
import type { Shape } from "./inputs.ts";
import type { Json, NodeDefinition, Registry } from "./entity.ts";

/** A knob: its default, and the numbers it may take if it is a number. */
export interface Knob {
  readonly default: Json;
  readonly min?: number;
  readonly max?: number;
  /** A count: whole numbers only. */
  readonly whole?: boolean;
  /** One line saying what it changes, for an editor. */
  readonly about?: string;
  /**
   * For a time, in seconds: what starts it, an input or a node of the
   * motion ("changed"), so an editor can draw it as a span from there.
   */
  readonly starts?: string;
  /** For a curve: the time knob whose span it bends ("build"). */
  readonly bends?: string;
}

/** An input that holds `default` while nothing feeds it. */
export interface InputWithDefault {
  readonly shape: Shape;
  readonly default: number;
  /** What an editor calls it, where its name alone does not say. */
  readonly label?: string;
  /** The values an editor's slider offers while nothing feeds it. */
  readonly min?: number;
  readonly max?: number;
  /** One line saying what it changes, for an editor. */
  readonly about?: string;
}

/** A motion's input: a shape it must be fed, or one with a default. */
export type ExpressionInput = Shape | InputWithDefault;

/** The shape of an input. */
export function inputShape(input: ExpressionInput): Shape {
  return typeof input === "string" ? input : input.shape;
}

/** A knob written where a number goes inside a motion: "$fall", replaced by the knob's value when it is used. */
export type KnobRef = `$${string}`;

/** `T` with any of its numbers, and any choice among names (a curve), also writable as a knob. */
export type Knobbed<T> = T extends number
  ? T | KnobRef
  : T extends string
    ? string extends T ? T : T | KnobRef
  : T extends readonly (infer U)[]
    ? readonly Knobbed<U>[] | KnobRef
    : T extends object
      ? { readonly [K in keyof T]: Knobbed<T[K]> }
      : T;

/** One of the scene's inputs, named. */
export interface TakenInput {
  readonly input: string;
}

/** See `ends` in `ExpressionDefinition`. */
export interface Ends {
  /** The input that strikes it. */
  readonly struck: string;
  /** The input that says how far it goes. */
  readonly height: string;
  readonly rise: string;
  readonly fall: string;
  /** How far past rest it swings on its way home, and how much longer a harder strike takes: 0 to 1 each. */
  readonly settle: string;
  readonly weight: string;
  readonly ready: Readonly<Record<string, Ending>>;
}
/** What a motion that lands on a sound is told (`Registry.landsOn`): the scene's inputs that say how many seconds into it it is and how much of it there is, 0 to 1, in place of the beat and the tempo; and each time it lands. */
export interface OnSound {
  readonly beat: string;
  readonly tempo: string;
  readonly landings: readonly SoundLanding[];
}
/** One landing: when it leaves, in the sound's seconds, how long each way takes, how far it goes, and the time it is on. */
export type SoundLanding = Readonly<Record<"from" | "up" | "home" | "by" | "on", number>>;
/** One ending, its numbers by what they are. */
export interface Ending {
  readonly trail: number;
  readonly settle: number;
  readonly weight: number;
  readonly squash: number;
}

/** See `draws` in `ExpressionDefinition`. */
export interface Draws {
  /** Its inputs: what a tap, a hold and a finger play, and where the finger is. */
  readonly tap: string;
  readonly hold: string;
  readonly finger: string;
  readonly across: string;
  readonly up: string;
  /** Its outputs, each 0 to 1: how far it is drawn, how much of that is gone again from its start; and how far along it has run. */
  readonly drawn: string;
  readonly gone: string;
  readonly run: string;
  /** Its knobs: seconds to draw it and before it goes, whether it goes on, how fast it runs, what a finger draws it by (1 round, 2 out, 3 across) and how far that is. */
  readonly time: string;
  readonly stay: string;
  readonly on: string;
  readonly runs: string;
  readonly drag: string;
  readonly long: string;
  readonly ready: Readonly<Record<string, Drawing>>;
}
/** One way a line is drawn: from where to where of its length it shows at rest and once drawn, and how it goes between. */
export interface Drawing {
  readonly rest: readonly [number, number];
  readonly touched: readonly [number, number];
  /** On and away, rather than back; only where nothing shows at rest. */
  readonly on: boolean;
  readonly time: number;
  readonly stay: number;
  readonly taper: number;
  readonly run: number;
}

export interface ExpressionDefinition {
  /** One line saying what it does, for an editor. */
  readonly about: string;
  /** What a person calls it, in plain words: the editor shows it rather than its name. */
  readonly label?: string;
  /** What it was called before: a formula kept with that still calls it. */
  readonly was?: string;
  readonly inputs: Readonly<Record<string, ExpressionInput>>;
  readonly outputs: Readonly<Record<string, Shape>>;
  /**
   * What its inputs are played by where it is first linked and nothing is
   * picked: a kind of input, or a number of its own. Missing, each input it
   * must be fed is played by one of its shape, a level by a hold. Or one of
   * the scene's inputs by name, where that alone will do (where the finger is).
   */
  readonly takes?: Readonly<Record<string, Shape | number | TakenInput>>;
  /** Outputs that go on for as long as it plays (how far a wheel has gone): a changing amount changes how fast they go, not where they are. */
  readonly grows?: readonly string[];
  /** Two outputs that are a place, and how many pixels 1 is: linked to a thing's place, each goes to its own side of it. */
  readonly place?: { readonly across: string; readonly up: string; readonly far: number };
  /** Its first output is in whole turns: only what goes round can be moved by it. */
  readonly turns?: boolean;
  /** Two inputs that are a place, from the middle of the entity, and how many pixels 1 is there: they are given from the middle of what it moves instead, where that is at rest. */
  readonly measured?: { readonly across: string; readonly up: string; readonly far: number };
  /** Each copy of a group plays its own, as they do not go alike: `true`, or a knob each has a number of its own for. */
  readonly each?: true | string;
  readonly knobs?: Readonly<Record<string, Knob>>;
  /**
   * It is a way up and a way home that land on the scene's beat, its knobs
   * those of `beatCurve` (src/library/expressions), so an editor can show them
   * as one curve over a bar. Each start is what the motion of its name is as
   * such a curve. Where its knob `sound` names one, it lands on that sound's
   * hits instead: whoever knows the sound says what feeds it and when it lands
   * (`Registry.landsOn`), and it goes by its other inside (`more`).
   */
  readonly lands?: { readonly starts: Readonly<Record<string, Readonly<Record<string, Json>>>> };
  /**
   * A state it has inside, for an editor to show as one: the states node, the
   * phase that is it, the one before it, and in a word or two what turns it on
   * and off (a knob in it as "$lapse").
   */
  readonly state?: { readonly node: string; readonly phase: string; readonly from: string; readonly on: string; readonly off: string };
  /**
   * Struck, it goes out and comes home, and how it does may be changed: the
   * names of its knobs and its input for that, and endings ready made, each what
   * those knobs are in it and what what it moves does (`trail`, seconds between
   * one and the next; `squash`, how far a shape flattens), so an editor can show
   * them as pictures (web/ui/endings.ts).
   */
  readonly ends?: Ends;
  /** It draws a line along its length: the names of its inputs, outputs and knobs for that, and ways ready made, so an editor can show them as pictures (web/ui/drawing.ts). */
  readonly draws?: Draws;
  /**
   * Its inside where any of these knobs is not 0, in place of `nodes`: what a
   * motion may do besides costs nothing, and changes nothing, until it is asked for.
   */
  readonly more?: { readonly unless: readonly string[]; readonly nodes: Readonly<Record<string, Knobbed<NodeDefinition>>> };
  /** Its inside. Any number or named choice may be written as a knob ("$fall", "$easing"). */
  readonly nodes: Readonly<Record<string, Knobbed<NodeDefinition>>>;
}

/** A motion, used: what feeds each of its inputs, and the knobs it changes. Its id is the key it is written under. */
export interface ExpressionUse {
  readonly expression: string;
  readonly in?: Readonly<Record<string, Ref>>;
  readonly knobs?: Readonly<Record<string, Json>>;
}

/** True if a node definition is a motion's use. */
export function isExpressionUse(definition: NodeDefinition): definition is ExpressionUse {
  return "expression" in definition && !("preset" in definition) && !("op" in definition);
}

/** `value` with every string "$knob" replaced by that knob's value. */
function substitute(value: Json, knobs: Readonly<Record<string, Json>>): Json {
  if (typeof value === "string") return value.startsWith("$") && Object.hasOwn(knobs, value.slice(1)) ? knobs[value.slice(1)]! : value;
  if (Array.isArray(value)) return value.map((item) => substitute(item, knobs));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, substitute(item as Json, knobs)]));
  }
  return value;
}

/** The knobs' values at a use: its own, else the defaults; each checked. */
function knobValues(name: string, definition: ExpressionDefinition, given: Readonly<Record<string, Json>>): Record<string, Json> {
  const knobs = definition.knobs ?? {};
  const values: Record<string, Json> = {};
  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(knobs, key)) throw new Error(`the motion "${name}" has no knob "${key}"`);
  }
  for (const [key, knob] of Object.entries(knobs)) {
    const value = Object.hasOwn(given, key) ? given[key]! : knob.default;
    if (typeof value === "number" && ((knob.min !== undefined && value < knob.min) || (knob.max !== undefined && value > knob.max))) {
      throw new Error(`the knob "${key}" of "${name}" is ${value}, outside ${knob.min ?? "−∞"} to ${knob.max ?? "∞"}`);
    }
    values[key] = value;
  }
  return values;
}

/** The motion named by `use`, from the registry. */
export function expressionOf(use: ExpressionUse, registry: Registry): ExpressionDefinition {
  const expressions = registry.expressions ?? {};
  const definition = Object.hasOwn(expressions, use.expression) ? expressions[use.expression] : undefined;
  if (definition === undefined) throw new Error(`no motion is called "${use.expression}"`);
  return definition;
}

/**
 * The motion `use`, built as nodes under `id`: its knobs substituted, its
 * nodes built by `build` (with the registry, so it may use other
 * motions), then each placed at "<id>.<node>", with every reference
 * renamed to match and each input replaced by what feeds it.
 */
export function buildExpression(
  id: string,
  use: ExpressionUse,
  registry: Registry,
  build: (definitions: Readonly<Record<string, NodeDefinition>>, registry: Registry) => Record<string, Node>,
): Record<string, Node> {
  const name = use.expression;
  const definition = expressionOf(use, registry);
  const feeds = use.in ?? {};
  for (const port of Object.keys(feeds)) {
    if (!Object.hasOwn(definition.inputs, port)) throw new Error(`the motion "${name}" has no input "${port}"`);
  }
  const fed: Record<string, Ref> = { ...feeds };
  for (const [port, input] of Object.entries(definition.inputs)) {
    if (Object.hasOwn(fed, port)) continue;
    if (typeof input === "string") throw new Error(`"${id}" does not say what feeds the input "${port}" of "${name}"`);
    fed[port] = input.default;
  }
  const knobs = knobValues(name, definition, use.knobs ?? {});
  let inside = registry;
  if (definition.lands !== undefined && typeof knobs.sound === "string" && registry.landsOn !== undefined) {
    const { landings, ...feeds } = registry.landsOn(knobs.sound, knobs);
    Object.assign(knobs, { landings });
    Object.assign(fed, feeds);
    // One inside it, where it is a motion kept as another, is told as it is: once is enough.
    const { landsOn: _, ...rest } = registry;
    inside = rest;
  }
  const { more } = definition;
  const nodes = more !== undefined && more.unless.some((knob) => knobs[knob] !== 0) ? more.nodes : definition.nodes;
  const inner = build(substitute(nodes as Json, knobs) as Record<string, NodeDefinition>, inside);
  for (const output of Object.keys(definition.outputs)) {
    if (!Object.hasOwn(inner, output)) throw new Error(`the output "${output}" of "${name}" is not one of its nodes`);
  }
  const rename = (ref: string): Ref => {
    if (Object.hasOwn(inner, ref)) return `${id}.${ref}`;
    const at = ref.indexOf("=");
    if (at > 0 && Object.hasOwn(inner, ref.slice(0, at))) return `${id}.${ref}`;
    if (Object.hasOwn(fed, ref)) return fed[ref]!;
    throw new Error(`the motion "${name}" reads "${ref}", which is neither one of its nodes nor one of its inputs`);
  };
  const placed: Record<string, Node> = {};
  for (const [key, node] of Object.entries(inner)) placed[`${id}.${key}`] = renameRefs(node, rename);
  return placed;
}

/**
 * Check the wires between motion uses written side by side: where an
 * input is fed by another use's output ("<use>.<output>"), the two must have
 * the same shape. Other feeds (a node, an input of the scene, a number) are
 * not checked here.
 */
export function checkWires(definitions: Readonly<Record<string, NodeDefinition>>, registry: Registry): void {
  const shapes = new Map<string, Shape>();
  for (const [id, definition] of Object.entries(definitions)) {
    if (!isExpressionUse(definition)) continue;
    for (const [output, shape] of Object.entries(expressionOf(definition, registry).outputs)) shapes.set(`${id}.${output}`, shape);
  }
  for (const [id, definition] of Object.entries(definitions)) {
    if (!isExpressionUse(definition)) continue;
    const inputs = expressionOf(definition, registry).inputs;
    for (const [port, feed] of Object.entries(definition.in ?? {})) {
      const given = typeof feed === "string" ? shapes.get(feed) : undefined;
      const wanted = inputs[port] === undefined ? undefined : inputShape(inputs[port]);
      if (given !== undefined && wanted !== undefined && given !== wanted) {
        throw new Error(`"${feed}" gives a ${given}, but the input "${port}" of "${id}" takes a ${wanted}`);
      }
    }
  }
}
