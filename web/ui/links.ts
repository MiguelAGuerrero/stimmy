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
// All pure, for the tests: the tray and the Inspector (web/ui/tray.ts) build DOM.

import { isBehaviour, type BehaviourMove, type BehaviourUse, type EntityDefinition, type Shape } from "../../src/scene/index.ts";
import type { Knob } from "./entity-graph.ts";

/** What a tray chip gives. */
export type Driver =
  | { readonly kind: "motion"; readonly motion: string; readonly by?: string }
  | { readonly kind: "input"; readonly input: string; readonly shape: Shape }
  | { readonly kind: "sound"; readonly input: string; readonly shape: Shape }
  | { readonly kind: "shared"; readonly rack: string }
  /** A motion of another entity, copied: entities do not share nodes, so a motion touched onto another is its own. */
  | { readonly kind: "copy"; readonly use: Pick<BehaviourUse, "behaviour" | "in" | "knobs"> };

/** The library's motions the tray offers, in its order: `follows` and `ramp` are building blocks, not motions. */
export const MOTIONS = ["breathes", "tremble", "pulse", "swell", "swing", "tint"] as const;

/** The private input one sound gives a word on, so a link can hear that sound alone. */
export const soundInput = (id: string, word: string) => `${word} of sound ${id}`;

/** The scene inputs a motion is played by when nothing was picked before it. */
export interface Defaults {
  /** The scene's first moment (a beat) and first span (a hold). */
  readonly moment?: string;
  readonly span?: string;
}

/** How far a motion moves a property at first: a share of its rest (a length) or of its range. */
const SHARE: Readonly<Record<string, number>> = { breathes: 0.08, tremble: 0.05, pulse: 0.3, swell: 0.5, follows: 0.5, swing: 1, tint: 1 };

/** A behaviour's expression, its inputs and its knobs, for a driver on `component`; undefined where it cannot be played. */
export function useOf(driver: Driver, defaults: Defaults): Pick<BehaviourUse, "behaviour" | "in" | "knobs"> | undefined {
  if (driver.kind === "shared") return undefined;
  if (driver.kind === "copy") return driver.use;
  if (driver.kind === "input" || driver.kind === "sound") {
    if (driver.shape === "moment") return { behaviour: "pulse", in: { beat: driver.input } };
    if (driver.shape === "span") return { behaviour: "swell", in: { hold: driver.input } };
    return { behaviour: "follows", in: { value: driver.input } };
  }
  const by = driver.by;
  switch (driver.motion) {
    case "breathes":
      return { behaviour: "breathes" };
    case "tremble":
      return { behaviour: "tremble", in: { by: by ?? 1 } };
    case "pulse":
    case "swing":
      return by ?? defaults.moment ? { behaviour: driver.motion, in: { beat: (by ?? defaults.moment)! } } : undefined;
    case "swell":
      return by ?? defaults.span ? { behaviour: "swell", in: { hold: (by ?? defaults.span)! } } : undefined;
    case "tint":
      // Tinted while what plays it is past its middle: the input picked first, or a hold.
      return by ?? defaults.span ? { behaviour: "tint", in: { value: (by ?? defaults.span)! }, knobs: { line: 0.5 } } : undefined;
    default:
      return { behaviour: driver.motion };
  }
}

/** Where a pulse and the rest act on a kind first: its size, or what stands for it. */
const PRIMARY: Readonly<Record<string, string>> = { disc: "radius", polygon: "radius", ring: "radius", line: "length", glow: "strength", voice: "level" };
/** Where a tremble acts instead. */
const SHAKEN: Readonly<Record<string, string>> = { line: "width", glow: "spread" };
const COLOURED = new Set(["swing", "tint"]);

/**
 * What a motion moves on a whole shape (docs/mockups/links.html, "What a
 * touch on a whole shape moves"): its size, or for a glow its brightness; a
 * tremble shakes a line's width and a glow's spread; swing and tint, its
 * colour. Breathing also lifts the brightness of a glow hung on it. `knobs`
 * are the entity's, by component; `children` the components hung on it.
 */
export function usualProperties(behaviour: string, component: string, kind: string, knobs: readonly Knob[], children: readonly { component: string; kind: string }[]): Knob[] {
  const own = knobs.filter((knob) => knob.component === component);
  if (COLOURED.has(behaviour)) {
    const colour = own.find((knob) => knob.type === "colour");
    if (colour !== undefined) return [colour];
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

/** The moves that make a motion move `knob` at its starting amount. */
export function movesOn(behaviour: string, knob: Knob): BehaviourMove[] {
  if (knob.channels !== undefined) {
    const h = knob.rests![2]!;
    if (behaviour === "swing") return [{ to: knob.channels[2]! }];
    // Toward red (#ff0000), the short way round the hue.
    const red = { l: 0.628, c: 0.258, h: 29.23 };
    const hue = h - red.h > 180 ? red.h + 360 : red.h - h > 180 ? red.h - 360 : red.h;
    return [{ to: knob.channels[0]!, blend: "mix", toward: red.l }, { to: knob.channels[1]!, blend: "mix", toward: red.c }, { to: knob.channels[2]!, blend: "mix", toward: +hue.toFixed(2) }];
  }
  return [{ to: knob.property, scale: startingAmount(behaviour, knob) }];
}

/** A link's starting amount on `knob`: a share of its rest if it is a length that has one, else of its range. */
export function startingAmount(behaviour: string, knob: Knob): number {
  const share = SHARE[behaviour] ?? 0.25;
  const base = knob.type === "length" && knob.rest > 0 ? knob.rest : knob.min !== undefined && knob.max !== undefined ? knob.max - knob.min : 1;
  const amount = share * base;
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

/** `definition` with `rack` no longer moving `knob`; with no move left, the rack goes, and stops running. */
export function unlink(definition: EntityDefinition, racks: readonly string[], rack: string, knob: Knob): { definition: EntityDefinition; racks: readonly string[] } {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return { definition, racks };
  const keys = keysOf(knob);
  const moves = use.moves.filter((move) => !keys.includes(move.to));
  const all = { ...definition.racks };
  if (moves.length > 0) return { definition: { ...definition, racks: { ...all, [rack]: { ...use, moves } } }, racks };
  delete all[rack];
  return { definition: { ...definition, racks: all }, racks: racks.filter((r) => r !== rack) };
}

/** What a link's amount slider spans: either way of zero, out to twice the rest of a length, or its range. */
export function amountSpan(knob: Knob, amount: number): number {
  const base = knob.type === "length" && knob.rest > 0 ? knob.rest : knob.min !== undefined && knob.max !== undefined ? knob.max - knob.min : 1;
  return Math.max(base, Math.abs(amount) * 1.5);
}
