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
import { compileFormula, CONSTANTS, evaluate, FUNCTIONS, hash, parseFormula, type Compiled, type Expr, type Formula, type Scope } from "./formula.ts";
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
  readonly x: Sym;
  readonly y: Sym;
  readonly angle: Sym;
  readonly scale: Sym;
}

/**
 * A value while a table is made (docs/copies-plan.md): a number, or a live
 * cell of the table's program, when it is worked out from a linked knob.
 * Everything but a table's making sees numbers only.
 */
type Sym = number | Live;

/** A cell of a table's program: its value as made, and the knobs (by property key) it is worked out from. */
interface Live {
  readonly cell: number;
  readonly value: number;
  readonly from: ReadonlySet<string>;
}

const isCell = (value: Sym | undefined): value is Live => typeof value === "object";
const valueOf = (value: Sym): number => (typeof value === "number" ? value : value.value);

type SymScope = Readonly<Record<string, Sym>>;

/** Thrown when a live value reaches what must be a number when the scene is built: a count, a selector, a move, a whole knob. */
class Structural extends Error {
  readonly knobs: ReadonlySet<string>;
  constructor(knobs: ReadonlySet<string>) {
    super("a linked knob sets the arrangement's structure");
    this.knobs = knobs;
  }
}

/** `value` as a number, or a refusal: what it is worked out from is structure, not a value. */
function num(value: Sym): number {
  if (isCell(value)) throw new Structural(value.from);
  return value;
}

/** Every name a formula reads, constants included: a slot each when it is compiled for a table's program. */
const namesKept = new Map<string, readonly string[]>();
function allNames(formula: string): readonly string[] {
  let kept = namesKept.get(formula);
  if (kept === undefined) {
    const out = new Set<string>();
    const walk = (e: Expr): void => {
      if ("name" in e) out.add(e.name);
      else if ("neg" in e) walk(e.neg);
      else if ("not" in e) walk(e.not);
      else if ("op" in e) {
        walk(e.a);
        walk(e.b);
      } else if ("call" in e) e.args.forEach(walk);
    };
    walk(parseFormula(formula));
    namesKept.set(formula, (kept = [...out]));
  }
  return kept;
}

/**
 * A formula's value where it is made. Without a program, or when it reads
 * nothing live, it is `evaluate`'s, a number. Reading a live cell, it is a new
 * cell: the formula compiled (`compileFormula`) over the names it reads,
 * worked out now for the value as made, and kept as a step of the program to
 * be worked out again when a knob changes.
 */
function ev(making: Making | undefined, formula: Formula, scope: SymScope, functions: Functions = FUNCTIONS): Sym {
  const program = making?.program;
  if (program === undefined || typeof formula === "number") return evaluate(formula, scope as Scope, functions);
  const names = allNames(formula).filter((name) => Object.hasOwn(scope, name));
  if (!names.some((name) => isCell(scope[name]))) return evaluate(formula, scope as Scope, functions);
  const now: Record<string, number> = {};
  for (const name of names) now[name] = valueOf(scope[name]!);
  const value = evaluate(formula, now, functions);
  return emit(program, formula, names, names.map((name) => scope[name]!), functions, value);
}

/** A step of a program: its formula compiled, the slots it reads (constants filled in once), which slots come from which cells, and the cell it writes. */
export interface ProgramStep {
  readonly fn: Compiled;
  readonly slots: Float64Array;
  /** Pairs: a slot, then the cell it is read from. */
  readonly reads: Int32Array;
  readonly out: number;
}

interface ProgramMaking {
  readonly cells: number[];
  readonly steps: ProgramStep[];
  /** Compiled formulas by text and slots, so the copies that work a formula out alike share one. */
  readonly compiled: Map<string, Compiled>;
  /** Cells by formula and inputs, so a value every copy works out alike (a knob kept in its range) is one cell, not one a copy. */
  readonly made: Map<string, Live>;
  /** The live knobs each entry use reads, by the use itself (the objects of the arrangement as written). */
  readonly knobs: Map<object, Record<string, Live>>;
  /** `along`, when it is linked. */
  readonly along?: Live;
}

