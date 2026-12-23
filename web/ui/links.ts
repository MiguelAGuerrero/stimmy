// Linking in two touches (docs/mockups/links.html): a driver from the tray,
// then a target, a whole shape or one property. What a pair writes is a
// behaviour, the rack the engine already has (src/scene/entity.ts,
// `BehaviourUse`):
//
//   a motion       the library's expression (breathes, trembles, ...), played on
//                  its own or by an input picked just before it
//   an input       a beat → a pulse, a hold → builds while held, a level →
//                  follows it, each played by that input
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

import { componentProperties, expandRepeats, isBehaviour, isMapping, type BehaviourMove, type BehaviourUse, type EntityDefinition, type MappingUse, type Registry, type Shape } from "../../src/scene/index.ts";
import type { Knob } from "./entity-graph.ts";
import { remembers } from "./history.ts";
import { playedBy, tidied } from "./motion-links.ts";

/** What a tray chip gives. */
export type Driver =
  | { readonly kind: "motion"; readonly motion: string; readonly by?: string; /** The shape of `by`. */ readonly shape?: Shape; /** For one of the person's own: what each of its inputs is played by at first (web/library.ts). */ readonly takes?: Readonly<Record<string, Shape>>; /** How far back one that remembers looks, in seconds. */ readonly within?: number }
  | { readonly kind: "input"; readonly input: string; readonly shape: Shape }
  | { readonly kind: "sound"; readonly input: string; readonly shape: Shape }
  | { readonly kind: "shared"; readonly rack: string }
  /** A motion of another entity, copied: entities do not share nodes, so a motion touched onto another is its own. */
  | { readonly kind: "copy"; readonly use: Pick<BehaviourUse, "behaviour" | "in" | "adds" | "knobs"> };

/** The library's motions the tray offers, in its order: `follows`, `ramp`, `accumulates` and `eases` are building blocks, not motions. */
export const MOTIONS = ["spins", "breathes", "tremble", "pulse", "swell", "drives", "swing", "tint"] as const;

/** The library expression a motion is, or was made from: one of the person's own is "pulse#1" (web/library.ts). */
export const kindOf = (behaviour: string): string => behaviour.split("#")[0]!;

/** Whether a memory looks back a while, rather than at the last one alone. */
const LOOKS_BACK = (motion: string): boolean => /(Count|Pace|Recent|Steady)$/.test(motion);

/** The private input one sound gives a word on, so a link can hear that sound alone. */
export const soundInput = (id: string, word: string) => `${word} of sound ${id}`;

/** The scene inputs a motion is played by when nothing was picked before it. */
export interface Defaults {
  /** The scene's first moment (a beat) and first span (a hold). */
  readonly moment?: string;
  readonly span?: string;
  /** Where that moment lands, if it says. */
  readonly lands?: { readonly across: string; readonly up: string };
}

/** How far a motion moves a property at first: a share of its rest (a length) or of its range. */
const SHARE: Readonly<Record<string, number>> = { spins: 0.1, breathes: 0.08, tremble: 0.05, pulse: 0.3, swell: 0.5, drives: 0.3, follows: 0.5, swing: 1, tint: 1 };

