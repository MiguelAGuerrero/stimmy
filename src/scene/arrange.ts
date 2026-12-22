// Arrangements: a fixed count of copies of what an arrangement holds, each
// copy placed by a chain of steps that are formulas over its numbers
// (docs/components-plan.md). Everything with a name (ring, spiral, face out, a
// form's presets, compositions such as Sunflower) is a library entry written
// in the same data: `LibraryEntry`, kept in the registry's `entries`.
//
// A copy's numbers, which every formula inside it may read:
//
//   i       its index, from 0          n       the count
//   t       i / n, a share of a turn   u       i / (n − 1), 0 to 1 with both ends
//   depth   how deeply it is nested    hash    a scatter of i, 0 up to 1
//   parent.i, parent.t, …              the numbers of the copy it is in
//
// A step sets values: `x`, `y`, `angle` (degrees, clockwise) and `scale` place
// the copy in its parent copy's frame, turned and scaled with it, as nested
// components are (`layout`); any other value is handed down to what the copy
// holds, and a shape takes a value whose name is one of its properties
// ("fill.h", "radius") as that property's rest. Its own `properties` are
// formulas too, and win.
//
// Counts are fixed: a count is worked out once, when the definition is
// expanded, and every formula here gives a constant. What an arrangement makes
// is plain components (`made` names the arrangement), so the engine, the
// renderer and the lanes need nothing new. An arrangement may nest in one of
// the entity's own components (`parent`), so moving or turning that moves
// all of it.
//
// A stack (docs/stack-plan.md): a step may be switched off (`off`), and may
// act only where its `where` (a formula, or a use of a select entry) is not 0
// for the copy. A move step makes a value move while the scene runs rather
// than setting it once: its fields are formulas worked out here, and what
// runs is primitive nodes linked into the copy's properties (`moveNodes`),
// named "~<arrangement>/…" so an expansion can drop and make them afresh. A
// copy whose place moves gets an unseen pivot component, what it holds
// nested in it.

import type { Link, Node, Shape } from "../core/index.ts";
import { evaluate, FUNCTIONS, hash, type Formula, type Scope } from "./formula.ts";
import type { ComponentUse, Registry } from "./entity.ts";

/** A knob of a library entry: its default and range, and whether it is a whole number (a count). */
export interface KnobSpec {
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly whole?: boolean;
  readonly label?: string;
  readonly about?: string;
}

/** What any step in a chain may carry: switched off, or acting only on the copies its `where` selects. */
export interface StepOptions {
  /** Kept in the chain but skipped. */
  readonly off?: boolean;
  /** The copies it acts on: those for which this is not 0, a formula or a select entry's use. All if absent. */
  readonly where?: Formula | EntryUse;
}

/** A step: values set in order, each formula reading those before it; `let` values are the step's own, handed on to nothing. */
export interface SetStep extends StepOptions {
  readonly let?: Readonly<Record<string, Formula>>;
  readonly set: Readonly<Record<string, Formula>>;
}

/** A library entry used: its name, and the knobs it changes, as formulas read where it is used. */
export interface EntryUse extends StepOptions {
  readonly use: string;
  readonly knobs?: Readonly<Record<string, Formula>>;
  /** Held by a path's copies, a shape's groups: what some copies change over it (docs/mockups/fill-groups.html). */
  readonly over?: readonly Override[];
}

/**
 * A group over a held shape (docs/mockups/fill-groups.html), as CSS's rules
 * over an element: the copies whose `where` holds (a select entry's use, or a
 * formula of the copy's numbers, not 0) take the properties it `set`s, in
 * place of the shape's own; later groups over earlier ones. Properties are
 * the shape's own (its kind's) and its place's (angle, scale), as numbers or
 * formulas of the copy.
 */
export interface Override {
  readonly name: string;
  readonly where: Formula | EntryUse;
  readonly set: Readonly<Record<string, Formula>>;
  /**
   * Its `where` a weight, a formula from 0 to 1 (held to it), not in or out
   * (Blender's vertex weights): each copy takes what it sets by that much,
   * mixed from what it had (docs/mockups/fill-groups.html, 3).
   */
  readonly weighted?: boolean;
  /** What the copies it picks hold instead of the shape (a weighted group swaps from a weight of a half); what it sets applies to that. */
  readonly holds?: Made;
  /** Kept but not applied. */
  readonly off?: boolean;
}

/**
 * How a value moves while the scene runs, each field a formula of the copy:
 * `wave` sways it `amount` either side of where it is, a cycle every
 * `period` seconds, `phase` (a share of a cycle) on; `turn` adds `amount`
 * every second. A scale is multiplied (an amount of 0.1 is ±10%); any
 * other value is added to.
 */
export interface MoveSpec {
  readonly by?: "wave" | "turn";
  readonly amount: Formula;
  readonly period?: Formula;
  readonly phase?: Formula;
  readonly shape?: Shape;
}

/** A step that makes values move: a move for each, by name ("angle", "scale", "fill.h" …). */
export interface MoveStep extends StepOptions {
  readonly let?: Readonly<Record<string, Formula>>;
  readonly move: Readonly<Record<string, MoveSpec>>;
}

export type Step = SetStep | EntryUse | MoveStep;

/** What a select entry makes: the formula a step's `where` reads, with the entry's knobs. */
export interface SelectMade {
  readonly where: Formula;
}

/** A shape made: a component kind, and any of its properties as formulas. */
export interface ShapeMade {
  readonly kind: string;
  readonly properties?: Readonly<Record<string, Formula>>;
  readonly layer?: number;
  /** Held by a path's copies: what some copies change over it (`Override`). */
  readonly over?: readonly Override[];
}