function emit(program: ProgramMaking, formula: string, names: readonly string[], inputs: readonly Sym[], functions: Functions, value: number): Live {
  const key = `${formula}\u0000${names.join("\u0001")}`;
  // The same formula of the same cells and numbers is the same value: one cell. (A number by its exact text, −0 apart from 0.)
  const same = functions === FUNCTIONS ? `${key}\u0000${inputs.map((input) => (isCell(input) ? `#${input.cell}` : Object.is(input, -0) ? "-0" : String(input))).join(",")}` : undefined;
  const kept = same === undefined ? undefined : program.made.get(same);
  if (kept !== undefined) return kept;
  let fn = functions === FUNCTIONS ? program.compiled.get(key) : undefined;
  if (fn === undefined) {
    fn = compileFormula(formula, names, functions, false);
    if (functions === FUNCTIONS) program.compiled.set(key, fn);
  }
  const slots = new Float64Array(names.length);
  const reads: number[] = [];
  const from = new Set<string>();
  inputs.forEach((input, k) => {
    if (isCell(input)) {
      reads.push(k, input.cell);
      for (const knob of input.from) from.add(knob);
    } else slots[k] = input;
  });
  const cell = program.cells.push(value) - 1;
  program.steps.push({ fn, slots, reads: Int32Array.from(reads), out: cell });
  const live = { cell, value, from };
  if (same !== undefined) program.made.set(same, live);
  return live;
}

/**
 * What formulas read where they are: values handed down (a copy's x, y,
 * angle ... as set so far), the knobs of the entry they are in, which win
 * over a value of the same name (spiral's `angle` is its knob, not the copy's
 * turn), its own lets, and the copy's numbers (which win over all).
 */
interface Env {
  readonly numbers: SymScope;
  readonly knobs: SymScope;
  readonly values: Record<string, Sym>;
}

const scopeOf = (env: Env, extra: SymScope = {}): SymScope => ({ ...env.values, ...env.knobs, ...extra, ...env.numbers });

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

/**
 * `knobValues` where a copy is made: the same, but a knob the program has
 * live (a linked knob) is its cell, kept within the knob's range as the
 * program runs, and a given formula that reads a live value is live.
 */
function knobsAt(name: string, entry: LibraryEntry, use: EntryUse, scope: SymScope, making: Making, functions: Functions = FUNCTIONS): Record<string, Sym> {
  const knobs = entry.knobs ?? {};
  const given = use.knobs;
  for (const key of Object.keys(given ?? {})) if (!Object.hasOwn(knobs, key)) throw new Error(`the entry "${name}" has no knob "${key}"`);
  const live = making.program?.knobs.get(use);
  const out: Record<string, Sym> = {};
  for (const [key, spec] of Object.entries(knobs)) {
    let value: Sym = live?.[key] ?? (given !== undefined && Object.hasOwn(given, key) ? ev(making, given[key]!, scope, functions) : spec.default);
    if (spec.whole) value = Math.round(num(value));
    out[key] = isCell(value) ? ev(making, "min(hi, max(lo, v))", { hi: spec.max, lo: spec.min, v: value }) : Math.min(spec.max, Math.max(spec.min, value));
  }
  return out;
}

/** `compose` where a copy is made: when any part is live, its four values worked out as formulas doing what `compose` does. */
function composeAt(making: Making, outer: Frame, local: Frame): Frame {
  const all = [outer.x, outer.y, outer.angle, outer.scale, local.x, local.y, local.angle, local.scale];
  if (!all.some(isCell)) return compose(outer, local);
  const scope = { ox: outer.x, oy: outer.y, oa: outer.angle, os: outer.scale, lx: local.x, ly: local.y, la: local.angle, ls: local.scale };
  return {
    x: ev(making, "ox + (lx * os) * cos(rad(oa)) - (ly * os) * sin(rad(oa))", scope),
    y: ev(making, "oy + (lx * os) * sin(rad(oa)) + (ly * os) * cos(rad(oa))", scope),
    angle: ev(making, "oa + la", scope),
    scale: ev(making, "os * ls", scope),
  };
}

/** A frame placed by `local` inside `outer`: moved and turned with it, its scale multiplied (as `layout` nests components). */
function compose(outer: Frame, local: Frame): Frame {
  return composeNumbers(outer as NumberFrame, local as NumberFrame);
}

interface NumberFrame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
}

function composeNumbers(outer: NumberFrame, local: NumberFrame): NumberFrame {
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
  /** Where shapes go when the arrangement is made as a table (`arrangeTable`), not as components. */
  readonly rows?: Row[];
  /** The table's program, when a knob is linked: what its live cells are worked out by. */
  readonly program?: ProgramMaking;
  /** Names of components something names (a link's target): a copy with one of these names must be a component. */
  readonly targeted?: ReadonlySet<string>;
}