/** A behaviour's expression, its inputs and its knobs, for a driver on `component`; undefined where it cannot be played. */
export function useOf(driver: Driver, defaults: Defaults): Pick<BehaviourUse, "behaviour" | "in" | "adds" | "knobs"> | undefined {
  if (driver.kind === "shared") return undefined;
  if (driver.kind === "copy") return driver.use;
  if (driver.kind === "input" || driver.kind === "sound") {
    if (driver.shape === "moment") return { behaviour: "pulse", in: { beat: driver.input } };
    if (driver.shape === "span") return { behaviour: "swell", in: { hold: driver.input } };
    return { behaviour: "follows", in: { value: driver.input } };
  }
  const by = driver.by;
  if (driver.motion !== kindOf(driver.motion)) {
    // Played by the input picked first where it takes one of its shape, or else wherever it is played; the rest by the scene's own.
    const takes = Object.entries(driver.takes ?? {});
    const alike = takes.some(([, shape]) => shape === driver.shape);
    const fed: Record<string, string> = {};
    for (const [port, shape] of takes) {
      const from = by !== undefined && (!alike || shape === driver.shape) ? by : shape === "moment" ? defaults.moment : shape === "span" ? defaults.span : undefined;
      if (from !== undefined) fed[port] = from;
      else if (shape === "moment" || shape === "span") return undefined;
    }
    return { behaviour: driver.motion, ...(Object.keys(fed).length === 0 ? {} : { in: fed }) };
  }
  const event = remembers(driver.motion);
  if (event !== undefined) {
    const own = event === "tap" ? defaults.moment : defaults.span;
    const from = by ?? own;
    if (from === undefined || from === "") return undefined;
    // Where a tap lands is the scene's own tap's to say.
    const lands = from === own ? defaults.lands : undefined;
    const place = driver.motion === "tapAcross" ? { x: lands?.across } : driver.motion === "tapUp" ? { y: lands?.up } : {};
    const placed = Object.fromEntries(Object.entries(place).filter((entry): entry is [string, string] => entry[1] !== undefined));
    const looks = driver.within === undefined || !LOOKS_BACK(driver.motion) ? {} : { knobs: { within: driver.within } };
    return { behaviour: driver.motion, in: { [event]: from, ...placed }, ...looks };
  }
  switch (driver.motion) {
    case "spins":
      // On its own it never stops; played, it goes while it is.
      return by === undefined ? { behaviour: "spins" } : { behaviour: "spins", in: { speed: by } };
    case "breathes":
      return { behaviour: "breathes" };
    case "tremble":
      return { behaviour: "tremble", in: { by: by ?? 1 } };
    case "pulse":
    case "swing":
      return by ?? defaults.moment ? { behaviour: driver.motion, in: { beat: (by ?? defaults.moment)! } } : undefined;
    case "swell":
      return by ?? defaults.span ? { behaviour: "swell", in: { hold: (by ?? defaults.span)! } } : undefined;
    case "drives": {
      // Played by one input: a beat shoves it, anything else pushes it. By none picked, a hold pushes and a tap shoves.
      const played = by !== undefined
        ? { [driver.shape === "moment" ? "tap" : "by"]: by }
        : { ...(defaults.span === undefined ? {} : { by: defaults.span }), ...(defaults.moment === undefined ? {} : { tap: defaults.moment }) };
      return Object.keys(played).length > 0 ? { behaviour: "drives", in: played } : undefined;
    }
    case "tint":
      // Tinted while what plays it is past its middle: the input picked first, or a hold.
      return by ?? defaults.span ? { behaviour: "tint", in: { value: (by ?? defaults.span)! }, knobs: { line: 0.5 } } : undefined;
    default:
      return { behaviour: driver.motion };
  }
}

/** Where a pulse and the rest act on a kind first: its size, or what stands for it. A path (a whole group) has none: which property is asked. */
const PRIMARY: Readonly<Record<string, string>> = { disc: "radius", polygon: "radius", form: "radius", ring: "radius", line: "length", glow: "strength", voice: "level" };
/** Where a tremble acts instead. */
const SHAKEN: Readonly<Record<string, string>> = { line: "width", glow: "spread" };
/** The kinds that look different turned; the others are round, or have no turn. */
const TURNS = new Set(["line", "polygon", "form"]);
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

/** Whether a property goes round: a motion may take it on for ever, and it comes back to where it was. */
export const goesRound = (knob: Knob): boolean => knob.type === "angle" || knob.wraps === true;

/** Whether a motion has something to do on a property: a spin only on what goes round, a swing on an angle, a tint on a colour. */
export function suits(behaviour: string, knob: Knob): boolean {
  behaviour = kindOf(behaviour);
  if (behaviour === "spins") return goesRound(knob);
  if (behaviour === "swing") return knob.type === "angle" || knob.type === "colour";
  if (behaviour === "tint") return knob.type === "colour";
  return true;
}

/**
 * Which output of a motion moves `knob`, when not its first. A drive's place
 * grows for as long as it goes, which suits only a turn, as it goes round; what
 * has limits (a size, a glow) moves with its speed, so it settles back.
 */
export const outputFor = (behaviour: string, knob: Knob): { from?: string } => (kindOf(behaviour) === "drives" && !goesRound(knob) ? { from: "speed" } : {});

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
  return [{ to: knob.property, ...outputFor(behaviour, knob), scale: startingAmount(behaviour, knob) }];
}

/** What an amount on `knob` is a share of: its rest if it is a length that has one, a whole turn for an angle (once round, 1, for what else goes round), else its range. */
function baseOf(knob: Knob): number {
  // Times, not lengths: a share of the size it is.
  if (knob.property.endsWith(".scale")) return knob.rest > 0 ? knob.rest : 1;
  // A place has no ends and is often 0: a share of a hand's breadth.
  if (knob.type === "length" && knob.max === undefined) return Math.max(Math.abs(knob.rest), 60);
  if (knob.type === "length" && knob.rest > 0) return knob.rest;
  if (knob.min !== undefined && knob.max !== undefined) return knob.max - knob.min;
  return knob.type === "angle" ? 360 : 1;
}

/** Whether a property says how big something is: a length with ends (a place has none), or a scale. */
const isSize = (property: string, { type, max }: { readonly type: string; readonly max?: number }) => property.endsWith(".scale") || (type === "length" && max !== undefined);