/** `count` copies, each placed by `steps`, each holding `each`. */
export interface Arrangement {
  readonly count: Formula;
  readonly steps?: readonly Step[];
  readonly each: Readonly<Record<string, Made>>;
}

/** What a copy holds: a shape, an arrangement, or an entry that makes one. */
export type Made = ShapeMade | Arrangement | EntryUse;

/** An entity's arrangement: an arrangement or an entry's use, placed in its frame or nested in one of its components. */
export type ArrangementRoot = (Arrangement | EntryUse) & {
  /** One of the entity's own components it is nested in: moved, turned and scaled with it. */
  readonly parent?: string;
  /** Its path's place, turn and scale, and how far along it the copies sit (docs/path-plan.md). */
  readonly path?: PathSettings;
  /** The draw layer of what it makes, unless a shape says its own. */
  readonly layer?: number;
};

/**
 * An arrangement's path as a thing of its own (docs/path-plan.md): where it
 * sits, turned and scaled, in the frame of the arrangement's parent, and
 * `along`, a share of the path (0 to 1) every copy is moved on by, its count
 * kept: a copy at `u` sits where `u + along` was.
 */
export interface PathSettings {
  readonly x?: number;
  readonly y?: number;
  readonly angle?: number;
  readonly scale?: number;
  readonly along?: number;
}

/** The unseen component an arrangement's copies are nested in: its path. */
export const PATH = "path";
export const pathName = (arrangement: string): string => `${arrangement} (path)`;

/** How the library files an entry, by what it makes: a step (place, turn, vary), a shape, or a whole composition. */
export type EntryGroup = "place" | "turn" | "vary" | "motion" | "select" | "shape" | "composition";

/** A library entry: a name's meaning, as data (docs/components-plan.md, "The library"). */
export interface LibraryEntry {
  readonly about: string;
  readonly label?: string;
  readonly group: EntryGroup;
  readonly knobs?: Readonly<Record<string, KnobSpec>>;
  readonly makes: Step | Made | SelectMade;
  /** False for a layout whose copies do not follow one another along a path (a sunflower's seeds): no guide is drawn for it. */
  readonly guide?: false;
}

/** The most components one entity's arrangements may make: the bench's largest measured scene (docs/performance-plan.md). */
export const ARRANGEMENT_BUDGET = 2000;

/** The numbers every copy has; a step may not set them. */
export const COPY_NUMBERS = ["i", "n", "t", "u", "depth", "hash"] as const;

const FRAME = ["x", "y", "angle", "scale"] as const;

type Any = Step | Made | SelectMade;
export const isEntryUse = (made: Any): made is EntryUse => "use" in made;
export const isArrangement = (made: Any): made is Arrangement => "count" in made;
export const isShapeMade = (made: Any): made is ShapeMade => "kind" in made;
export const isSetStep = (made: Any): made is SetStep => "set" in made;
export const isMoveStep = (made: Any): made is MoveStep => "move" in made;
export const isSelectMade = (made: Any): made is SelectMade => "where" in made && !("set" in made) && !("move" in made) && !("use" in made);
/** Whether an entry's `makes` is a step (set, move, or another step entry's use), as a chain holds. */
const makesStep = (made: Any): made is Step => isSetStep(made) || isMoveStep(made);

/** The component kind of an unseen pivot: what a copy whose place moves holds is nested in it (src/library/components.ts). */
export const PIVOT = "pivot";

interface Frame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
}

/**
 * What formulas read where they are: values handed down (a copy's x, y,
 * angle ... as set so far), the knobs of the entry they are in, which win
 * over a value of the same name (spiral's `angle` is its knob, not the copy's
 * turn), its own lets, and the copy's numbers (which win over all).
 */
interface Env {
  readonly numbers: Scope;
  readonly knobs: Scope;
  readonly values: Record<string, number>;
}

const scopeOf = (env: Env, extra: Scope = {}): Scope => ({ ...env.values, ...env.knobs, ...extra, ...env.numbers });

/** The registry's entry `name`, or a refusal naming it. */
export function entryOf(name: string, registry: Registry): LibraryEntry {
  const entries = registry.entries ?? {};
  if (!Object.hasOwn(entries, name)) throw new Error(`no library entry is called "${name}"`);
  return entries[name]!;
}

/** An entry's knobs as a use gives them: each the use's formula (read in `scope`) or its default, rounded if whole, kept within its range. */
export function knobValues(name: string, entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, scope: Scope, functions: Functions = FUNCTIONS): Record<string, number> {
  const knobs = entry.knobs ?? {};
  for (const key of Object.keys(given ?? {})) if (!Object.hasOwn(knobs, key)) throw new Error(`the entry "${name}" has no knob "${key}"`);
  const out: Record<string, number> = {};
  for (const [key, spec] of Object.entries(knobs)) {
    let value = given !== undefined && Object.hasOwn(given, key) ? evaluate(given[key]!, scope, functions) : spec.default;
    if (spec.whole) value = Math.round(value);
    out[key] = Math.min(spec.max, Math.max(spec.min, value));
  }
  return out;
}

/** A frame placed by `local` inside `outer`: moved and turned with it, its scale multiplied (as `layout` nests components). */
function compose(outer: Frame, local: Frame): Frame {
  const turn = (outer.angle * Math.PI) / 180;
  const [cos, sin] = outer.angle === 0 ? [1, 0] : [Math.cos(turn), Math.sin(turn)];
  const dx = local.x * outer.scale;
  const dy = local.y * outer.scale;
  return { x: outer.x + dx * cos - dy * sin, y: outer.y + dx * sin + dy * cos, angle: outer.angle + local.angle, scale: outer.scale * local.scale };
}