/** A shape made as a row of a copy table: its kind, layer, place in its anchor's frame, and the properties given it. */
interface Row {
  readonly kind: string;
  readonly layer: number | undefined;
  readonly values: Readonly<Record<string, Sym>>;
}

/** Thrown inside a table's making when a copy needs to be a component after all: something moves it, it is heard, or a link names it. */
class NeedsComponents extends Error {}

/** The functions a formula may call, by name. */
type Functions = Readonly<Record<string, { readonly fn: (...a: number[]) => number }>>;

/** A copy's values and the moves its steps asked for, by value name. */
interface Doing {
  readonly values: Record<string, Sym>;
  readonly moves: Record<string, Move[]>;
}

/** Whether a step acts on this copy: not switched off, and its `where` (if any) not 0. */
function acts(step: Step, env: Env, making: Making): boolean {
  if (step.off === true) return false;
  const where = step.where;
  if (where === undefined) return true;
  if (typeof where === "object") {
    const entry = entryOf(where.use, making.registry);
    if (!isSelectMade(entry.makes)) throw new Error(`"${where.use}" is not a selector: use one of the library's select entries in "where"`);
    return num(ev(making, entry.makes.where, scopeOf({ numbers: env.numbers, knobs: knobsAt(where.use, entry, where, scopeOf(env), making, making.functions), values: env.values }), making.functions)) !== 0;
  }
  return num(ev(making, where, scopeOf(env), making.functions)) !== 0;
}

