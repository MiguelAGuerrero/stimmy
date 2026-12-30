// Linking in two touches (docs/mockups/links.html): a driver from the tray,
// then a target, a whole shape or one property. What a pair writes is a
// behaviour, the rack the engine already has (src/scene/entity.ts,
// `BehaviourUse`):
//
//   a motion       one of the library's (breathes, trembles, ...), played on
//                  its own or by an input picked just before it
//   an input       starts as the motion that suits its shape (a moment, a
//                  pulse; what lasts, a swell; a level, follows), and is
//                  swapped for any other (`swapped`)
//   a sound        as an input, but one only that sound gives (`soundInput`)
//   a motion here  one more move on that rack: one motion, shared
//
// On a whole shape, a motion moves what it usually moves (`usualProperties`);
// on a property, that property. Each move's scale is the link's amount, which
// the tag on the property sets; unlinking the last move takes the rack away.
//
// A long press on a tag switches it between moving by an amount and setting
// the value (`toSet`, `toMove`): an input's pulse, swell or follow becomes a
// mapping that sets the property across a range from its rest, and back.
//
// All pure, for the tests: the tray and the Inspector (web/ui/tray.ts) build DOM.

import { LIBRARY as BUILT_IN } from "../../src/library/index.ts";
import { componentProperties, expandRepeats, inputShape, isBehaviour, isMapping, type BehaviourMove, type BehaviourUse, type EntityDefinition, type MappingUse, type Registry, type Shape, type TakenInput } from "../../src/scene/index.ts";
import type { Knob } from "./entity-graph.ts";
import { isCount, wordOf } from "../vocabulary.ts";
import { remembers } from "./history.ts";
import { VOICE_GIVES, voiceOf } from "./voices.ts";
import { besidePlace, fedBy, formulasRead, formulasRenamed, givesOf, isState, playedBy, tidied } from "./motion-links.ts";

/** What each input of a motion is played by at first: a kind of input, a number, or one of the scene's inputs, which alone will do. */
export type Takes = Readonly<Record<string, Shape | number | TakenInput>>;

/** What a tray chip gives. */
export type Driver =
  | { readonly kind: "motion"; readonly motion: string; readonly by?: string; /** The shape of `by`. */ readonly shape?: Shape; /** For one of the person's own: what each of its inputs is played by at first (web/library.ts). */ readonly takes?: Takes; /** How far back one that remembers looks, in seconds. */ readonly within?: number }
  | { readonly kind: "input"; readonly input: string; readonly shape: Shape }
  | { readonly kind: "sound"; readonly input: string; readonly shape: Shape }
  /** A property of the same entity: how far it is from its rest, as a share of its range. */
  | { readonly kind: "value"; readonly property: string; readonly middle: number; readonly range: number }
  | { readonly kind: "shared"; readonly rack: string }
  /** What a copy reads of itself, as it is written: "wave(position)". No motion: only a value's formula takes it (web/ui/expression-edits.ts). */
  | { readonly kind: "reading"; readonly text: string }
  /** A motion of another entity, copied: entities do not share nodes, so a motion touched onto another is its own. */
  | { readonly kind: "copy"; readonly use: Pick<BehaviourUse, "behaviour" | "in" | "adds" | "knobs"> };

/** The library's motions, in its order: every one is offered, none is kept back. */
export const MOTIONS: readonly string[] = Object.keys(BUILT_IN.expressions ?? {});

/** Which of the library's motions one is, or was made from: one of the person's own is "pulse#1" (web/library.ts). */
export const kindOf = (behaviour: string): string => behaviour.split("#")[0]!;

/** The private input one sound gives a word on, so a link can hear that sound alone. */
export const soundInput = (id: string, word: string) => `${word} of sound ${id}`;

/** The shape of an input a link hears: the scene's, or one a sound alone gives. */
export const heardShape = (input: string): Shape | undefined => {
  const voice = voiceOf(input);
  return voice === undefined ? wordOf(input.split(" of sound ")[0]!)?.shape : VOICE_GIVES[voice.gives];
};

/** The scene inputs a motion is played by when nothing was picked before it. */
export interface Defaults {
  /** The scene's first moment (a beat) and first span (a hold). */
  readonly moment?: string;
  readonly span?: string;
}

/** How far a motion moves a property at first: a share of its rest (a length) or of its range. */
const SHARE: Readonly<Record<string, number>> = { spins: 0.1, breathes: 0.08, tremble: 0.05, pulse: 0.3, swell: 0.5, drives: 0.3, follows: 0.5, swing: 1, tint: 1, charges: 0.4, leads: 0.2, beatCurve: 0.3 };

/**
 * What a motion is played by at first: what it says itself (`takes`), or
 * one of its own shape for each input it must be fed, a level by a hold.
 */
export function takesOf(behaviour: string): Takes {
  const expression = BUILT_IN.expressions?.[behaviour];
  return expression?.takes ?? Object.fromEntries(Object.entries(expression?.inputs ?? {}).filter(([, input]) => typeof input === "string").map(([port, input]) => [port, inputShape(input) === "moment" ? "moment" : "span"]));
}

/** The input of a motion that something of `shape` plays: one taking its like (a moment, or what lasts), else its first. None if nothing plays it. */
function playedOn(behaviour: string, takes: Takes, shape: Shape | undefined): string | undefined {
  const all = Object.keys(takes).filter((port) => typeof takes[port] !== "object");
  // Where a finger is, say, is played by that and nothing else.
  if (all.length === 0 && Object.keys(takes).length > 0) return undefined;
  const ports = all.length === 0 ? Object.keys(BUILT_IN.expressions?.[behaviour]?.inputs ?? {}) : all.some((port) => typeof takes[port] === "string") ? all.filter((port) => typeof takes[port] === "string") : all;
  return ports.find((port) => (takes[port] === "moment") === (shape === "moment")) ?? ports[0];
}