/** A move worked out for one copy: numbers, not formulas. */
interface Move {
  readonly by: "wave" | "turn";
  readonly amount: number;
  readonly period: number;
  readonly phase: number;
  readonly shape: Shape;
}

/** Where a copy is: its frame, within the component `anchor` (the arrangement's parent if absent). */
interface Anchored {
  readonly frame: Frame;
  readonly anchor: string | undefined;
}

interface Making {
  readonly registry: Registry;
  readonly root: string;
  /** The top arrangement's copies moved on along its path, in copies (`along` × count, worked out with the count). */
  readonly along?: number;
  readonly use: ArrangementRoot;
  readonly out: Record<string, ComponentUse>;
  readonly nodes: Record<string, Node>;
  readonly links: Link[];
  /** The move nodes made so far, by what they compute, so copies that move alike share them. */
  readonly shared: Map<string, string>;
  /** How many entries deep the expansion is, to refuse an entry that uses itself. */
  uses: number;
  /** The functions formulas call: the library's, or for a guide, with `hash` held steady. */
  readonly functions: Functions;
}

/** The functions a formula may call, by name. */
type Functions = Readonly<Record<string, { readonly fn: (...a: number[]) => number }>>;

/** A copy's values and the moves its steps asked for, by value name. */
interface Doing {
  readonly values: Record<string, number>;
  readonly moves: Record<string, Move[]>;
}

/** Whether a step acts on this copy: not switched off, and its `where` (if any) not 0. */
function acts(step: Step, env: Env, making: Making): boolean {
  if (step.off === true) return false;
  return step.where === undefined || picks(step.where, env, making);
}

/** Whether a `where` (a select entry's use or a formula) holds for this copy. */
function picks(where: Formula | EntryUse, env: Env, making: Making): boolean {
  if (typeof where === "object") {
    const entry = entryOf(where.use, making.registry);
    if (!isSelectMade(entry.makes)) throw new Error(`"${where.use}" is not a selector: use one of the library's select entries in "where"`);
    return evaluate(entry.makes.where, scopeOf({ numbers: env.numbers, knobs: knobValues(where.use, entry, where.knobs, scopeOf(env), making.functions), values: env.values }), making.functions) !== 0;
  }
  return evaluate(where, scopeOf(env), making.functions) !== 0;
}

/** Run one step on a copy's values. */
function runStep(step: Step, env: Env, doing: Doing, making: Making): void {
  if (!acts(step, env, making)) return;
  if (isEntryUse(step)) {
    const entry = entryOf(step.use, making.registry);
    if (!makesStep(entry.makes) && !isEntryUse(entry.makes)) throw new Error(`"${step.use}" makes ${isSelectMade(entry.makes) ? "a selector" : `a ${isShapeMade(entry.makes) ? "shape" : "composition"}`}, not a step: ${isSelectMade(entry.makes) ? "use it in a step's \"where\"" : "hold it in \"each\""}`);
    if (++making.uses > 64) throw new Error(`the entry "${step.use}" uses entries 64 deep: it may use itself`);
    runStep(entry.makes as Step, { numbers: env.numbers, knobs: knobValues(step.use, entry, step.knobs, scopeOf(env), making.functions), values: env.values }, doing, making);
    making.uses--;
    return;
  }
  const own: Record<string, number> = {};
  for (const [name, formula] of Object.entries(step.let ?? {})) own[name] = evaluate(formula, scopeOf(env, own), making.functions);
  const taken = (name: string) => {
    if ((COPY_NUMBERS as readonly string[]).includes(name) || name.startsWith("parent.")) throw new Error(`a step ${isMoveStep(step) ? "moves" : "sets"} "${name}", one of a copy's own numbers`);
  };
  if (isMoveStep(step)) {
    for (const [name, spec] of Object.entries(step.move)) {
      taken(name);
      const scope = scopeOf(env, own);
      const by = spec.by ?? "wave";
      const period = spec.period === undefined ? 1 : evaluate(spec.period, scope);
      if (by === "wave" && !(period > 0)) throw new Error(`a move of "${name}" has a period of ${period}: it must be more than 0 seconds`);
      const move: Move = { by, amount: evaluate(spec.amount, scope), period, phase: spec.phase === undefined ? 0 : evaluate(spec.phase, scope), shape: spec.shape ?? "sine" };
      (doing.moves[name] ??= []).push(move);
    }
    return;
  }
  for (const [name, formula] of Object.entries(step.set)) {
    taken(name);
    env.values[name] = evaluate(formula, scopeOf(env, own), making.functions);
  }
}

/** The node a move's value comes from, made once and shared by every copy that moves alike. */
function moveNode(move: Move, making: Making): string {
  const prefix = `~${making.root}/`;
  const clock = `${prefix}clock`;
  if (!Object.hasOwn(making.nodes, clock)) making.nodes[clock] = { op: "age", reset: 0 };
  const key = move.by === "turn" ? `turn ${move.amount}` : `wave ${move.period} ${move.phase} ${move.shape}`;
  let id = making.shared.get(key);
  if (id !== undefined) return id;
  id = `${prefix}${making.shared.size}`;
  making.shared.set(key, id);
  if (move.by === "turn") making.nodes[id] = { op: "multiply", a: clock, b: move.amount };
  else {
    // Cycles so far, shifted by the phase, as a wave from −1 to 1.
    making.nodes[`${id}.cycles`] = { op: "multiply", a: clock, b: 1 / move.period };
    making.nodes[`${id}.at`] = { op: "add", a: `${id}.cycles`, b: move.phase };
    making.nodes[`${id}.wave`] = { op: "wave", x: `${id}.at`, shape: move.shape };
    making.nodes[id] = { op: "mix", a: -1, b: 1, t: `${id}.wave` };
  }
  return id;
}