/** Run one step on a copy's values. */
function runStep(step: Step, env: Env, doing: Doing, making: Making): void {
  if (!acts(step, env, making)) return;
  if (isEntryUse(step)) {
    const entry = entryOf(step.use, making.registry);
    if (!makesStep(entry.makes) && !isEntryUse(entry.makes)) throw new Error(`"${step.use}" makes ${isSelectMade(entry.makes) ? "a selector" : `a ${isShapeMade(entry.makes) ? "shape" : "composition"}`}, not a step: ${isSelectMade(entry.makes) ? "use it in a step's \"where\"" : "hold it in \"each\""}`);
    if (++making.uses > 64) throw new Error(`the entry "${step.use}" uses entries 64 deep: it may use itself`);
    runStep(entry.makes as Step, { numbers: env.numbers, knobs: knobsAt(step.use, entry, step, scopeOf(env), making, making.functions), values: env.values }, doing, making);
    making.uses--;
    return;
  }
  const own: Record<string, Sym> = {};
  for (const [name, formula] of Object.entries(step.let ?? {})) own[name] = ev(making, formula, scopeOf(env, own), making.functions);
  const taken = (name: string) => {
    if ((COPY_NUMBERS as readonly string[]).includes(name) || name.startsWith("parent.")) throw new Error(`a step ${isMoveStep(step) ? "moves" : "sets"} "${name}", one of a copy's own numbers`);
  };
  if (isMoveStep(step)) {
    for (const [name, spec] of Object.entries(step.move)) {
      taken(name);
      const scope = scopeOf(env, own);
      const by = spec.by ?? "wave";
      const period = spec.period === undefined ? 1 : num(ev(making, spec.period, scope));
      if (by === "wave" && !(period > 0)) throw new Error(`a move of "${name}" has a period of ${period}: it must be more than 0 seconds`);
      const move: Move = { by, amount: num(ev(making, spec.amount, scope)), period, phase: spec.phase === undefined ? 0 : num(ev(making, spec.phase, scope)), shape: spec.shape ?? "sine" };
      (doing.moves[name] ??= []).push(move);
    }
    return;
  }
  for (const [name, formula] of Object.entries(step.set)) {
    taken(name);
    env.values[name] = ev(making, formula, scopeOf(env, own), making.functions);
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
function make(made: Made, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, depth: number, making: Making, frameMoves?: FrameMoves): void {
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, making.registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) throw new Error(`"${made.use}" makes a ${isSelectMade(entry.makes) ? "selector" : "step"}, not a shape or a composition: use it in "steps"`);
    if (++making.uses > 64) throw new Error(`the entry "${made.use}" uses entries 64 deep: it may use itself`);
    make(entry.makes as Made, name, at, { numbers: env.numbers, knobs: knobsAt(made.use, entry, made, scopeOf(env), making), values: env.values }, moves, depth, making, frameMoves);
    making.uses--;
    return;
  }
  if (isShapeMade(made)) return shape(made, name, at, env, moves, making, frameMoves);
  const counted = num(ev(making, made.count, scopeOf(env)));
  const count = Math.round(counted);
  if (!(count >= 1)) throw new Error(`the arrangement "${name}" is made ${counted} times: it must come out 1 or more`);
  if (Object.keys(making.out).length + (making.rows?.length ?? 0) + count > ARRANGEMENT_BUDGET) throw new Error(`the arrangement "${making.root}" makes more than ${ARRANGEMENT_BUDGET} components`);
  const parent = Object.fromEntries(Object.entries(env.numbers).map(([key, value]) => [`parent.${key}`, value]));
  // The top arrangement's copies, moved on along its path: each placed where the copy `along` of the way on was, wrapping round.
  const along = depth === 0 && making.along !== undefined && making.along !== 0 ? making.along * count : 0;
  // Along linked: the same, worked out as formulas (the language's % wraps as this does), from its cell.
  const alongLive = depth === 0 ? making.program?.along : undefined;
  const alongCopies = alongLive === undefined ? undefined : ev(making, "a * n", { a: alongLive, n: count });
  const parentI = env.numbers.i ?? 0;
  for (let i = 0; i < count; i++) {
    const at_: Sym = alongCopies !== undefined ? ev(making, "(i + s) % n", { i, s: alongCopies, n: count }) : along === 0 ? i : (((i + along) % count) + count) % count;
    const live = isCell(at_) || isCell(parentI);
    const numbers: Record<string, Sym> = live
      ? { ...parent, i: at_, n: count, t: ev(making, "a / n", { a: at_, n: count }), u: count > 1 ? ev(making, "a / (n - 1)", { a: at_, n: count }) : 0, depth, hash: ev(making, "hash(i + d * 7919 + p * 104729)", { i, d: depth, p: parentI }) }
      : { ...parent, i: at_, n: count, t: (at_ as number) / count, u: count > 1 ? (at_ as number) / (count - 1) : 0, depth, hash: hash(i + depth * 7919 + (parentI as number) * 104729) };
    const values: Record<string, Sym> = { ...env.values, x: 0, y: 0, angle: 0, scale: 1 };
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
      inner = { frame: composeAt(making, at.frame, local), anchor: at.anchor };
      handedFrame = { moves: Object.fromEntries(FRAME.map((key) => [key, doing.moves[key] ?? []])), outer: at.frame };
    } else if (placeMoves) {
      if (making.rows !== undefined) throw new NeedsComponents();
      const pivot = `${name} ${i + 1} (pivot)`;
      if (Object.hasOwn(making.out, pivot)) throw new Error(`the arrangement "${making.root}" makes "${pivot}" twice`);
      const placed = compose(at.frame, local) as NumberFrame;
      making.out[pivot] = { kind: PIVOT, properties: Object.fromEntries(FRAME.map((key) => [key, { rest: placed[key] }])), made: making.root, ...(at.anchor === undefined ? {} : { parent: at.anchor }) };
      for (const key of FRAME) moveLinks(pivot, key, doing.moves[key] ?? [], making);
      inner = { frame: { x: 0, y: 0, angle: 0, scale: 1 }, anchor: pivot };
    } else inner = { frame: composeAt(making, at.frame, local), anchor: at.anchor };
    for (const [child, held] of Object.entries(made.each)) {
      make(held, `${name} ${i + 1}${child === "" ? "" : ` ${child}`}`, inner, { numbers, knobs: env.knobs, values: handed }, handedMoves, depth + 1, making, handedFrame);
    }
  }
}