/** Where the tap that plays a motion lands, for one that remembers it: the inputs that tap's event gives with it. */
function landing(behaviour: string, fed: Readonly<Record<string, string | number>>): Record<string, string> {
  const lands = remembers(behaviour) === "tap" && typeof fed.tap === "string" ? wordOf(fed.tap)?.lands : undefined;
  const inputs = BUILT_IN.expressions?.[kindOf(behaviour)]?.inputs ?? {};
  return lands === undefined ? {} : { ...("x" in inputs ? { x: lands.across } : {}), ...("y" in inputs ? { y: lands.up } : {}) };
}
/** The inputs something plays a motion on, each to be chosen: not where a finger is, which comes with the finger, nor how it goes (a push, a drag). None for one that goes by itself. */
export function playPorts(behaviour: string, takes: Takes = takesOf(behaviour)): readonly string[] {
  const all = Object.keys(takes);
  if (all.length === 0) return Object.keys(BUILT_IN.expressions?.[behaviour]?.inputs ?? {}).slice(0, 1);
  const played = all.filter((port) => typeof takes[port] === "string");
  return played.length > 0 ? played : all.filter((port) => typeof takes[port] === "number");
}
/** Whether what gives `shape` can play an input of `port`'s: a beat is struck by a beat or as a hold begins, and what lasts by all that does. */
export const canPlay = (port: Shape, shape: Shape): boolean => (port === "moment" ? shape === "moment" || shape === "span" : shape !== "moment");

/** `use` with `from` alone playing its input `port`; undefined, nothing does: it is as it is by itself, or still where it must be played. */
export function playedOnly(use: BehaviourUse, port: string, from: string | undefined, takes: Takes = takesOf(use.behaviour)): BehaviourUse {
  const { [port]: was, ...others } = use.in ?? {};
  // Where the tap it was played by lands goes with that tap.
  const gone = landing(use.behaviour, typeof was === "string" ? { [port]: was } : {});
  const rest = Object.fromEntries(Object.entries(others).filter(([key, input]) => gone[key] !== input));
  const alone = takes[port];
  const must = typeof BUILT_IN.expressions?.[kindOf(use.behaviour)]?.inputs[port] === "string" || kindOf(use.behaviour) !== use.behaviour;
  const by = from ?? (typeof alone === "number" ? alone : must ? 0 : undefined);
  const { adds, ...plain } = use;
  const left = Object.fromEntries(Object.entries(adds ?? {}).filter(([key]) => key !== port));
  return { ...plain, in: { ...rest, ...(by === undefined ? {} : { [port]: by }), ...(from === undefined ? {} : landing(use.behaviour, { [port]: from })) }, ...(Object.keys(left).length === 0 ? {} : { adds: left }) };
}

/** Whether a motion looks back a while (its `within`), rather than at the last one alone. */
export const looksBack = (behaviour: string): boolean => remembers(behaviour) !== undefined && "within" in (BUILT_IN.expressions?.[kindOf(behaviour)]?.knobs ?? {});

/** A behaviour's motion, its inputs and its knobs, for a driver on `component`; undefined where it cannot be played. */
export function useOf(driver: Driver, defaults: Defaults): Pick<BehaviourUse, "behaviour" | "in" | "adds" | "knobs"> | undefined {
  if (driver.kind === "shared" || driver.kind === "reading") return undefined;
  if (driver.kind === "copy") return driver.use;
  if (driver.kind === "value") return { behaviour: "follows", in: { value: driver.property }, knobs: { middle: driver.middle, range: driver.range } };
  if (driver.kind === "input" || driver.kind === "sound") return useOf({ kind: "motion", motion: PLAYS[driver.shape], by: driver.input, shape: driver.shape }, defaults);
  const { motion: behaviour, by, shape } = driver;
  const own = behaviour !== kindOf(behaviour);
  const takes = own ? driver.takes ?? {} : takesOf(behaviour);
  // Played by the input picked first where it takes one like it; one of the person's own, on every input that does.
  const alike = own && Object.values(takes).includes(shape!);
  const on = by === undefined ? [] : own ? Object.keys(takes).filter((port) => !alike || takes[port] === shape) : [playedOn(behaviour, takes, shape)].filter((port) => port !== undefined);
  const fed: Record<string, string | number> = Object.fromEntries(on.map((port) => [port, by!]));
  const needs = (port: string) => (own ? takes[port] === "moment" || takes[port] === "span" : typeof BUILT_IN.expressions?.[behaviour]?.inputs[port] === "string");
  for (const [port, from] of Object.entries(takes)) {
    if (Object.hasOwn(fed, port)) continue;
    // What it need not be fed is left alone once something plays it.
    if (!own && by !== undefined && !needs(port) && typeof from !== "object") continue;
    const given = typeof from === "object" ? from.input : typeof from === "number" ? from : from === "moment" ? defaults.moment : from === "span" ? defaults.span : undefined;
    if (given !== undefined) fed[port] = given;
    else if (needs(port)) return undefined;
  }
  if (Object.keys(fed).length > 0) return { behaviour, in: { ...fed, ...landing(behaviour, fed) }, ...(driver.within !== undefined && looksBack(behaviour) ? { knobs: { within: driver.within } } : {}) };
  return !own && Object.keys(takes).length > 0 ? undefined : { behaviour };
}