/** Links that make the component `component`'s property `property` move as `moves` ask, each amount times `factor`. */
function moveLinks(component: string, property: string, moves: readonly Move[], making: Making, factor = 1): void {
  if (factor === 0) return;
  for (const move of moves) {
    if (move.amount === 0) continue;
    const from = moveNode(move, making);
    making.links.push({ from, to: `${component}.${property}`, scale: (move.by === "turn" ? 1 : move.amount) * factor, ...(property === "scale" ? { blend: "multiply" as const } : {}) });
  }
}

/**
 * A copy's place moving, handed to the one shape it holds (at its middle)
 * rather than to a pivot: the moves, and the frame the copy is placed in,
 * whose turn and scale say which way a move of x or y goes.
 */
interface FrameMoves {
  readonly moves: Readonly<Record<string, readonly Move[]>>;
  readonly outer: Frame;
}

/** Whether what a copy holds is one shape at its middle, so its place's moves can be the shape's own. */
function loneShape(each: Readonly<Record<string, Made>>, registry: Registry): boolean {
  const held = Object.values(each);
  if (held.length !== 1) return false;
  let made = held[0]!;
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entries = registry.entries ?? {};
    if (!Object.hasOwn(entries, made.use)) return false;
    made = entries[made.use]!.makes as Made;
  }
  return isShapeMade(made) && made.properties?.x === undefined && made.properties?.y === undefined;
}

/** Make `made`, named `name`, at `at`: shapes become components, arrangements their copies. */
function make(made: Made, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, depth: number, making: Making, frameMoves?: FrameMoves, over: Overridden = { layers: {} }): void {
  // A held shape's groups: what this copy takes over it, worked out here, where its numbers are its holder's copy.
  const groups = (made as EntryUse | ShapeMade).over;
  if (groups !== undefined && groups.length > 0 && !isArrangement(made)) {
    over = overridden(groups, env, making, over);
    // Some copies hold another shape instead: that, with what the groups set.
    if (over.holds !== undefined) {
      const { holds, ...rest } = over;
      return make(holds, name, at, env, moves, depth, making, frameMoves, rest);
    }
  }
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, making.registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) throw new Error(`"${made.use}" makes a ${isSelectMade(entry.makes) ? "selector" : "step"}, not a shape or a composition: use it in "steps"`);
    if (++making.uses > 64) throw new Error(`the entry "${made.use}" uses entries 64 deep: it may use itself`);
    make(entry.makes as Made, name, at, { numbers: env.numbers, knobs: knobValues(made.use, entry, made.knobs, scopeOf(env)), values: env.values }, moves, depth, making, frameMoves, over);
    making.uses--;
    return;
  }
  if (isShapeMade(made)) return shape(made, name, at, env, moves, making, frameMoves, over);
  const counted = evaluate(made.count, scopeOf(env));
  const count = Math.round(counted);
  if (!(count >= 1)) throw new Error(`the arrangement "${name}" is made ${counted} times: it must come out 1 or more`);
  if (Object.keys(making.out).length + count > ARRANGEMENT_BUDGET) throw new Error(`the arrangement "${making.root}" makes more than ${ARRANGEMENT_BUDGET} components`);
  const parent = Object.fromEntries(Object.entries(env.numbers).map(([key, value]) => [`parent.${key}`, value]));
  // The top arrangement's copies, moved on along its path: each placed where the copy `along` of the way on was, wrapping round.
  const along = depth === 0 && making.along !== undefined && making.along !== 0 ? making.along * count : 0;
  for (let i = 0; i < count; i++) {
    const at_ = along === 0 ? i : (((i + along) % count) + count) % count;
    const numbers = { ...parent, i: at_, n: count, t: at_ / count, u: count > 1 ? at_ / (count - 1) : 0, depth, hash: hash(i + depth * 7919 + (env.numbers.i ?? 0) * 104729) };
    const values: Record<string, number> = { ...env.values, x: 0, y: 0, angle: 0, scale: 1 };
    const copyEnv = { numbers, knobs: env.knobs, values };
    const doing: Doing = { values, moves: Object.fromEntries(Object.entries(moves).map(([key, list]) => [key, [...list]])) };
    for (const step of made.steps ?? []) runStep(step, copyEnv, doing, making);
    const local = { x: values.x!, y: values.y!, angle: values.angle!, scale: values.scale! };
    const handed = Object.fromEntries(Object.entries(values).filter(([key]) => !(FRAME as readonly string[]).includes(key)));
    const handedMoves = Object.fromEntries(Object.entries(doing.moves).filter(([key]) => !(FRAME as readonly string[]).includes(key)));
    // A copy whose place moves is a pivot, what it holds nested in it, unless it holds one shape at its
    // middle, which takes the moves as its own; else what it holds is placed directly.
    let inner: Anchored;
    let handedFrame: FrameMoves | undefined;
    const placeMoves = FRAME.some((key) => (doing.moves[key] ?? []).some((move) => move.amount !== 0));
    if (placeMoves && loneShape(made.each, making.registry)) {
      inner = { frame: compose(at.frame, local), anchor: at.anchor };
      handedFrame = { moves: Object.fromEntries(FRAME.map((key) => [key, doing.moves[key] ?? []])), outer: at.frame };
    } else if (placeMoves) {
      const pivot = `${name} ${i + 1} (pivot)`;
      if (Object.hasOwn(making.out, pivot)) throw new Error(`the arrangement "${making.root}" makes "${pivot}" twice`);
      const placed = compose(at.frame, local);
      making.out[pivot] = { kind: PIVOT, properties: Object.fromEntries(FRAME.map((key) => [key, { rest: placed[key] }])), made: making.root, ...(at.anchor === undefined ? {} : { parent: at.anchor }) };
      for (const key of FRAME) moveLinks(pivot, key, doing.moves[key] ?? [], making);
      inner = { frame: { x: 0, y: 0, angle: 0, scale: 1 }, anchor: pivot };
    } else inner = { frame: compose(at.frame, local), anchor: at.anchor };
    for (const [child, held] of Object.entries(made.each)) {
      make(held, `${name} ${i + 1}${child === "" ? "" : ` ${child}`}`, inner, { numbers, knobs: env.knobs, values: handed }, handedMoves, depth + 1, making, handedFrame);
    }
  }
}