function shape(made: ShapeMade, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, making: Making, frameMoves?: FrameMoves): void {
  const kinds = making.registry.components ?? {};
  if (!Object.hasOwn(kinds, made.kind)) throw new Error(`no component kind is called "${made.kind}"`);
  const kind = kinds[made.kind]!;
  if (Object.hasOwn(making.out, name)) throw new Error(`the arrangement "${making.root}" makes "${name}" twice`);
  if (making.rows !== undefined) {
    // A copy is a row unless it must be a component: heard, named by a link, or moved.
    if (kind.heard === true || making.targeted?.has(name) === true || frameMoves !== undefined) throw new NeedsComponents();
    for (const [property, list] of Object.entries(moves)) if (Object.hasOwn(kind.properties, property) && list.some((move) => move.amount !== 0)) throw new NeedsComponents();
  }
  const own = made.properties ?? {};
  const scope = scopeOf(env);
  const ownFrame = Object.fromEntries(FRAME.map((key) => [key, Object.hasOwn(own, key) ? ev(making, own[key]!, scope) : key === "scale" ? 1 : 0])) as unknown as Frame;
  const placed = composeAt(making, at.frame, ownFrame);
  const properties: Record<string, { rest: Sym }> = {};
  for (const property of Object.keys(kind.properties)) {
    if (Object.hasOwn(own, property)) properties[property] = { rest: ev(making, own[property]!, scope) };
    else if (Object.hasOwn(env.values, property)) properties[property] = { rest: env.values[property]! };
  }
  for (const key of Object.keys(own)) {
    if (!Object.hasOwn(kind.properties, key) && !(FRAME as readonly string[]).includes(key)) throw new Error(`a ${made.kind} has no property "${key}"`);
  }
  for (const key of FRAME) properties[key] = { rest: placed[key] };
  const layer = made.layer ?? making.use.layer;
  if (making.rows !== undefined) {
    making.rows.push({ kind: made.kind, layer, values: Object.fromEntries(Object.entries(properties).map(([key, property]) => [key, property.rest])) });
    return;
  }
  making.out[name] = {
    kind: made.kind,
    properties: properties as Record<string, { rest: number }>,
    made: making.root,
    ...(at.anchor === undefined ? {} : { parent: at.anchor }),
    ...(layer === undefined ? {} : { layer }),
  };
  // Moves handed down to it: those of its properties (a hue, a size); others are not its to take.
  for (const [property, list] of Object.entries(moves)) if (Object.hasOwn(kind.properties, property)) moveLinks(name, property, list, making);
  // Its copy's place moving: a turn and a scale its own; a move of x or y along the copy's frame's axes.
  if (frameMoves !== undefined) {
    const { moves: place, outer } = frameMoves;
    const turn = ((outer.angle as number) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * (outer.scale as number), Math.sin(turn) * (outer.scale as number)];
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
      properties: { x: { rest: path?.x ?? 0 }, y: { rest: path?.y ?? 0 }, angle: { rest: path?.angle ?? 0 }, scale: { rest: path?.scale ?? 1 }, along: { rest: path?.along ?? 0 } },
      made: name,
      ...(parent === undefined ? {} : { parent }),
    };
  }
  make(made as Made, name, { frame: { x: 0, y: 0, angle: 0, scale: 1 }, anchor }, { numbers: {}, knobs: {}, values: {} }, {}, 0, making);
  return { components: making.out, nodes: making.nodes, links: making.links };
}

/**
 * An arrangement's copies as one table (docs/copies-plan.md): a row for each
 * shape a copy holds, in the order `arrangeAll` makes them, each placed in
 * its anchor's frame (the arrangement's path); a column for each value that
 * differs between rows, one number for a value every row shares. Every
 * formula is worked out once, here, exactly as `arrangeAll` works it out,
 * but those that read a linked knob: they are its `program`'s.
 */
export interface CopyTable {
  /** The component its rows are placed in: the arrangement's path. */
  readonly anchor: string;
  readonly rows: number;
  /** The kinds its rows are, and each row's, as an index into them. */
  readonly kinds: readonly string[];
  readonly kind: Uint16Array;
  /** Each row's draw layer, NaN where its kind's own is meant. */
  readonly layer: Float64Array | number;
  /** By property ("x", "radius", "fill.h" ...): a value a row, or one for all. A row's kind's rest where nothing set it. As made, for a live value. */
  readonly values: Readonly<Record<string, Float64Array | number>>;
  /** What works its live values out again when a linked knob changes; absent when no knob is linked. */
  readonly program?: TableProgram;
}

/**
 * A table's live values (docs/copies-plan.md, "Knobs linked"): cells, the
 * first its inputs (each a linked knob, a property of the anchor), then one
 * a step, in the order made, so a step reads only cells before it.
 */