/** Where a pulse and the rest act on a kind first: its size, or what stands for it. A path (a whole group) has none: which property is asked. */
const PRIMARY: Readonly<Record<string, string>> = { disc: "radius", polygon: "radius", free: "radius", form: "radius", ring: "radius", ribbon: "radius", image: "radius", line: "length", glow: "strength", voice: "level" };
/** Where a tremble acts instead. */
const SHAKEN: Readonly<Record<string, string>> = { line: "width", glow: "spread" };
/** The kinds that look different turned; the others are round, or have no turn. */
const TURNS = new Set(["line", "polygon", "free", "form", "ribbon", "image"]);
const COLOURED = new Set(["swing", "tint"]);

/**
 * What a motion moves on a whole shape (docs/mockups/links.html, "What a
 * touch on a whole shape moves"): its size, or for a glow its brightness; a
 * tremble shakes a line's width and a glow's spread; swing and tint, its
 * colour; drives turns what shows its turn, and spins turns anything. A path (a whole group) has no usual property:
 * nothing is chosen for it, and the person is asked. Breathing also lifts the brightness of a glow hung on it. `knobs`
 * are the entity's, by component; `children` the components hung on it.
 */
export function usualProperties(behaviour: string, component: string, kind: string, knobs: readonly Knob[], children: readonly { component: string; kind: string }[]): Knob[] {
  behaviour = kindOf(behaviour);
  if (kind === "path") return [];
  const own = knobs.filter((knob) => knob.component === component);
  if (COLOURED.has(behaviour)) {
    const colour = own.find((knob) => knob.type === "colour");
    if (colour !== undefined) return [colour];
  }
  if (behaviour === "spins" || (behaviour === "drives" && TURNS.has(kind))) {
    const turn = own.find((knob) => knob.type === "angle");
    if (turn !== undefined) return [turn];
  }
  const expression = BUILT_IN.expressions?.[behaviour];
  if (expression?.turns === true) return own.filter((knob) => knob.type === "angle").slice(0, 1);
  if (expression?.place !== undefined) return own.filter((knob) => sideOf(knob) !== undefined).slice(0, 1);
  const name = (behaviour === "tremble" ? SHAKEN[kind] : undefined) ?? PRIMARY[kind];
  const first = own.find((knob) => knob.property === `${component}.${name}`) ?? own.find((knob) => knob.type !== "colour");
  const out = first === undefined ? [] : [first];
  if (behaviour === "breathes" && kind !== "glow") {
    for (const child of children.filter((c) => c.kind === "glow")) {
      const strength = knobs.find((knob) => knob.property === `${child.component}.strength`);
      if (strength !== undefined) out.push(strength);
    }
  }
  return out;
}

/**
 * What a motion picked for a thing as a whole moves on it, with nobody asked: what it usually moves on a shape
 * (`usualProperties`), and on a path, or on what a path's copies hold, the like of it that they have: their turn, their
 * place, their colour, or how large they are.
 */
export function movedOnWhole(behaviour: string, component: string, kind: string, knobs: readonly Knob[], children: readonly { component: string; kind: string }[]): Knob[] {
  if (Object.hasOwn(PRIMARY, kind)) return usualProperties(behaviour, component, kind, knobs, children).filter((knob) => suits(behaviour, knob));
  const own = knobs.filter((knob) => knob.component === component && suits(behaviour, knob));
  const expression = BUILT_IN.expressions?.[kindOf(behaviour)];
  const named = (name: string) => own.find((knob) => knob.property === `${component}.${name}`);
  // A path has a colour to be seen only where it has a line, or is filled.
  const seen = (name: string) => kind !== "path" || knobs.some((knob) => knob.property === `${component}.${name}` && knob.rest > 0);
  const first = kindOf(behaviour) === "tint" ? own.find((knob) => seen(knob.property.endsWith(".inside.l") ? "fillAmount" : "strokeWidth"))
    : expression?.place !== undefined ? named("x")
    : expression?.turns === true || ["spins", "swing", "drives"].includes(kindOf(behaviour)) ? named("angle")
    : named("scale");
  return first === undefined ? [] : [first];
}

/** What plays a motion as it is picked: nothing, a tap, a hold, or where the finger is. */
export type PlayedBy = "itself" | "tap" | "hold" | "finger";
/** Those that work a number out for others to use rather than move a thing to be seen: found where a value is linked. */
const WORKINGS = new Set(["accumulates", "eases", "ramp", "follows", "state"]);
/** The library's motions that show on a thing as soon as they are put on it, by what plays them. */
export function motionsByPlayer(): ReadonlyMap<PlayedBy, readonly string[]> {
  const by = new Map<PlayedBy, string[]>([["itself", []], ["tap", []], ["hold", []], ["finger", []]]);
  for (const motion of MOTIONS) {
    if (WORKINGS.has(motion) || remembers(motion) !== undefined) continue;
    const takes = Object.values(takesOf(motion));
    by.get(takes.some((it) => typeof it === "object" && !isCount(it.input)) ? "finger" : takes.includes("span") ? "hold" : takes.includes("moment") ? "tap" : "itself")!.push(motion);
  }
  return by;
}

/** Whether a property goes round: a motion may take it on for ever, and it comes back to where it was. */
export const goesRound = (knob: Knob): boolean => knob.type === "angle" || knob.wraps === true;