/** What a copy takes from a shape's groups: each group's values, in order, for the copies it picks. */
/** What groups give a copy: each property's values in order, each with the weight it is mixed in by, and a shape held instead. */
interface Overridden {
  readonly layers: Readonly<Record<string, readonly { readonly value: number; readonly weight: number }[]>>;
  readonly holds?: Made;
}

/** How much a group picks a copy: 0 or 1, or for a weighted group its weight, held from 0 to 1. */
function weightOf(group: Override, env: Env, making: Making): number {
  if (group.off === true) return 0;
  if (group.weighted !== true || typeof group.where === "object") return picks(group.where, env, making) ? 1 : 0;
  const w = evaluate(group.where, scopeOf(env), making.functions);
  return Number.isFinite(w) ? Math.min(1, Math.max(0, w)) : 0;
}

function overridden(groups: readonly Override[], env: Env, making: Making, before: Overridden): Overridden {
  const layers: Record<string, { value: number; weight: number }[]> = Object.fromEntries(Object.entries(before.layers).map(([key, list]) => [key, [...list]]));
  let holds = before.holds;
  for (const group of groups) {
    const weight = weightOf(group, env, making);
    if (weight <= 0) continue;
    if (group.holds !== undefined && weight >= 0.5) holds = group.holds;
    for (const [key, formula] of Object.entries(group.set)) (layers[key] ??= []).push({ value: evaluate(formula, scopeOf(env), making.functions), weight });
  }
  return holds === undefined ? { layers } : { layers, holds };
}

/** How much each of a shape's groups picks a copy, its numbers given (`slotsOf`'s copies): 0 to 1. */
export function groupWeights(groups: readonly Override[], scope: Scope, registry: Registry): number[] {
  const making: Making = { registry, root: "groups", use: { count: 1, each: {} } as unknown as ArrangementRoot, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions: FUNCTIONS };
  const env: Env = { numbers: scope, knobs: {}, values: {} };
  return groups.map((group) => {
    try {
      return weightOf(group, env, making);
    } catch {
      return 0;
    }
  });
}

/** Which of a shape's groups pick a copy, its numbers given (`heldCopies`): for the scene's rings and a copy's cascade. */
export function groupsPicking(groups: readonly Override[], scope: Scope, registry: Registry): boolean[] {
  return groupWeights(groups, scope, registry).map((w) => w > 0);
}

function shape(made: ShapeMade, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, making: Making, frameMoves?: FrameMoves, overIn: Overridden = { layers: {} }): void {
  const kinds = making.registry.components ?? {};
  if (!Object.hasOwn(kinds, made.kind)) throw new Error(`no component kind is called "${made.kind}"`);
  const kind = kinds[made.kind]!;
  if (Object.hasOwn(making.out, name)) throw new Error(`the arrangement "${making.root}" makes "${name}" twice`);
  const scope = scopeOf(env);
  // A group's values are the copy's own, over the shape's: each mixed in by its weight, from what it had.
  const over: Record<string, number> = {};
  for (const [key, layers] of Object.entries(overIn.layers)) {
    if (!Object.hasOwn(kind.properties, key) && !(FRAME as readonly string[]).includes(key)) throw new Error(`a group sets "${key}", which a ${made.kind} does not have`);
    const given = made.properties?.[key];
    let value = given !== undefined ? evaluate(given, scope) : Object.hasOwn(env.values, key) ? env.values[key]! : (kind.properties[key]?.rest ?? (key === "scale" ? 1 : 0));
    // An angle (a hue, a turn) mixed the short way round: 258 to 20 through 0, not through 140.
    const angle = kind.properties[key]?.type === "angle" || key === "angle";
    for (const layer of layers) {
      const by = angle ? ((((layer.value - value) % 360) + 540) % 360) - 180 : layer.value - value;
      value = layer.weight === 1 ? layer.value : value + by * layer.weight;
    }
    over[key] = value;
  }
  const own: Readonly<Record<string, Formula>> = { ...(made.properties ?? {}), ...over };
  const ownFrame = Object.fromEntries(FRAME.map((key) => [key, Object.hasOwn(own, key) ? evaluate(own[key]!, scope) : key === "scale" ? 1 : 0])) as unknown as Frame;
  const placed = compose(at.frame, ownFrame);
  const properties: Record<string, { rest: number }> = {};
  for (const property of Object.keys(kind.properties)) {
    if (Object.hasOwn(own, property)) properties[property] = { rest: evaluate(own[property]!, scope) };
    else if (Object.hasOwn(env.values, property)) properties[property] = { rest: env.values[property]! };
  }
  for (const key of Object.keys(own)) {
    if (!Object.hasOwn(kind.properties, key) && !(FRAME as readonly string[]).includes(key)) throw new Error(`a ${made.kind} has no property "${key}"`);
  }
  for (const key of FRAME) properties[key] = { rest: placed[key] };
  const layer = made.layer ?? making.use.layer;
  making.out[name] = {
    kind: made.kind,
    properties,
    made: making.root,
    ...(at.anchor === undefined ? {} : { parent: at.anchor }),
    ...(layer === undefined ? {} : { layer }),
  };
  // Moves handed down to it: those of its properties (a hue, a size); others are not its to take.
  for (const [property, list] of Object.entries(moves)) if (Object.hasOwn(kind.properties, property)) moveLinks(name, property, list, making);
  // Its copy's place moving: a turn and a scale its own; a move of x or y along the copy's frame's axes.
  if (frameMoves !== undefined) {
    const { moves: place, outer } = frameMoves;
    const turn = (outer.angle * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * outer.scale, Math.sin(turn) * outer.scale];
    moveLinks(name, "angle", place.angle ?? [], making);
    moveLinks(name, "scale", place.scale ?? [], making);
    moveLinks(name, "x", place.x ?? [], making, cos);
    moveLinks(name, "y", place.x ?? [], making, sin);
    moveLinks(name, "x", place.y ?? [], making, -sin);
    moveLinks(name, "y", place.y ?? [], making, cos);
  }
}