export interface TableProgram {
  /** Each input: the anchor's property it reads ("radius", "along") and its cell. */
  readonly inputs: readonly { readonly key: string; readonly cell: number }[];
  /** Every cell's value as made. */
  readonly cells: Float64Array;
  readonly steps: readonly ProgramStep[];
  /** By property: each row's cell, or −1 where the row's value is held. */
  readonly live: Readonly<Record<string, Int32Array>>;
}

/** A knob an arrangement shows on its path, as a property a link can drive. */
export interface ArrangementKnob {
  /** The property's name on the path: the knob's, or "<entry> <knob>" where that is taken. */
  readonly key: string;
  /** The use whose knob it is: the arrangement's own (a composition) or one of its steps, by its place in `steps`. */
  readonly step?: number;
  readonly knob: string;
  readonly spec: KnobSpec;
  /** Its value as the arrangement gives it. */
  readonly value: number;
}

/** The names a path's own properties have: a knob of the same name is called "<entry> <knob>". */
const PATH_KEYS = ["x", "y", "angle", "scale", "along"];

/**
 * The knobs an arrangement shows on its path (docs/copies-plan.md): a
 * composition's own, or each step's in its chain, each a number a link can
 * drive. Not shown: a whole knob (a count), a step switched off or that moves
 * or selects, and a knob given a formula that reads a copy's numbers (it is
 * a value a copy, not one for all).
 */
export function arrangementKnobs(root: ArrangementRoot, registry: Registry): ArrangementKnob[] {
  const { parent: _parent, layer: _layer, path: _path, ...made } = root;
  const out: ArrangementKnob[] = [];
  const taken = new Set(PATH_KEYS);
  const add = (use: EntryUse, step: number | undefined) => {
    const entries = registry.entries ?? {};
    if (!Object.hasOwn(entries, use.use)) return;
    const entry = entries[use.use]!;
    if (entry.group === "motion" || entry.group === "select") return;
    for (const [knob, spec] of Object.entries(entry.knobs ?? {})) {
      if (spec.whole === true) continue;
      const given = use.knobs?.[knob];
      if (typeof given === "string" && allNames(given).some((name) => !Object.hasOwn(CONSTANTS, name))) continue;
      let key = step === undefined ? knob : `${use.use} ${knob}`;
      if (taken.has(key)) key = `${use.use} ${knob}`;
      for (let n = 2; taken.has(key); n++) key = `${use.use} ${n} ${knob}`;
      taken.add(key);
      const value = Math.min(spec.max, Math.max(spec.min, given === undefined ? spec.default : evaluate(given, {})));
      out.push({ key, ...(step === undefined ? {} : { step }), knob, spec, value });
    }
  };
  if (isEntryUse(made as Made)) add(made as EntryUse, undefined);
  else if (isArrangement(made as Made)) (made as Arrangement).steps?.forEach((step, i) => {
    if (isEntryUse(step) && step.off !== true) add(step, i);
  });
  return out;
}

/**
 * The arrangement `name` made as a table: its path component (the one
 * component it makes, with its knobs as properties) and its copies as rows.
 * The knobs whose path property `targeted` names (a link drives it), and
 * `along` if named, are live: the table's program works out again what
 * reads them. Undefined where its copies must be components (`arrangeAll`):
 * what is not a group of copies, a move, a heard kind, or a copy whose name
 * is in `targeted`. A linked knob that sets structure (a count, which copies
 * a step acts on, a move) is refused.
 */