/** Whether a motion has something to do on a property: a spin only on what goes round, a swing on an angle, a tint on a colour. */
export function suits(behaviour: string, knob: Knob): boolean {
  behaviour = kindOf(behaviour);
  if (behaviour === "spins") return goesRound(knob);
  if (BUILT_IN.expressions?.[behaviour]?.turns === true) return knob.type === "angle";
  if (behaviour === "swing") return knob.type === "angle" || knob.type === "colour";
  if (behaviour === "tint") return knob.type === "colour";
  return true;
}

/**
 * Which output of a motion moves `knob`, when not its first. A drive's place
 * grows for as long as it goes, which suits only a turn, as it goes round; what
 * has limits (a size, a glow) moves with its speed, so it settles back.
 */
export const outputFor = (behaviour: string, knob: Knob): { from?: string } => {
  const expression = BUILT_IN.expressions?.[kindOf(behaviour)];
  const side = expression?.place === undefined ? undefined : sideOf(knob);
  // A place has a side for each of a thing's; anything else goes with how fast it is gone to.
  const from = kindOf(behaviour) === "drives" && !goesRound(knob) ? "speed" : side === undefined ? besidePlace(expression) : expression!.place![side];
  return from === undefined ? {} : { from };
};
/** Which side of a thing's place a property is. */
const sideOf = ({ type, property }: Knob): "across" | "up" | undefined => (type !== "length" ? undefined : property.endsWith(".x") ? "across" : property.endsWith(".y") ? "up" : undefined);

/** The moves that make a motion move `knob` at its starting amount. */
export function movesOn(behaviour: string, knob: Knob): BehaviourMove[] {
  behaviour = kindOf(behaviour);
  if (knob.channels !== undefined) {
    const h = knob.rests![2]!;
    if (behaviour === "swing") return [{ to: knob.channels[2]! }];
    // Toward red (#ff0000), the short way round the hue.
    const red = { l: 0.628, c: 0.258, h: 29.23 };
    const hue = h - red.h > 180 ? red.h + 360 : red.h - h > 180 ? red.h - 360 : red.h;
    const from = outputFor(behaviour, knob);
    return [{ to: knob.channels[0]!, ...from, blend: "mix", toward: red.l }, { to: knob.channels[1]!, ...from, blend: "mix", toward: red.c }, { to: knob.channels[2]!, ...from, blend: "mix", toward: +hue.toFixed(2) }];
  }
  const place = BUILT_IN.expressions?.[behaviour]?.place;
  // Both sides of its place, and up is up.
  if (place !== undefined && sideOf(knob) !== undefined) {
    const thing = knob.property.slice(0, -1);
    return [{ to: `${thing}x`, from: place.across, scale: place.far }, { to: `${thing}y`, from: place.up, scale: -place.far }];
  }
  return [{ to: knob.property, ...outputFor(behaviour, knob), scale: startingAmount(behaviour, knob) }];
}

/** What multiplies a size: a scale, a width or a height alone. */
const TIMES = /\.(scale|stretch|tall)$/;

/** What an amount on `knob` is a share of: its rest if it is a length that has one, a whole turn for an angle (once round, 1, for what else goes round), else its range. */
export function baseOf(knob: Knob): number {
  // Times, not lengths: a share of the size it is.
  if (TIMES.test(knob.property)) return knob.rest > 0 ? knob.rest : 1;
  // A place has no ends and is often 0: a share of a hand's breadth.
  if (knob.type === "length" && knob.max === undefined) return Math.max(Math.abs(knob.rest), 60);
  if (knob.type === "length" && knob.rest > 0) return knob.rest;
  if (knob.min !== undefined && knob.max !== undefined) return knob.max - knob.min;
  return knob.type === "angle" ? 360 : 1;
}

/** Whether a property says how big something is: a length with ends (a place has none), or what multiplies one. */
const isSize = (property: string, { type, max }: { readonly type: string; readonly max?: number }) => TIMES.test(property) || (type === "length" && max !== undefined);

/** A link's starting amount on `knob`: a share of `baseOf`; a drive turns a whole turn a second at speed 1. */
export function startingAmount(behaviour: string, knob: Knob): number {
  behaviour = kindOf(behaviour);
  if (BUILT_IN.expressions?.[behaviour]?.turns === true) return 360;
  // Its swing is in degrees already.
  if (behaviour === "swing" && knob.type === "angle") return 1;
  // A breath on a size is slow, so it takes more of it to be seen.
  if (remembers(behaviour) !== undefined && /(Across|Up)$/.test(behaviour)) return baseOf(knob);
  const share = behaviour === "drives" && goesRound(knob) ? 1 : behaviour === "breathes" && isSize(knob.property, knob) ? 0.2 : SHARE[behaviour] ?? (remembers(behaviour) === undefined ? 0.25 : 0.5);
  // At the top of its range already (an opacity of 1), it has only down to go.
  const full = knob.type !== "colour" && !goesRound(knob) && knob.max !== undefined && knob.rest >= knob.max;
  const amount = (full ? -share : share) * baseOf(knob);
  return +amount.toPrecision(2);
}