/** What an arrangement makes: its components, in order, and the nodes and links that move them. */
export interface Arranged {
  readonly components: Record<string, ComponentUse>;
  readonly nodes: Record<string, Node>;
  readonly links: readonly Link[];
}

/**
 * What an entity's arrangement `name` makes: components "<name> <n> <child>
 * ..." for each copy, down to its shapes (and a pivot for each copy whose
 * place moves), and the nodes and links its moves run on. Every formula is
 * worked out here, once; the components' place and properties are rests.
 */
export function arrangeAll(name: string, use: ArrangementRoot, registry: Registry): Arranged {
  const { parent, layer: _layer, path, ...made } = use;
  const making: Making = { registry, root: name, use, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions: FUNCTIONS, ...(path?.along === undefined ? {} : { along: path.along }) };
  // A group of copies has a path, an unseen component they are nested in (docs/path-plan.md): one shape alone has none.
  let anchor = parent;
  if (resolvesToArrangement(made as Made, registry)) {
    anchor = pathName(name);
    making.out[anchor] = {
      kind: PATH,
      properties: { x: { rest: path?.x ?? 0 }, y: { rest: path?.y ?? 0 }, angle: { rest: path?.angle ?? 0 }, scale: { rest: path?.scale ?? 1 } },
      made: name,
      ...(parent === undefined ? {} : { parent }),
    };
  }
  make(made as Made, name, { frame: { x: 0, y: 0, angle: 0, scale: 1 }, anchor }, { numbers: {}, knobs: {}, values: {} }, {}, 0, making);
  return { components: making.out, nodes: making.nodes, links: making.links };
}

/** Whether a made thing is, once its entry uses are followed, an arrangement (copies) rather than one shape. */
function resolvesToArrangement(made: Made, registry: Registry): boolean {
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entries = registry.entries ?? {};
    if (!Object.hasOwn(entries, made.use)) return false;
    made = entries[made.use]!.makes as Made;
  }
  return isArrangement(made);
}

/** The components an entity's arrangement `name` makes, by name, in order (`arrangeAll` without what moves them). */
export function arrange(name: string, use: ArrangementRoot, registry: Registry): Record<string, ComponentUse> {
  return arrangeAll(name, use, registry).components;
}

/** Whether a node of an entity was made by an arrangement's moves (and is made afresh with it). */
export const isMadeNode = (id: string): boolean => id.startsWith("~");

/** A point of a guide, in the arrangement's frame. */
export interface GuidePoint {
  readonly x: number;
  readonly y: number;
}

/** `hash` held at the middle: a guide shows a layout's path, not its scatter. */
const STEADY: Functions = { ...FUNCTIONS, hash: { fn: () => 0.5 } };

/** An arrangement root resolved: its entry uses followed down to the arrangement, with the knobs they gave; undefined for what is not one. */
function resolveArrangement(root: ArrangementRoot, registry: Registry, functions: Functions): { arrangement: Arrangement; knobs: Record<string, number>; count: number; making: Making } | undefined {
  const making: Making = { registry, root: "guide", use: root, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions };
  const { parent: _parent, layer: _layer, path: _path, ...rest } = root;
  let made = rest as Made;
  let knobs: Record<string, number> = {};
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entry = entryOf(made.use, registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) return undefined;
    knobs = knobValues(made.use, entry, made.knobs, scopeOf({ numbers: {}, knobs, values: {} }), functions);
    made = entry.makes as Made;
  }
  if (!isArrangement(made)) return undefined;
  const count = Math.round(evaluate(made.count, scopeOf({ numbers: {}, knobs, values: {} }), functions));
  return { arrangement: made, knobs, count, making };
}

/** A copy's numbers at index `at` (fractional between copies) of `count`, its `hash` given. */
const copyNumbers = (at: number, count: number, hashed: number) => ({ i: at, n: count, t: at / count, u: count > 1 ? at / (count - 1) : 0, depth: 0, hash: hashed });