export function arrangeTable(name: string, use: ArrangementRoot, registry: Registry, targeted: ReadonlySet<string> = new Set()): { readonly path: Record<string, ComponentUse>; readonly table: CopyTable } | undefined {
  const { parent, layer: _layer, path, ...made } = use;
  if (!resolvesToArrangement(made as Made, registry)) return undefined;
  const anchor = pathName(name);
  const knobs = arrangementKnobs(use, registry);
  // Inputs: each linked knob's cell, by the use it belongs to (as written, so `make` finds it), and along's.
  const cells: number[] = [];
  const inputs: { key: string; cell: number }[] = [];
  const byUse = new Map<object, Record<string, Live>>();
  const input = (key: string, value: number): Live => {
    const cell = cells.push(value) - 1;
    inputs.push({ key, cell });
    return { cell, value, from: new Set([key]) };
  };
  for (const knob of knobs) {
    if (!targeted.has(`${anchor}.${knob.key}`)) continue;
    const owner = knob.step === undefined ? made : (made as Arrangement).steps![knob.step]!;
    const live = byUse.get(owner) ?? {};
    live[knob.knob] = input(knob.key, knob.value);
    byUse.set(owner, live);
  }
  const along = targeted.has(`${anchor}.along`) ? input("along", path?.along ?? 0) : undefined;
  const program: ProgramMaking | undefined = inputs.length === 0 ? undefined : { cells, steps: [], compiled: new Map(), made: new Map(), knobs: byUse, ...(along === undefined ? {} : { along }) };
  const rows: Row[] = [];
  const making: Making = { registry, root: name, use, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions: FUNCTIONS, rows, targeted, ...(path?.along === undefined ? {} : { along: path.along }), ...(program === undefined ? {} : { program }) };
  making.out[anchor] = {
    kind: PATH,
    properties: { x: { rest: path?.x ?? 0 }, y: { rest: path?.y ?? 0 }, angle: { rest: path?.angle ?? 0 }, scale: { rest: path?.scale ?? 1 }, along: { rest: path?.along ?? 0 } },
    made: name,
    ...(parent === undefined ? {} : { parent }),
    ...(knobs.length === 0 ? {} : {
      knobs: Object.fromEntries(knobs.map((knob) => [knob.key, { type: "number" as const, rest: knob.value, range: { min: knob.spec.min, max: knob.spec.max }, label: knob.spec.label ?? knob.key, ...(knob.spec.about === undefined ? {} : { about: knob.spec.about }), section: "shape" as const }])),
      knobAt: Object.fromEntries(knobs.map((knob) => [knob.key, { knob: knob.knob, ...(knob.step === undefined ? {} : { step: knob.step }) }])),
    }),
  };
  try {
    make(made as Made, name, { frame: { x: 0, y: 0, angle: 0, scale: 1 }, anchor }, { numbers: {}, knobs: {}, values: {} }, {}, 0, making);
  } catch (error) {
    if (error instanceof Structural) {
      const knob = [...error.knobs][0]!;
      throw new Error(`"${knob}" of "${name}" sets ${knob === "along" ? "how its copies move" : "how many copies there are, which ones a step acts on, or how they move"}, so it cannot be linked`);
    }
    if (error instanceof NeedsComponents) {
      if (program !== undefined) throw new Error(`"${name}" has copies that move or are heard, so its ${inputs.map((i) => `"${i.key}"`).join(" and ")} cannot be linked yet`);
      return undefined;
    }
    throw error;
  }
  if (Object.keys(making.out).length !== 1) return undefined;
  const kinds = [...new Set(rows.map((row) => row.kind))];
  const kindOf = new Uint16Array(rows.length);
  rows.forEach((row, i) => (kindOf[i] = kinds.indexOf(row.kind)));
  const column = (at: (row: Row) => number): Float64Array | number => {
    const out = new Float64Array(rows.length);
    let same = true;
    rows.forEach((row, i) => {
      out[i] = at(row);
      if (!Object.is(out[i], out[0])) same = false;
    });
    return same && rows.length > 0 ? out[0]! : out;
  };
  const rests = Object.fromEntries(kinds.map((kind) => [kind, registry.components![kind]!.properties]));
  const keys = new Set<string>();
  for (const kind of kinds) for (const key of Object.keys(rests[kind]!)) keys.add(key);
  for (const row of rows) for (const key of Object.keys(row.values)) keys.add(key);
  const values: Record<string, Float64Array | number> = {};
  const live: Record<string, Int32Array> = {};
  for (const key of keys) {
    const at = (row: Row): Sym => row.values[key] ?? rests[row.kind]![key]?.rest ?? 0;
    if (rows.some((row) => isCell(at(row)))) {
      // A live column is a value a row, though it may begin the same in each.
      values[key] = Float64Array.from(rows, (row) => valueOf(at(row)));
      live[key] = Int32Array.from(rows, (row) => {
        const value = at(row);
        return isCell(value) ? value.cell : -1;
      });
    } else values[key] = column((row) => at(row) as number);
  }
  const table: CopyTable = {
    anchor,
    rows: rows.length,
    kinds,
    kind: kindOf,
    layer: column((row) => row.layer ?? NaN),
    values,
    ...(program === undefined ? {} : { program: { inputs, cells: Float64Array.from(program.cells), steps: program.steps, live } }),
  };
  return { path: making.out, table };
}