/** A name for a new behaviour, after what it is, not yet a rack, node, property or parameter of `definition`. */
export function freshRack(definition: EntityDefinition, name: string): string {
  const taken = (n: string) => [definition.racks, definition.nodes, definition.properties, definition.exposes.parameters].some((names) => names !== undefined && Object.hasOwn(names, n));
  if (!taken(name)) return name;
  let n = 2;
  while (taken(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

/** An edit to an entity: its new definition and the racks to run. */
export interface Linked {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  /** The rack the link is on. */
  readonly rack: string;
  /** What it now moves, by property. */
  readonly moved: readonly string[];
}

/** `moves` without a second on a property that one moves already: each side of a place brings the other. */
const onceEach = (moves: readonly BehaviourMove[]): BehaviourMove[] => moves.filter((move, i) => moves.findIndex((other) => other.to === move.to) === i);
const keysOf = (knob: Knob) => knob.channels ?? [knob.property];

/**
 * `driver` linked to `knobs` of `component` (one property, or a whole shape's
 * usual ones, worked out by the caller): a new behaviour named `name`, or for a
 * shared motion more moves on its rack. Undefined if it cannot be played, or
 * moves nothing.
 */
export function link(definition: EntityDefinition, racks: readonly string[], driver: Driver, component: string, knobs: readonly Knob[], name: string, defaults: Defaults): Linked | undefined {
  if (knobs.length === 0) return undefined;
  if (driver.kind === "shared") {
    const use = definition.racks?.[driver.rack];
    if (use === undefined || !isBehaviour(use)) return undefined;
    const fresh = knobs.filter((knob) => !keysOf(knob).some((key) => use.moves.some((move) => move.to === key)));
    if (fresh.length === 0) return undefined;
    const moves = onceEach([...use.moves, ...fresh.flatMap((knob) => movesOn(use.behaviour, knob))]);
    return {
      definition: { ...definition, racks: { ...definition.racks, [driver.rack]: { ...use, moves } } },
      racks: racks.includes(driver.rack) ? racks : [...racks, driver.rack],
      rack: driver.rack,
      moved: fresh.map((knob) => knob.property),
    };
  }
  const played = useOf(driver, defaults);
  if (played === undefined) return undefined;
  const rack = freshRack(definition, name);
  // A property is followed a moment late, so it is seen to follow, and two may follow each other.
  const late = driver.kind === "value" ? { ago: VALUE_AGO } : {};
  const use: BehaviourUse = { ...played, on: component, moves: onceEach(knobs.flatMap((knob) => movesOn(played.behaviour, knob))).map((move) => ({ ...move, ...late })) };
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: use } }, racks: [...racks, rack], rack, moved: [...new Set([...knobs.map((knob) => knob.property), ...(BUILT_IN.expressions?.[kindOf(played.behaviour)]?.place === undefined ? [] : use.moves.map((move) => move.to))])] };
}

/** A behaviour move on a property, as its tag shows it. */
export interface LinkTag {
  readonly rack: string;
  readonly use: BehaviourUse;
  /** The move's scale: how far it moves the property (for a colour, 1). */
  readonly amount: number;
  /** Whether the move mixes toward a value (a colour) rather than adding. */
  readonly mixes: boolean;
  /** How long ago what it reads was, in seconds. */
  readonly ago: number;
  /** Whether the same rack moves other properties too. */
  readonly shared: boolean;
}

/** The behaviours that move `knob`, among those running. */
export function linksOn(definition: EntityDefinition, running: readonly string[], knob: Knob): LinkTag[] {
  const keys = keysOf(knob);
  const out: LinkTag[] = [];
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    if (!isBehaviour(use) || !running.includes(rack)) continue;
    const move = use.moves.find((m) => keys.includes(m.to));
    if (move === undefined) continue;
    const others = use.moves.some((m) => !keys.includes(m.to));
    out.push({ rack, use, amount: move.scale ?? 1, mixes: move.blend === "mix", ago: move.ago ?? 0, shared: others });
  }
  return out;
}

/** The longest ago a link reads, in seconds, and how long ago one from a property does at first. */
export const LONGEST_AGO = 2;
const VALUE_AGO = 0.3;
/** `definition` with the move of `rack` on `knob` reading what it was `seconds` ago. */
export function withAgo(definition: EntityDefinition, rack: string, knob: Knob, seconds: number): EntityDefinition {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return definition;
  const keys = keysOf(knob);
  const moves = use.moves.map((move) => {
    if (!keys.includes(move.to)) return move;
    const { ago: _, ...rest } = move;
    return seconds > 0 ? { ...rest, ago: Math.min(seconds, LONGEST_AGO) } : rest;
  });
  return { ...definition, racks: { ...definition.racks, [rack]: { ...use, moves } } };
}

/**
 * The properties of an entity that something moves, as drivers for `to`: each
 * said from its rest and its range. Not what goes round, which has no end to
 * be a share of, nor a colour.
 */
export function valuesFor(definition: EntityDefinition, running: readonly string[], knobs: readonly Knob[], to: string): { knob: Knob; driver: Driver }[] {
  return knobs
    .filter((knob) => knob.property !== to && knob.channels === undefined && !goesRound(knob) && linksOn(definition, running, knob).length > 0)
    .map((knob) => ({ knob, driver: { kind: "value", property: knob.property, middle: knob.rest, range: baseOf(knob) } }));
}

/** `definition` with the move of `rack` on `knob` at `amount` (each channel of a colour scaled alike). */
export function withAmount(definition: EntityDefinition, rack: string, knob: Knob, amount: number): EntityDefinition {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return definition;
  const keys = keysOf(knob);
  const moves = use.moves.map((move) => (keys.includes(move.to) ? { ...move, scale: amount } : move));
  return { ...definition, racks: { ...definition.racks, [rack]: { ...use, moves } } };
}