/** A link's starting amount on `knob`: a share of `baseOf`; a drive turns a whole turn a second at speed 1. */
export function startingAmount(behaviour: string, knob: Knob): number {
  behaviour = kindOf(behaviour);
  // Its swing is in degrees already.
  if (behaviour === "swing" && knob.type === "angle") return 1;
  // A breath on a size is slow, so it takes more of it to be seen.
  if (remembers(behaviour) !== undefined && /(Across|Up)$/.test(behaviour)) return baseOf(knob);
  const share = behaviour === "drives" && goesRound(knob) ? 1 : behaviour === "breathes" && isSize(knob.property, knob) ? 0.2 : SHARE[behaviour] ?? (remembers(behaviour) === undefined ? 0.25 : 0.5);
  const amount = share * baseOf(knob);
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
    const moves = [...use.moves, ...fresh.flatMap((knob) => movesOn(use.behaviour, knob))];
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
  const use: BehaviourUse = { ...played, on: component, moves: knobs.flatMap((knob) => movesOn(played.behaviour, knob)) };
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: use } }, racks: [...racks, rack], rack, moved: knobs.map((knob) => knob.property) };
}

/** A behaviour move on a property, as its tag shows it. */
export interface LinkTag {
  readonly rack: string;
  readonly use: BehaviourUse;
  /** The move's scale: how far it moves the property (for a colour, 1). */
  readonly amount: number;
  /** Whether the move mixes toward a value (a colour) rather than adding. */
  readonly mixes: boolean;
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
    out.push({ rack, use, amount: move.scale ?? 1, mixes: move.blend === "mix", shared: others });
  }
  return out;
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
  const sizeIn = (definition: EntityDefinition, property: string): number | undefined => {
    const dot = property.indexOf(".");
    const use = definition.components?.[property.slice(0, dot)];
    const spec = use === undefined ? undefined : componentProperties(use, registry)[property.slice(dot + 1)];
    if (spec === undefined || !isSize(property, { type: spec.type, ...(spec.range === undefined ? {} : { max: spec.range.max }) })) return undefined;
    return Math.max(spec.rest, property.endsWith(".scale") ? 0.01 : 1);
  };
  const racks = { ...after.racks };
  let changed = false;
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
    racks[name] = { ...use, moves };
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
  // Moving nothing, it stays while it plays another motion.
  if (moves.length > 0 || playedBy(definition, rack).some((played) => played.rack !== rack)) return { definition: { ...definition, racks: { ...all, [rack]: { ...use, moves } } }, racks };
  delete all[rack];
  return tidied(definition, { ...definition, racks: all }, racks.filter((r) => r !== rack));
}

/** What a link's amount slider spans: either way of zero, out to twice the rest of a length, a whole turn, or its range. */
export function amountSpan(knob: Knob, amount: number): number {
  return Math.max(baseOf(knob), Math.abs(amount) * 1.5);
}

/** What each input-played motion reads its input on, and the shape it plays. */
const PLAYED: Readonly<Record<string, { port: string; shape: Shape }>> = {
  pulse: { port: "beat", shape: "moment" },
  swell: { port: "hold", shape: "span" },
  follows: { port: "value", shape: "level" },
};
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
  const played = PLAYED[use.behaviour];
  const input = played === undefined ? undefined : use.in?.[played.port];
  if (played === undefined || typeof input !== "string") return `only what an input plays can set a property; ${rack} moves it on its own`;
  if (knob.channels !== undefined) return "a colour is set from Mappings";
  const move = use.moves.find((m) => m.to === knob.property);
  if (move === undefined) return `${rack} does not move ${knob.label}`;
  const amount = move.scale ?? 1;
  const kept = unlink(definition, racks, rack, knob);
  const name = freshRack(kept.definition, `${rack} sets`);
  const mapping: MappingUse = {
    map: input,
    shape: shapeOf(input) ?? played.shape,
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
  const moved: BehaviourUse = { behaviour, on: knob.component, in: { [PLAYED[behaviour]!.port]: use.map }, moves: [{ to: knob.property, scale: +(target.at - target.from).toPrecision(4) }] };
  return { definition: { ...rest, racks: { ...all, [name]: moved } }, racks: [...running, name], rack: name, moved: [knob.property] };
}

/** How often each chip has been used, and the tray's order: the most used first (`byUse`). */
export type Uses = Readonly<Record<string, number>>;

/**
 * The chips in the tray's order (docs/mockups/links.html, question 2): the
 * entity's own motions first, then those used most (up to six), then the
 * rest in their groups. `group` and `key` are all it reads.
 */
export function byUse<T extends { readonly key: string; readonly group: string }>(chips: readonly T[], uses: Uses, most = 6): (T & { readonly used?: boolean })[] {
  const here = chips.filter((chip) => chip.group === "here");
  const used = chips
    .filter((chip) => chip.group !== "here" && (uses[chip.key] ?? 0) > 0)
    .sort((a, b) => (uses[b.key] ?? 0) - (uses[a.key] ?? 0))
    .slice(0, most);
  const rest = chips.filter((chip) => chip.group !== "here" && !used.includes(chip));
  return [...here, ...used.map((chip) => ({ ...chip, used: true })), ...rest];
}