/** An arrangement's layout as a function of a copy's index, its entry uses resolved; undefined for fewer than two copies or what is not an arrangement. */
function layoutPath(root: ArrangementRoot, registry: Registry, functions: Functions): { count: number; unguided: boolean; at: (index: number, hashed: number) => GuidePoint } | undefined {
  const resolved = resolveArrangement(root, registry, functions);
  if (resolved === undefined || !(resolved.count >= 2)) return undefined;
  const { arrangement, knobs, count, making } = resolved;
  const steps = (arrangement.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
  const unguided = steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.guide === false);
  const at = (index: number, hashed: number): GuidePoint => {
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: copyNumbers(index, count, hashed), knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const step of steps) runStep(step, env, doing, making);
    return { x: values.x!, y: values.y! };
  };
  return { count, unguided, at };
}

/**
 * Which of an arrangement's copies its step `index` acts on, one flag a copy
 * in order (docs/mockups/focus-edit.html, 3: the copies a step acts on, ringed):
 * none when it is switched off, else those its selector holds for, worked
 * out after the steps before it. Undefined for what is not an arrangement or
 * has no such step.
 */
export function copiesActedOn(root: ArrangementRoot, index: number, registry: Registry): boolean[] | undefined {
  const resolved = resolveArrangement(root, registry, FUNCTIONS);
  if (resolved === undefined) return undefined;
  const { arrangement, knobs, count, making } = resolved;
  const steps = arrangement.steps ?? [];
  const step = steps[index];
  if (step === undefined) return undefined;
  if (step.off === true) return Array.from({ length: count }, () => false);
  const along = (root.path?.along ?? 0) * count;
  return Array.from({ length: count }, (_, i) => {
    const at_ = along === 0 ? i : (((i + along) % count) + count) % count;
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: copyNumbers(at_, count, hash(i)), knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const before of steps.slice(0, index)) if (before.off !== true) runStep(before, env, doing, making);
    return acts(step, env, making);
  });
}

/**
 * Where each copy of an arrangement sits, at rest (moves left out), in the
 * arrangement's frame: the points its guide passes through, marked on it.
 * Worked out as the copies are, `hash` and all, so a jittered copy's mark is
 * where it is, off the path by its jitter.
 */
export function copyCentres(root: ArrangementRoot, registry: Registry): GuidePoint[] {
  const path = layoutPath(root, registry, FUNCTIONS);
  if (path === undefined) return [];
  const along = (root.path?.along ?? 0) * path.count;
  return Array.from({ length: path.count }, (_, i) => path.at(along === 0 ? i : (((i + along) % path.count) + path.count) % path.count, hash(i)));
}

/** A copy as a thumbnail draws it: where it sits, its turn and size, and what else the steps set (a hue, a fade). */
export interface CopyLook {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
  readonly values: Readonly<Record<string, number>>;
}

/**
 * Each copy of an arrangement as it is after its first `upto` steps, at rest
 * (moves left out, steps switched off skipped): what a step's thumbnail in
 * the stack draws (docs/mockups/group-scoped.html, A), the group after it.
 * Empty for what is not an arrangement; at most `ARRANGEMENT_BUDGET` copies.
 */
export function copiesAfter(root: ArrangementRoot, upto: number, registry: Registry): CopyLook[] {
  const resolved = resolveArrangement(root, registry, FUNCTIONS);
  if (resolved === undefined || !(resolved.count >= 1)) return [];
  const { arrangement, knobs, making } = resolved;
  const count = Math.min(resolved.count, ARRANGEMENT_BUDGET);
  const steps = (arrangement.steps ?? []).slice(0, upto).filter((step) => step.off !== true && !isMoveStep(step));
  return Array.from({ length: count }, (_, i) => {
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: copyNumbers(i, resolved.count, hash(i)), knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const step of steps) runStep(step, env, doing, making);
    return { x: values.x!, y: values.y!, angle: values.angle!, scale: values.scale!, values };
  });
}

/**
 * The path an arrangement's layout traces (docs/stack-plan.md, "Guides"): its
 * steps run for a copy index that moves smoothly from the first copy to the
 * last, `samples` points between each two, so a spiral shows as the spiral its
 * copies sit on. The copy's numbers follow the index (t, u); `hash` and its
 * scatter are held steady, so jitter shows the path under it and scatter none;
 * moves and steps switched off are left out. The path breaks where it jumps
 * (a grid's next row). Lines of fewer than two points, or none long enough
 * to see, are left out: a lone shape, or a group of one, has no guide.
 */
export function guideOf(root: ArrangementRoot, registry: Registry, samples = 16): GuidePoint[][] {
  const path = layoutPath(root, registry, STEADY);
  if (path === undefined || path.unguided) return [];
  return linesThrough((index) => path.at(index, 0.5), path.count, samples);
}

/** The lines a layout traces through its copies `at(0)` to `at(count - 1)`, sampled between them, closed when it comes back round, broken where it jumps. */
function linesThrough(at: (index: number) => GuidePoint, count: number, samples: number): GuidePoint[][] {
  const per = Math.max(2, Math.min(samples, Math.floor(4000 / count)));
  const points: GuidePoint[] = [];
  for (let k = 0; k <= (count - 1) * per; k++) points.push(at(k / per));
  // How far apart whole copies are, on average: a step between samples much longer than its share is a jump.
  let spread = 0;
  for (let i = per; i < points.length; i += per) spread += Math.hypot(points[i]!.x - points[i - per]!.x, points[i]!.y - points[i - per]!.y);
  spread /= count - 1;
  const jump = Math.max(spread * 0.6, 4);
  // A path that comes back to its start (a ring) is closed: one more copy's way round.
  const next = at(count);
  if (Math.hypot(next.x - points[0]!.x, next.y - points[0]!.y) < Math.max(spread * 0.05, 0.5)) {
    for (let k = (count - 1) * per + 1; k <= count * per; k++) points.push(at(k / per));
  }
  const lines: GuidePoint[][] = [];
  let line: GuidePoint[] = [];
  for (const point of points) {
    const last = line[line.length - 1];
    if (last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) > jump) {
      lines.push(line);
      line = [];
    }
    line.push(point);
  }
  lines.push(line);
  const length = (l: GuidePoint[]) => l.reduce((sum, p, k) => (k === 0 ? 0 : sum + Math.hypot(p.x - l[k - 1]!.x, p.y - l[k - 1]!.y)), 0);
  return lines.filter((l) => l.length >= 2 && length(l) >= 2);
}