/**
 * `after`, an edit of `before`, its links on a size changed as much as the
 * size was: what breathes by a fifth of a shape still does once it is made
 * five times as big. A link whose own amount the edit changed is left as it
 * is. A size taken to nothing and back gives its links back as they were.
 */
export function followSizes(before: EntityDefinition, after: EntityDefinition, registry: Registry): EntityDefinition {
  const moving = Object.entries(after.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]));
  if (moving.length === 0 || before === after) return after;
  const [was, now] = [expandRepeats(before, registry), expandRepeats(after, registry)];
  const specIn = (definition: EntityDefinition, property: string) => {
    const dot = property.indexOf(".");
    const use = definition.components?.[property.slice(0, dot)];
    return use === undefined ? undefined : componentProperties(use, registry)[property.slice(dot + 1)];
  };
  const sizeIn = (definition: EntityDefinition, property: string): number | undefined => {
    const spec = specIn(definition, property);
    if (spec === undefined || !isSize(property, { type: spec.type, ...(spec.range === undefined ? {} : { max: spec.range.max }) })) return undefined;
    return Math.max(spec.rest, TIMES.test(property) ? 0.01 : 1);
  };
  const racks = { ...after.racks };
  let changed = false;
  // What follows a property follows it from where it now rests.
  const followed = (use: BehaviourUse): { knobs?: BehaviourUse["knobs"] } => {
    const { value } = use.in ?? {};
    const { middle, range } = use.knobs ?? {};
    if (typeof value !== "string" || typeof middle !== "number" || typeof range !== "number") return {};
    const [from, to] = [specIn(was, value)?.rest, specIn(now, value)?.rest];
    if (from === undefined || to === undefined || from === to || middle !== from) return {};
    changed = true;
    const [size, sized] = [sizeIn(was, value), sizeIn(now, value)];
    return { knobs: { ...use.knobs, middle: to, range: size === undefined || sized === undefined ? range : +((range * sized) / size).toPrecision(8) } };
  };
  for (const [name, use] of moving) {
    const had = before.racks?.[name];
    if (had === undefined || !isBehaviour(had)) continue;
    const moves = use.moves.map((move) => {
      if (move.scale === undefined || move.blend === "mix" || had.moves.find((m) => m.to === move.to)?.scale !== move.scale) return move;
      const [from, to] = [sizeIn(was, move.to), sizeIn(now, move.to)];
      if (from === undefined || to === undefined || from === to) return move;
      changed = true;
      const sized = (amount: number) => +((amount * to) / from).toPrecision(8);
      return { ...move, scale: sized(move.scale), ...(move.by === undefined ? {} : { by: move.by.map((wire) => ({ ...wire, amount: sized(wire.amount) })) }) };
    });
    racks[name] = { ...use, moves, ...followed(use) };
  }
  return changed ? { ...after, racks } : after;
}

/** `definition` with `rack` no longer moving `knob`; with no move left, the rack goes, and stops running. */
export function unlink(definition: EntityDefinition, racks: readonly string[], rack: string, knob: Knob): { definition: EntityDefinition; racks: readonly string[] } {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return { definition, racks };
  const keys = keysOf(knob);
  const moves = use.moves.filter((move) => !keys.includes(move.to));
  const all = { ...definition.racks };
  // Moving nothing, it stays while it plays another motion or a formula reads it, and a state always.
  if (moves.length > 0 || isState(use) || formulasRead(definition, rack) || playedBy(definition, rack).some((played) => played.rack !== rack)) return { definition: { ...definition, racks: { ...all, [rack]: { ...use, moves } } }, racks };
  delete all[rack];
  return tidied(definition, { ...definition, racks: all }, racks.filter((r) => r !== rack));
}

/** What a link's amount slider spans: either way of zero, out to twice the rest of a length, a whole turn, or its range. */
export function amountSpan(knob: Knob, amount: number): number {
  return Math.max(baseOf(knob), Math.abs(amount) * 1.5);
}

/** About as far as the frame a scene is seen in is across. */
const FRAME = 400;
/** How far an amount on `knob` can be dragged: all of its range, where it has one, and otherwise what still shows in a scene. Past it, it is typed. */
export function amountMost(knob: Knob): number {
  if (knob.type === "angle") return 3600;
  if (TIMES.test(knob.property)) return 10;
  const range = knob.min !== undefined && knob.max !== undefined ? knob.max - knob.min : knob.type === "length" ? FRAME : 100;
  return Math.max(baseOf(knob), knob.type === "length" ? Math.min(range, FRAME) : range);
}

/** The input-played motion for a shape: a beat pulses, a hold swells, a level or a lean is followed. */
const PLAYS: Readonly<Record<Shape, string>> = { moment: "pulse", span: "swell", level: "follows", direction: "follows" };

/**
 * `rack`'s move on `knob` made a mapping that sets it (docs/mockups/links.html,
 * question 3): across the range from its rest to its rest plus the amount, in
 * the mode `set`. Only a motion an input plays can; a colour sets from the
 * Mappings. A message if it cannot.
 */
