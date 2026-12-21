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

import { evaluate, hash, type Formula, type Scope } from "./formula.ts";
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

/** A step: values set in order, each formula reading those before it; `let` values are the step's own, handed on to nothing. */
export interface SetStep {
  readonly let?: Readonly<Record<string, Formula>>;
  readonly set: Readonly<Record<string, Formula>>;
}

/** A library entry used: its name, and the knobs it changes, as formulas read where it is used. */
export interface EntryUse {
  readonly use: string;
  readonly knobs?: Readonly<Record<string, Formula>>;
}

export type Step = SetStep | EntryUse;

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
  /** The draw layer of what it makes, unless a shape says its own. */
  readonly layer?: number;
};

/** How the library files an entry, by what it makes: a step (place, turn, vary), a shape, or a whole composition. */
export type EntryGroup = "place" | "turn" | "vary" | "shape" | "composition";

/** A library entry: a name's meaning, as data (docs/components-plan.md, "The library"). */
export interface LibraryEntry {
  readonly about: string;
  readonly label?: string;
  readonly group: EntryGroup;
  readonly knobs?: Readonly<Record<string, KnobSpec>>;
  readonly makes: Step | Made;
}

/** The most components one entity's arrangements may make: the bench's largest measured scene (docs/performance-plan.md). */
export const ARRANGEMENT_BUDGET = 2000;

/** The numbers every copy has; a step may not set them. */
export const COPY_NUMBERS = ["i", "n", "t", "u", "depth", "hash"] as const;

const FRAME = ["x", "y", "angle", "scale"] as const;

export const isEntryUse = (made: Step | Made): made is EntryUse => "use" in made;
export const isArrangement = (made: Step | Made): made is Arrangement => "count" in made;
export const isShapeMade = (made: Step | Made): made is ShapeMade => "kind" in made;
export const isSetStep = (made: Step | Made): made is SetStep => "set" in made;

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
export function knobValues(name: string, entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, scope: Scope): Record<string, number> {
  const knobs = entry.knobs ?? {};
  for (const key of Object.keys(given ?? {})) if (!Object.hasOwn(knobs, key)) throw new Error(`the entry "${name}" has no knob "${key}"`);
  const out: Record<string, number> = {};
  for (const [key, spec] of Object.entries(knobs)) {
    let value = given !== undefined && Object.hasOwn(given, key) ? evaluate(given[key]!, scope) : spec.default;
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

interface Making {
  readonly registry: Registry;
  readonly root: string;
  readonly use: ArrangementRoot;
  readonly out: Record<string, ComponentUse>;
  /** How many entries deep the expansion is, to refuse an entry that uses itself. */
  uses: number;
}

/** Run one step on a copy's values. */
function runStep(step: Step, env: Env, making: Making): void {
  if (isEntryUse(step)) {
    const entry = entryOf(step.use, making.registry);
    if (!isSetStep(entry.makes) && !isEntryUse(entry.makes)) throw new Error(`"${step.use}" makes a ${isShapeMade(entry.makes) ? "shape" : "composition"}, not a step: hold it in "each"`);
    if (++making.uses > 64) throw new Error(`the entry "${step.use}" uses entries 64 deep: it may use itself`);
    runStep(entry.makes, { numbers: env.numbers, knobs: knobValues(step.use, entry, step.knobs, scopeOf(env)), values: env.values }, making);
    making.uses--;
    return;
  }
  const own: Record<string, number> = {};
  for (const [name, formula] of Object.entries(step.let ?? {})) own[name] = evaluate(formula, scopeOf(env, own));
  for (const [name, formula] of Object.entries(step.set)) {
    if ((COPY_NUMBERS as readonly string[]).includes(name) || name.startsWith("parent.")) throw new Error(`a step sets "${name}", one of a copy's own numbers`);
    env.values[name] = evaluate(formula, scopeOf(env, own));
  }
}

/** Make `made`, named `name`, in `frame`: shapes become components, arrangements their copies. */
function make(made: Made, name: string, frame: Frame, env: Env, depth: number, making: Making): void {
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, making.registry);
    if (isSetStep(entry.makes)) throw new Error(`"${made.use}" makes a step, not a shape or a composition: use it in "steps"`);
    if (++making.uses > 64) throw new Error(`the entry "${made.use}" uses entries 64 deep: it may use itself`);
    make(entry.makes as Made, name, frame, { numbers: env.numbers, knobs: knobValues(made.use, entry, made.knobs, scopeOf(env)), values: env.values }, depth, making);
    making.uses--;
    return;
  }
  if (isShapeMade(made)) return shape(made, name, frame, env, making);
  const counted = evaluate(made.count, scopeOf(env));
  const count = Math.round(counted);
  if (!(count >= 1)) throw new Error(`the arrangement "${name}" is made ${counted} times: it must come out 1 or more`);
  if (Object.keys(making.out).length + count > ARRANGEMENT_BUDGET) throw new Error(`the arrangement "${making.root}" makes more than ${ARRANGEMENT_BUDGET} components`);
  const parent = Object.fromEntries(Object.entries(env.numbers).map(([key, value]) => [`parent.${key}`, value]));
  for (let i = 0; i < count; i++) {
    const numbers = { ...parent, i, n: count, t: i / count, u: count > 1 ? i / (count - 1) : 0, depth, hash: hash(i + depth * 7919 + (env.numbers.i ?? 0) * 104729) };
    const values: Record<string, number> = { ...env.values, x: 0, y: 0, angle: 0, scale: 1 };
    const copyEnv = { numbers, knobs: env.knobs, values };
    for (const step of made.steps ?? []) runStep(step, copyEnv, making);
    const placed = compose(frame, { x: values.x!, y: values.y!, angle: values.angle!, scale: values.scale! });
    const handed = Object.fromEntries(Object.entries(values).filter(([key]) => !(FRAME as readonly string[]).includes(key)));
    for (const [child, inner] of Object.entries(made.each)) {
      make(inner, `${name} ${i + 1}${child === "" ? "" : ` ${child}`}`, placed, { numbers, knobs: env.knobs, values: handed }, depth + 1, making);
    }
  }
}

function shape(made: ShapeMade, name: string, frame: Frame, env: Env, making: Making): void {
  const kinds = making.registry.components ?? {};
  if (!Object.hasOwn(kinds, made.kind)) throw new Error(`no component kind is called "${made.kind}"`);
  const kind = kinds[made.kind]!;
  if (Object.hasOwn(making.out, name)) throw new Error(`the arrangement "${making.root}" makes "${name}" twice`);
  const own = made.properties ?? {};
  const scope = scopeOf(env);
  const ownFrame = Object.fromEntries(FRAME.map((key) => [key, Object.hasOwn(own, key) ? evaluate(own[key]!, scope) : key === "scale" ? 1 : 0])) as unknown as Frame;
  const placed = compose(frame, ownFrame);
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
    ...(making.use.parent === undefined ? {} : { parent: making.use.parent }),
    ...(layer === undefined ? {} : { layer }),
  };
}

/**
 * The components an entity's arrangement `name` makes, by name, in order:
 * "<name> <n> <child> ..." for each copy, down to its shapes. Every formula is
 * worked out here, once; what comes out is plain components whose place and
 * properties are rests.
 */
export function arrange(name: string, use: ArrangementRoot, registry: Registry): Record<string, ComponentUse> {
  const making: Making = { registry, root: name, use, out: {}, uses: 0 };
  const { parent: _parent, layer: _layer, ...made } = use;
  make(made as Made, name, { x: 0, y: 0, angle: 0, scale: 1 }, { numbers: {}, knobs: {}, values: {} }, 0, making);
  return making.out;
}