/** Where nothing is held yet, and the paths inside a group: what Edit draws for nested and empty paths. */
export interface Slots {
  /** With `at`: each copy of that path, by the numbers in its name (1 on, outer first), and the numbers what it holds is made with. */
  readonly copies?: { readonly chain: readonly number[]; readonly scope: Scope }[];
  /** Each copy of an empty path (an arrangement holding nothing), at any depth, at rest, in the group's frame. */
  readonly slots: GuidePoint[];
  /** The guides of the paths nested in the group's copies (a ring of spirals: each spiral's), in the group's frame. */
  readonly lines: GuidePoint[][];
}

/**
 * A group's empty slots and nested guides (docs/path-plan.md, "Filling a
 * path"): its copies worked out as `arrangeAll` places them, moves left out,
 * down through what each holds. A copy of an arrangement holding nothing is a
 * slot, where a shape or another path can go; an arrangement inside a copy
 * draws its own guide there, so a ring of spirals shows each spiral. With
 * `at` (the names down to a nested path, `[]` the group), the slots are
 * that path's copies instead, whatever they hold: where a fill there goes.
 */
export function slotsOf(root: ArrangementRoot, registry: Registry, at?: readonly string[]): Slots {
  const { parent: _parent, layer: _layer, path, ...made } = root;
  const out: Slots = { slots: [], lines: [], ...(at === undefined ? {} : { copies: [] }) };
  const making = (functions: Functions): Making => ({ registry, root: "slots", use: root, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions });
  const placing = making(FUNCTIONS);
  const steady = making(STEADY);
  let visited = 0;
  const here = (keys: readonly string[]) => at !== undefined && keys.length === at.length && keys.every((key, k) => key === at[k]);
  const walk = (held: Made, frame: Frame, env: Env, depth: number, keys: readonly string[], chain: readonly number[] = []): void => {
    for (let k = 0; k < 64 && isEntryUse(held); k++) {
      const entries = registry.entries ?? {};
      if (!Object.hasOwn(entries, held.use)) return;
      const entry = entries[held.use]!;
      if (makesStep(entry.makes) || isSelectMade(entry.makes)) return;
      env = { numbers: env.numbers, knobs: knobValues(held.use, entry, held.knobs, scopeOf(env)), values: env.values };
      held = entry.makes as Made;
    }
    if (!isArrangement(held)) return;
    const count = Math.round(evaluate(held.count, scopeOf(env)));
    if (!(count >= 1) || (visited += count) > ARRANGEMENT_BUDGET) return;
    const arrangement = held;
    const steps = (arrangement.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
    const parentNumbers = Object.fromEntries(Object.entries(env.numbers).map(([key, value]) => [`parent.${key}`, value]));
    const along = depth === 0 && path?.along !== undefined && path.along !== 0 ? path.along * count : 0;
    const local = (at_: number, hashed: number, by: Making): { frame: Frame; env: Env } => {
      const numbers = { ...parentNumbers, i: at_, n: count, t: at_ / count, u: count > 1 ? at_ / (count - 1) : 0, depth, hash: hashed };
      const values: Record<string, number> = { ...env.values, x: 0, y: 0, angle: 0, scale: 1 };
      const copyEnv = { numbers, knobs: env.knobs, values };
      for (const step of steps) runStep(step, copyEnv, { values, moves: {} }, by);
      const placed = compose(frame, { x: values.x!, y: values.y!, angle: values.angle!, scale: values.scale! });
      const handed = Object.fromEntries(Object.entries(values).filter(([key]) => !(FRAME as readonly string[]).includes(key)));
      return { frame: placed, env: { numbers, knobs: env.knobs, values: handed } };
    };
    const empty = Object.keys(arrangement.each).length === 0;
    for (let i = 0; i < count; i++) {
      const at_ = along === 0 ? i : (((i + along) % count) + count) % count;
      const copy = local(at_, hash(i + depth * 7919 + (env.numbers.i ?? 0) * 104729), placing);
      if (at === undefined ? empty : here(keys)) {
        out.slots.push({ x: copy.frame.x, y: copy.frame.y });
        out.copies?.push({ chain: [...chain, i + 1], scope: scopeOf(copy.env) });
      }
      for (const [key, child] of Object.entries(arrangement.each)) walk(child, copy.frame, copy.env, depth + 1, [...keys, key], [...chain, i + 1]);
    }
    // A nested path's guide, where this copy put it; the top one is the group's own guide.
    if (depth > 0 && count >= 2 && !steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.guide === false)) {
      out.lines.push(...linesThrough((index) => local(index, 0.5, steady).frame, count, 8));
    }
  };
  try {
    walk(made as Made, { x: 0, y: 0, angle: 0, scale: 1 }, { numbers: {}, knobs: {}, values: {} }, 0, []);
  } catch {
    // A group that does not make (its own refusal is shown where it is edited) has no slots.
  }
  return out;
}