export function toSet(definition: EntityDefinition, racks: readonly string[], rack: string, knob: Knob, shapeOf: (input: string) => Shape | undefined): Linked | string {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return `${rack} is not a link`;
  const input = Object.values(use.in ?? {}).find((from): from is string => typeof from === "string" && shapeOf(from) !== undefined);
  if (input === undefined) return `only what an input plays can set a property; ${rack} moves it on its own`;
  if (knob.channels !== undefined) return "a colour is set from Mappings";
  const move = use.moves.find((m) => m.to === knob.property);
  if (move === undefined) return `${rack} does not move ${knob.label}`;
  const amount = move.scale ?? 1;
  const kept = unlink(definition, racks, rack, knob);
  const name = freshRack(kept.definition, `${rack} sets`);
  const mapping: MappingUse = {
    map: input,
    shape: shapeOf(input)!,
    mode: "set",
    targets: [{ to: knob.property, from: knob.rest, at: +(knob.rest + amount).toPrecision(4) }],
  };
  return { definition: { ...kept.definition, racks: { ...kept.definition.racks, [name]: mapping } }, racks: [...kept.racks, name], rack: name, moved: [knob.property] };
}

/** A mapping's target `knob` made a link that moves it by an amount again: a pulse, a swell or a follow of its input. A message if it cannot. */
export function toMove(definition: EntityDefinition, racks: readonly string[], rack: string, knob: Knob, label: (input: string) => string = (input) => input): Linked | string {
  const use = definition.racks?.[rack];
  if (use === undefined || !isMapping(use)) return `${rack} is not a mapping`;
  if (knob.channels !== undefined) return "a colour is set from Mappings";
  const target = use.targets.find((t) => t.to === knob.property);
  if (target === undefined) return `${rack} does not set ${knob.label}`;
  const shape = use.shape ?? "level";
  const behaviour = PLAYS[shape];
  const left = use.targets.filter((t) => t !== target);
  const all = { ...definition.racks };
  let running = [...racks];
  if (left.length > 0) all[rack] = { ...use, targets: left };
  else {
    delete all[rack];
    running = running.filter((r) => r !== rack);
  }
  const rest = { ...definition, racks: all };
  const name = freshRack(rest, behaviour === "follows" ? `follows ${label(use.map)}` : `${label(use.map)} ${behaviour}`);
  const moved: BehaviourUse = { ...useOf({ kind: "input", input: use.map, shape }, {})!, on: knob.component, moves: [{ to: knob.property, scale: +(target.at - target.from).toPrecision(4) }] };
  return { definition: { ...rest, racks: { ...all, [name]: moved } }, racks: [...running, name], rack: name, moved: [knob.property] };
}

/** What `driver` would play in place of a motion: one of the library's, or the person's own with what each of its inputs takes. */
export type Swap = Extract<Driver, { kind: "motion" }>;

/**
 * `rack` made another motion, everything round it kept: what plays it,
 * what it moves and by how much (every motion takes its inputs and gives
 * its output on one scale), and what hears it. Its own settings start afresh,
 * and so does an amount in degrees (`swing`). Named after what it now is, if it
 * was named after what it was. `knobs` are the properties it moves. A message
 * if something hears what the other never says.
 */
export function swapped(definition: EntityDefinition, racks: readonly string[], rack: string, to: Swap, knobs: readonly Knob[], shapeOf: (input: string) => Shape | undefined, defaults: Defaults, registry: Registry): Linked | string {
  const was = definition.racks?.[rack];
  const next = registry.expressions?.[to.motion];
  if (was === undefined || !isBehaviour(was) || next === undefined) return `${rack} is not a link`;
  const has = (port: string) => Object.hasOwn(next.inputs, port);
  const takes = to.takes ?? takesOf(to.motion);
  const had = takesOf(was.behaviour);
  // What plays it goes on the input it would be linked to.
  const into: Record<string, string | number> = {};
  const adds: Record<string, NonNullable<BehaviourUse["adds"]>[string]> = {};
  for (const port of Object.keys(registry.expressions?.[was.behaviour]?.inputs ?? {})) {
    const own = was.in?.[port];
    const from = fedBy(was, port)[0]?.from;
    // Where a finger is plays only what goes to it.
    if (from === undefined || typeof had[port] === "object") continue;
    // A control (how hard, how soon) stays on the one of its name, or goes.
    const plays = Object.keys(had);
    const at = plays.length > 0 && !plays.includes(port) ? (has(port) ? port : undefined) : playedOn(to.motion, takes, shapeOf(from) ?? "level");
    if (at === undefined || Object.hasOwn(into, at) || Object.hasOwn(adds, at)) continue;
    if (own !== undefined) into[at] = own;
    if (was.adds?.[port] !== undefined) adds[at] = was.adds[port];
  }
  const played = useOf(to, defaults);
  const free = Object.keys(into).length === 0 && Object.keys(adds).length === 0;
  for (const [port, from] of Object.entries(played?.in ?? {})) if ((free || typeof next.inputs[port] === "string" || typeof takes[port] === "object") && !Object.hasOwn(into, port) && !Object.hasOwn(adds, port)) into[port] = from;
  const unfed = Object.entries(next.inputs).find(([port, input]) => typeof input === "string" && !Object.hasOwn(into, port) && !Object.hasOwn(adds, port));
  if (unfed !== undefined) return `${next.label ?? to.motion} needs something to play it`;

  Object.assign(into, landing(to.motion, into));
  // One that looks back as another did goes on looking as far.
  const within = looksBack(to.motion) && looksBack(was.behaviour) ? was.knobs?.within : undefined;

  // An amount in degrees, or in how far a place is, is that motion's own.
  const afresh = (knob: Knob) => [was.behaviour, to.motion].some((behaviour) => {
    const { turns, place } = registry.expressions?.[behaviour] ?? {};
    return kindOf(behaviour) === "swing" || turns === true || (place !== undefined && sideOf(knob) !== undefined);
  });
  const moves = onceEach(was.moves.flatMap((move): BehaviourMove[] => {
    const knob = knobs.find((one) => keysOf(one).includes(move.to));
    if (knob !== undefined && afresh(knob)) return keysOf(knob)[0] === move.to || !was.moves.some((m) => m.to === keysOf(knob)[0]) ? movesOn(to.motion, knob) : [];
    const { from: _, ...rest } = move;
    return [{ ...rest, ...(knob === undefined ? {} : outputFor(to.motion, knob)) }];
  }));
  const use: BehaviourUse = {
    behaviour: to.motion, on: was.on, moves, ...(within === undefined ? {} : { knobs: { within } }),
    ...(Object.keys(into).length === 0 ? {} : { in: into }), ...(Object.keys(adds).length === 0 ? {} : { adds }), ...(was.events === undefined ? {} : { events: was.events }),
  };

  const label = registry.expressions?.[was.behaviour]?.label ?? was.behaviour;
  const called = [label, was.behaviour].map((word) => rack.replace(new RegExp(`(^| )${word.replace(/[^\w ]/g, "\\$&")}( \\d+)?$`), `$1${next.label ?? to.motion}`)).find((name) => name !== rack) ?? rack;
  const { [rack]: _, ...others } = definition.racks!;
  const name = freshRack({ ...definition, racks: others }, called);
  // What heard it hears what is in its place: its output, and by name any other it still gives.
  const [gave, gives] = [givesOf(rack, was.behaviour, registry), givesOf(name, to.motion, registry)];
  let lost: string | undefined;
  const heard = <T>(value: T): T => {
    if (typeof value === "string") {
      if (!value.startsWith(`${rack}.`)) return value;
      const output = value.slice(rack.length + 1);
      if (Object.hasOwn(next.outputs, output)) return `${name}.${output}` as T;
      if (value === gave) return gives as T;
      lost ??= output;
      return value;
    }
    if (Array.isArray(value)) return value.map(heard) as T;
    return value !== null && typeof value === "object" ? (Object.fromEntries(Object.entries(value).map(([key, item]) => [key, heard(item)])) as T) : value;
  };
  const all = Object.fromEntries(Object.entries({ ...definition.racks, [rack]: use }).map(([key, it]) => [key === rack ? name : key, heard(it)]));
  const made: EntityDefinition = { ...definition, nodes: heard(definition.nodes), links: heard(definition.links), exposes: heard(definition.exposes), racks: all };
  if (lost !== undefined) return `something hears its "${lost}", which ${next.label ?? to.motion} does not give`;
  return { definition: made, racks: racks.map((one) => (one === rack ? name : one)), rack: name, moved: moves.map((move) => move.to) };
}