/**
 * One entity's live values of a table (docs/copies-plan.md): a table is
 * shared by every entity of its definition, but its knobs are each one's
 * own. Made by `tableState`, brought up to date by `updateTable`.
 */
export interface TableState {
  readonly cells: Float64Array;
  /** The inputs' values at the last update, NaN before the first. */
  readonly last: Float64Array;
  /** Each live column, this entity's. */
  readonly columns: Readonly<Record<string, Float64Array>>;
}

/** A state for one entity's copy of `table`'s live values, as made; undefined for a table with nothing live. */
export function tableState(table: CopyTable): TableState | undefined {
  const program = table.program;
  if (program === undefined) return undefined;
  return {
    cells: Float64Array.from(program.cells),
    last: new Float64Array(program.inputs.length).fill(NaN),
    columns: Object.fromEntries(Object.keys(program.live).map((key) => [key, Float64Array.from(table.values[key] as Float64Array)])),
  };
}

/**
 * `state` brought up to `values` (an entity's, "flower (path).radius" ...;
 * a knob missing keeps its value as made). When no linked knob has changed
 * since the last update, nothing is worked out. Otherwise every step runs,
 * in order, and a step whose result is not a finite number keeps its cell's
 * last good value, as the engine's nodes do (src/core/finite.ts). Whether
 * anything was worked out.
 */
export function updateTable(table: CopyTable, state: TableState, values: Readonly<Record<string, number>>): boolean {
  const program = table.program;
  if (program === undefined) return false;
  const { cells, last } = state;
  let changed = false;
  program.inputs.forEach((input, k) => {
    const value = values[`${table.anchor}.${input.key}`] ?? program.cells[input.cell]!;
    if (Object.is(value, last[k])) return;
    last[k] = value;
    if (Number.isFinite(value)) cells[input.cell] = value;
    changed = true;
  });
  if (!changed) return false;
  for (const step of program.steps) {
    const { slots, reads } = step;
    for (let r = 0; r < reads.length; r += 2) slots[reads[r]!] = cells[reads[r + 1]!]!;
    const value = step.fn(slots);
    if (Number.isFinite(value)) cells[step.out] = value;
  }
  for (const [key, rowsCells] of Object.entries(program.live)) {
    const column = state.columns[key]!;
    for (let row = 0; row < rowsCells.length; row++) {
      const cell = rowsCells[row]!;
      if (cell >= 0) column[row] = cells[cell]!;
    }
  }
  return true;
}

/** Row `row`'s value of `key` in `table`: from `state` where it is live and given. */
export const tableValue = (table: CopyTable, key: string, row: number, state?: TableState): number => {
  const own = state?.columns[key];
  if (own !== undefined) return own[row]!;
  const column = table.values[key];
  return column === undefined ? 0 : typeof column === "number" ? column : column[row]!;
};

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

/** An arrangement's layout as a function of a copy's index, its entry uses resolved; undefined for fewer than two copies or what is not an arrangement. */
function layoutPath(root: ArrangementRoot, registry: Registry, functions: Functions): { count: number; unguided: boolean; at: (index: number, hashed: number) => GuidePoint } | undefined {
  const making: Making = { registry, root: "guide", use: root, out: {}, nodes: {}, links: [], shared: new Map(), uses: 0, functions };
  const { parent: _parent, layer: _layer, path: _path, ...rest } = root;
  let made = rest as Made;
  let knobs: Record<string, number> = {};
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entry = entryOf(made.use, registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) return undefined;
    knobs = knobValues(made.use, entry, made.knobs, scopeOf({ numbers: {}, knobs, values: {} }) as Scope, functions);
    made = entry.makes as Made;
  }
  if (!isArrangement(made)) return undefined;
  const count = Math.round(evaluate(made.count, scopeOf({ numbers: {}, knobs, values: {} }) as Scope, functions));
  if (!(count >= 2)) return undefined;
  const steps = (made.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
  const unguided = steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.guide === false);
  const at = (index: number, hashed: number): GuidePoint => {
    const numbers = { i: index, n: count, t: index / count, u: index / (count - 1), depth: 0, hash: hashed };
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers, knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const step of steps) runStep(step, env, doing, making);
    return { x: values.x!, y: values.y! };
  };
  return { count, unguided, at };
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
  const { count } = path;
  const at = (index: number) => path.at(index, 0.5);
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