/**
 * The chips in the tray's order: those linked last (up to six, `recent`, the
 * latest first), then the entity's own motions, then the rest in their groups. `group` and `key` are all it reads.
 */
export function byRecent<T extends { readonly key: string; readonly group: string }>(chips: readonly T[], recent: readonly string[], most = 6): (T & { readonly used?: boolean })[] {
  const here = chips.filter((chip) => chip.group === "here");
  const used = recent.flatMap((key) => chips.find((chip) => chip.key === key && chip.group !== "here") ?? []).slice(0, most);
  const rest = chips.filter((chip) => chip.group !== "here" && !used.includes(chip));
  return [...used.map((chip) => ({ ...chip, used: true })), ...here, ...rest];
}

/** What `text` finds among `chips`, the likeliest first: what is called that, then what has a word that starts so, then what has it anywhere; last, what says it of itself. */
export function found<T extends { readonly label: string; readonly title: string }>(chips: readonly T[], text: string): T[] {
  const asked = text.trim().toLowerCase();
  if (asked === "") return [...chips];
  const rank = ({ label, title }: T): number => {
    const [name, about] = [label.toLowerCase(), title.toLowerCase()];
    if (name.startsWith(asked)) return 0;
    if (name.includes(` ${asked}`)) return 1;
    if (name.includes(asked)) return 2;
    return about.includes(asked) ? 3 : 4;
  };
  return chips.map((chip) => ({ chip, at: rank(chip) })).filter(({ at }) => at < 4).sort((a, b) => a.at - b.at).map(({ chip }) => chip);
}

/** `rack` called `name`, and whatever reads it reading it by that. A message if it cannot be. */
export function renamed(definition: EntityDefinition, racks: readonly string[], rack: string, name: string): { definition: EntityDefinition; racks: readonly string[] } | string {
  if (name === "" || /[.=$@]/.test(name)) return "a name is words, without . = $ or @";
  if (Object.hasOwn(definition.racks ?? {}, name) || Object.hasOwn(definition.nodes ?? {}, name) || Object.hasOwn(definition.components ?? {}, name)) return `there is a ${name} already`;
  const heard = <T>(value: T): T => {
    if (typeof value === "string") return (value.startsWith(`${rack}.`) ? `${name}${value.slice(rack.length)}` : value) as T;
    if (Array.isArray(value)) return value.map(heard) as T;
    return value !== null && typeof value === "object" ? (Object.fromEntries(Object.entries(value).map(([key, item]) => [key, heard(item)])) as T) : value;
  };
  const all = Object.fromEntries(Object.entries(definition.racks ?? {}).map(([key, use]) => [key === rack ? name : key, heard(use)]));
  return { definition: { ...definition, ...formulasRenamed(definition, rack, name), nodes: heard(definition.nodes), links: heard(definition.links), exposes: heard(definition.exposes), racks: all }, racks: racks.map((one) => (one === rack ? name : one)) };
}
