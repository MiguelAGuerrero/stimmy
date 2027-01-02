// A value as a formula (docs/mockups/formula-values.html): any property of a
// shape in a group is a number, or a formula of which copy it is (`index`,
// `count`, `position`), of the shape's other values and of the group's
// functions. Data in and data out: where a value is written, what it gives
// each copy, what may be read there.

import { isCurve as isPlainCurve, ALONG_SHAPE, namesIn, parseFormula, type Expr, pointOf, arrange, CONSTANTS, controlsOf, evaluate, withOwn, COPY_WORDS, PATH_RESTS, type Made, EMITTED, THROWN_AT_MOST, isBehaviour, type Arrangement, type Emits, PARENT_WORDS, NEAR, NEIGHBOURS, FAR_WORDS, motionWords, playedInput, rackWords, rulesOfEach, type RackWords, wordsOfMotion, inputShape, SENSE_WORDS, SENSES_AT_REST, FUNCTIONS, OVER_SENT, SENDS, SENT_WORDS, isArrangement, withControl, type ArrangementRoot, type EntityDefinition, type PathSettings, type Formula, type OwnFunction, type OwnFunctions, type Registry } from "../../src/scene/index.ts";
import { unitOf, type Unit } from "./formula-units.ts";

/** A value that may be a formula: a property of what a group's copies hold. */
export interface FormulaAt {
  /** The property, as the views name it. */
  readonly property: string;
  readonly group: string;
  readonly root: ArrangementRoot;
  /** The functions that may be called there: the group's own, over the scene's. */
  readonly functions: OwnFunctions;
  /** The group's control for the shape, and the property's key on it. */
  readonly component: string;
  readonly key: string;
  readonly label: string;
  /** What is written: a number, or a formula. */
  readonly written: Formula;
  /** The components that are its copies, in order. */
  readonly copies: readonly string[];
  /** What a copy knows of itself there (`index`, `count`, `position`): none for a shape that is not one of several. */
  readonly words: readonly string[];
  /** How it is worked out: a shape's value a copy at a time, a layout's knob (read by every copy), one shape's own, or a place (a group's or a shape's: one number, read by no copy). */
  readonly context: "copies" | "layout" | "one" | "place";
  /** For a layout's knob, where it is written, down from the group's root. */
  readonly at?: readonly (string | number)[];
  /** For a layout's knob, its other knobs that are numbers, as they are. */
  readonly given?: Readonly<Record<string, number>>;
  /** For a layout's knob on an emitter: the seconds each it throws lives. */
  readonly life?: number;
  /** What of the running scene may be read there (`time`, `hold`, a tap, a finger): none where a value is worked out once. */
  readonly scene: readonly string[];
  /** Where it may be a curve along the shape (`ComponentKind.curves`), reading `along`: the properties it is kept as, from end to end. */
  readonly curve?: readonly string[];
  /** The motions linked on the entity, by the words a formula reads them by. */
  readonly racks: RackWords;
  /** The shape's other values a formula may read, by key. */
  readonly others: readonly { readonly key: string; readonly label: string; readonly unit: Unit }[];
  /** What it is measured in. */
  readonly unit: Unit;
}

/**
 * `property` as a value that may be a formula, with what is there to read: a value of a shape a group's copies hold
 * (each copy's own numbers, the shape's other values), a knob of a group's layout (the copy's numbers, the layout's
 * other knobs: a radius by `index` is a spiral), or a value of one shape (its other values, and nothing of copies,
 * for it is not one). Undefined for anything else: a group's place, which no copy reads.
 */
export function formulaAt(definition: EntityDefinition, property: string, registry: Registry): FormulaAt | undefined {
  const at = foundAt(definition, property, registry);
  return at === undefined ? undefined : { ...at, functions: { ...registry.functions, ...at.root.functions } };
}
/** The words its motions are read by, kept for the definition and the motions known: neither is changed in place, and every value shown asks. */
const WORDS = new WeakMap<EntityDefinition, { readonly known: Registry["expressions"]; readonly words: RackWords }>();
function wordsOf(definition: EntityDefinition, registry: Registry): RackWords {
  const kept = WORDS.get(definition);
  if (kept !== undefined && kept.known === registry.expressions) return kept.words;
  const words = rackWords(definition.racks ?? {}, registry, { ...definition.nodes, ...definition.rules }, rulesOfEach(definition.rules, definition.arrangements));
  WORDS.set(definition, { known: registry.expressions, words });
  return words;
}
function foundAt(definition: EntityDefinition, property: string, registry: Registry): Omit<FormulaAt, "functions"> | undefined {
  const components = definition.components ?? {};
  const component = Object.keys(components).filter((name) => property.startsWith(`${name}.`)).sort((a, b) => b.length - a.length)[0];
  const use = component === undefined ? undefined : components[component];
  if (component === undefined || use?.made === undefined) return undefined;
  const group = use.made;
  const root = definition.arrangements?.[group];
  if (root === undefined) return undefined;
  const key = property.slice(component.length + 1);
  const racks = wordsOf(definition, registry);
  // A layout's knob written as a formula is no property of the group's path (nothing can drive it, for each copy has its own): found as it would be were it a number.
  const control = controlsOf(group, use.kind === "path" ? numbered(root) : root, registry).find((one) => one.component === component);
  const slot = control?.slots.find((one) => one.property === key);
  if (control === undefined || slot === undefined) return undefined;
  const label = slot.kind.label ?? key;
  const unit = unitOf(slot.kind);
  const kept = slot.opens === undefined ? readAt(root, slot.at) : undefined;
  const written: Formula = typeof kept === "number" || typeof kept === "string" ? kept : slot.kind.rest;
  const curves = registry.components?.[use.kind === "each" ? use.of ?? "" : use.kind]?.curves;
  const curve = curves?.[key] !== undefined ? { curve: Array.from({ length: curves[key]! }, (_, k) => pointOf(key, k + 1)) } : {};
  // What it sends is read of what was sent, never as a value it has: most have none.
  const valuesOf = () => control.slots.filter((one) => one.property !== key && one.key !== SENDS && one.of === "values" && one.at[0] !== "path").map((one) => ({ key: one.property, label: one.property, unit: unitOf(one.kind) }));
  // A place, turn, scale or opacity of a group or of one shape: one number, whatever copy reads it.
  if (slot.opens === undefined && slot.at.at(-2) === "path") {
    const holder = readAt(root, slot.at.slice(0, -2)) as { readonly count?: unknown; readonly path?: PathSettings } | undefined;
    const is = holder?.path?.formulas?.[slot.key]?.is;
    const beside = control.slots.filter((one) => one.at.at(-2) === "path" && one.key !== slot.key && one.at.length === slot.at.length && (Object.hasOwn(PATH_RESTS, one.key) || typeof readAt(root, one.at) === "number"));
    const given: Record<string, number> = { ...PATH_RESTS, ...(typeof holder?.count === "number" ? { count: holder.count } : {}) };
    for (const [name, value] of Object.entries(holder?.path ?? {})) if (typeof value === "number") given[name] = value;
    delete given[slot.key];
    const others = [...(typeof holder?.count === "number" ? [{ key: "count", label: "count", unit: "" as const }] : []), ...beside.map((one) => ({ key: one.key, label: one.key, unit: unitOf(one.kind) }))];
    // Held by the copies of a group, each works it out for itself.
    const { count: of, words, life } = heldIn(root, slot.at, registry);
    return { property, group, root, component, key, label, unit, written: is ?? (typeof kept === "number" ? kept : slot.kind.rest), copies: of > 1 ? Array.from({ length: of }, (_, i) => String(i)) : [component], words: words.filter((word) => !Object.hasOwn(given, word)), context: "place", scene: SENSE_WORDS, racks, others, given, at: slot.at, ...(life === undefined ? {} : { life }) };
  }
  if (use.kind === "each") {
    // One a library shape has no knob for is found too: written, the shape is written out, as a number set there does (`withControl`).
    if (!isArrangement(root) || slot.of !== "values") return undefined;
    // The copies of the shape itself, by the names an arrangement gives them: `ring 3 bar`, and in a group that is
    // itself one of several, `ring 3 inner 2 dot`.
    const [, down] = new RegExp(`^${escaped(group)} › (.+) \\(each\\)$`).exec(component) ?? [];
    if (down === undefined) return undefined;
    const parts = down.split(" › ");
    const named = new RegExp(`^${escaped(group)} ${parts.map((part) => `(\\d+) ${escaped(part)}`).join(" ")}$`);
    const copies = Object.keys(components)
      .map((name) => ({ name, at: named.exec(name)?.slice(1).map(Number) }))
      .filter((one): one is { name: string; at: number[] } => one.at !== undefined && components[one.name]!.made === group)
      .sort((a, b) => a.at.findIndex((n, k) => n !== b.at[k]) === -1 ? 0 : a.at[a.at.findIndex((n, k) => n !== b.at[k])]! - b.at[a.at.findIndex((n, k) => n !== b.at[k])]!)
      .map((one) => one.name);
    if (copies.length === 0) return undefined;
    // In a group that is itself a copy, which copy that one is can be read too.
    const words = copies.length > 1 ? [...COPY_WORDS, ...(emitsAt(root, slot.at) ? EMITTED : []), ...(parts.length > 1 ? PARENT_WORDS : [])] : [];
    return { property, group, root, component, key, label, unit, written, copies, words, context: "copies", racks, scene: copies.length > 1 ? [...SENSE_WORDS, NEAR, ...FAR_WORDS] : SENSE_WORDS, others: slot.at.at(-2) === "knobs" ? [] : valuesOf(), ...curve };
  }
  if (use.kind === "path") {
    // A knob of a layout: every copy works it out for itself. How an emitter throws is one number for all it throws, and reads the others that are written as numbers.
    if (!isArrangement(root) || slot.of !== "knobs") return undefined;
    const { count, words, life } = heldIn(root, slot.at, registry);
    const beside = control.slots.filter((one) => one.of === "knobs" && one.part === slot.part && one.key !== slot.key && (slot.at.at(-2) !== "emits" || typeof readAt(root, one.at) === "number"));
    const others = beside.map((one) => ({ key: one.key, label: one.key, unit: unitOf(one.kind) }));
    const given = Object.fromEntries(beside.map((one) => [one.key, readAt(root, one.at) ?? one.kind.rest]).filter(([, value]) => typeof value === "number")) as Record<string, number>;
    // What lays out rooms does so once: it reads nothing that moves.
    const uses = readAt(root, slot.at.slice(0, -2)) as { readonly use?: string } | undefined;
    const still = uses?.use !== undefined && registry.entries?.[uses.use]?.container !== undefined;
    return { racks, scene: still ? [] : SENSE_WORDS, given, at: slot.at, property, group, root, component, key, label, unit, written, copies: Array.from({ length: count }, (_, i) => String(i)), words, ...(life === undefined ? {} : { life }), context: "layout", others };
  }
  // One shape, the group's whole: its own values, or its library entry's knob.
  if (component !== group || isArrangement(root) || slot.of !== "values" || slot.at[0] === "path") return undefined;
  return { property, group, root, component, key, label, unit, written, copies: [component], words: [], context: "one", racks, scene: SENSE_WORDS, others: slot.at[0] === "knobs" ? [] : valuesOf(), ...curve };
}
/** `root` with its layouts' knobs that are formulas left out, so each is found where a number would be. */
function numbered(root: ArrangementRoot): ArrangementRoot {
  if (!isArrangement(root)) return root;
  const still = (all: object) => Object.fromEntries(Object.entries(all).filter(([, value]) => typeof value === "number"));
  const walk = (thing: unknown): unknown => {
    if (Array.isArray(thing)) return thing.map(walk);
    if (typeof thing !== "object" || thing === null) return thing;
    return Object.fromEntries(Object.entries(thing).map(([key, value]) => {
      if (key === "path" || key === "functions") return [key, value];
      // What it throws on is there to be found, whatever is written.
      if (key === "emits") return [key, { life: 1, ...((value as Emits).on === undefined ? {} : { on: 0 }), ...still(value as Emits) }];
      return [key, key === "knobs" ? still(value as object) : walk(value)];
    }));
  };
  return walk(root) as ArrangementRoot;
}
/** Whether what is written at `at` is in something an emitter throws. */
const emitsAt = (root: ArrangementRoot, at: readonly (string | number)[]): boolean => at.some((_, k) => (readAt(root, at.slice(0, k)) as { readonly emits?: unknown } | undefined)?.emits !== undefined);
/** What bends a curve where a value of it reads it: how far along. */
const ALONG_CURVE: readonly string[] = [...COPY_WORDS, "i", "t", "u"];
/** The copies that each work out for themselves what is written at `at`: how many, what they know of themselves, and how long each lives where they are thrown. */
function heldIn(root: ArrangementRoot, at: readonly (string | number)[], registry: Registry): { readonly count: number; readonly words: readonly string[]; readonly life?: number } {
  const levels = at.flatMap((key, k) => {
    const level = key === "each" || key === "steps" ? (readAt(root, at.slice(0, k)) as Made | undefined) : undefined;
    return level !== undefined && isArrangement(level) ? [level] : [];
  });
  const [thrower] = levels.filter((level) => level.emits !== undefined).slice(-1);
  // A curve with nothing along it is one thing, not the copies it is traced through: a ring's radius is one number.
  const written = readAt(root, at);
  const bent = typeof written === "string" && namesIn(withOwn(written, { ...registry.functions, ...root.functions })).some((name) => ALONG_CURVE.includes(name));
  const last = levels.filter((level) => bent || !isPlainCurve(level, registry)).at(-1);
  const count = last === undefined ? 1 : atCount(last);
  const words = [...(count > 1 ? COPY_WORDS : []), ...(thrower === undefined ? [] : EMITTED), ...(levels.length > 1 ? PARENT_WORDS : [])];
  return { count, words, ...(thrower === undefined ? {} : { life: typeof thrower.emits!.life === "number" ? thrower.emits!.life : 1 }) };
}
/** How many copies a layout makes, at rest. */
function atCount({ count }: Arrangement): number {
  try {
    return Math.max(1, Math.round(evaluate(count, {})));
  } catch {
    return 1;
  }
}
/** What copy `i` of `count` knows of itself at rest, as the engine would tell it: thrown, it is as far through its life as it is through the copies. */
function copyAtRest(at: FormulaAt, i: number, count: number): Record<string, number> {
  const known: Record<string, number> = { ...SENSES_AT_REST, ...Object.fromEntries([...at.racks.keys()].map((word) => [word, 0])) };
  if (at.words.length === 0 && at.at?.includes("steps") !== true) return known;
  const copy = { i, n: count, t: i / count, u: count > 1 ? i / (count - 1) : 0, index: i, count, position: i / count, hash: evaluate("hash(i)", { i }) };
  Object.assign(known, copy);
  if (at.words.includes("parent.index")) Object.assign(known, { "parent.index": 0, "parent.count": 1, "parent.position": 0 });
  if (at.life !== undefined) Object.assign(known, { age: (i / count) * at.life, life: at.life, throw: i });
  return known;
}
const readAt = (from: unknown, at: readonly (string | number)[]): unknown => at.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], from);
function writtenAt(from: unknown, at: readonly (string | number)[], value: unknown): unknown {
  const [first, ...rest] = at;
  if (first === undefined) return value;
  const next = writtenAt((from as Record<string | number, unknown> | undefined)?.[first], rest, value);
  if (Array.isArray(from)) return from.map((one, i) => (i === first ? next : one));
  return { ...(from as object | undefined), [first]: next };
}
/** The group's root with `formula` written at `at`. */
function rootWith(at: FormulaAt, root: ArrangementRoot, formula: Formula, registry: Registry): ArrangementRoot | undefined {
  if (at.at === undefined) return withControl(at.group, root, at.component, at.key, formula, registry);
  if (at.context !== "place") return writtenAt(root, at.at, formula) as ArrangementRoot;
  // A place is kept as its number, with the formula that gave it beside it.
  const [where, name] = [at.at.slice(0, -1), String(at.at.at(-1))];
  const path = (readAt(root, where) ?? {}) as PathSettings;
  const { [name]: _was, ...rest } = path.formulas ?? {};
  const gave = typeof formula === "number" ? formula : placeGives(formula, { ...copyAtRest(at, 0, at.copies.length), ...at.given }, at.functions);
  const formulas = typeof formula === "number" ? rest : { ...rest, [name]: { is: formula, gave } };
  const { formulas: _had, ...bare } = path;
  return writtenAt(root, where, { ...bare, [name]: gave, ...(Object.keys(formulas).length === 0 ? {} : { formulas }) }) as ArrangementRoot;
}
/** What a place's formula comes to, from the group's count and its other numbers. */
function placeGives(formula: string, given: Readonly<Record<string, number>>, functions: ArrangementRoot["functions"]): number {
  const value = evaluate(withOwn(formula, functions), given);
  if (!Number.isFinite(value)) throw new Error("it does not come to a number");
  return value;
}

/**
 * `definition` with every place written as a formula worked out again: a count changed, or another of the group's
 * numbers, and what reads it follows. One whose number was since set by hand (dragged on the scene) is a number
 * again; one that can no longer be worked out keeps what it last gave.
 */
export function settled(definition: EntityDefinition, known?: OwnFunctions): EntityDefinition {
  let changed = false;
  const walk = (thing: unknown, functions: ArrangementRoot["functions"]): unknown => {
    if (Array.isArray(thing)) {
      const next = thing.map((one) => walk(one, functions));
      return next.some((one, i) => one !== thing[i]) ? next : thing;
    }
    if (typeof thing !== "object" || thing === null) return thing;
    let out = thing as Record<string, unknown>;
    for (const [key, value] of Object.entries(out)) {
      if (key === "path" || key === "formulas" || key === "functions") continue;
      const next = walk(value, functions);
      if (next !== value) out = { ...out, [key]: next };
    }
    const path = out.path as PathSettings | undefined;
    if (path?.formulas === undefined) return out;
    const numbers: Record<string, number> = { ...SENSES_AT_REST, ...PATH_RESTS, ...(typeof out.count === "number" ? { count: out.count } : {}) };
    for (const [name, value] of Object.entries(path)) if (typeof value === "number") numbers[name] = value;
    const next: Record<string, unknown> = { ...path };
    const formulas: Record<string, { is: string; gave: number }> = {};
    for (const [name, { is, gave }] of Object.entries(path.formulas)) {
      if ((path as Record<string, unknown>)[name] !== gave) continue;
      const { [name]: _own, ...others } = numbers;
      let now = gave;
      try {
        now = placeGives(is, others, functions);
      } catch {
        now = gave;
      }
      next[name] = now;
      formulas[name] = { is, gave: now };
    }
    if (JSON.stringify(formulas) === JSON.stringify(path.formulas)) return out;
    changed = true;
    const { formulas: _had, ...bare } = next;
    return { ...out, path: Object.keys(formulas).length === 0 ? bare : { ...bare, formulas } };
  };
  const arrangements = Object.fromEntries(Object.entries(definition.arrangements ?? {}).map(([name, root]) => [name, walk(root, { ...known, ...root.functions }) as ArrangementRoot]));
  return changed ? { ...definition, arrangements } : definition;
}
type Range = readonly [number, number];
const ANY: Range = [-Infinity, Infinity];
/**
 * The least and the most a formula may come to as the scene runs: what a person does, a motion, a wave and a scatter go
 * from 0 to 1, and what has no ends (time, a place) may be anything.
 */
function rangeOf(e: Expr): Range {
  const of = (...all: number[]): Range => (all.some(Number.isNaN) ? ANY : [Math.min(...all), Math.max(...all)]);
  if ("num" in e) return [e.num, e.num];
  if ("name" in e) {
    if (Object.hasOwn(CONSTANTS, e.name)) return [CONSTANTS[e.name]!, CONSTANTS[e.name]!];
    if (/\.d[xy]$/.test(e.name)) return ANY;
    return e.name === "time" || e.name === "beat" || e.name === "tempo" || /\.(ago|x|y|far)$/.test(e.name) || e.name === "age" || e.name === "throw" ? [0, Infinity] : [0, 1];
  }
  if ("motion" in e) return [0, 1];
  if ("not" in e) return [0, 1];
  if ("neg" in e) return of(...rangeOf(e.neg).map((x) => -x));
  if ("op" in e) {
    const [[a, b], [c, d]] = [rangeOf(e.a), rangeOf(e.b)];
    if (e.op === "+") return of(a + c, b + d);
    if (e.op === "-") return of(a - d, b - c);
    if (e.op === "*") return of(...[a * c, a * d, b * c, b * d].map((x, k) => (Number.isNaN(x) && [a, a, b, b][k] === 0 ? 0 : x)));
    if (e.op === "/") return c <= 0 && d >= 0 ? ANY : of(a / c, a / d, b / c, b / d);
    if (e.op === "%") return [0, Math.max(Math.abs(c), Math.abs(d))];
    if (e.op === "^") return a >= 0 ? of(a ** c, a ** d, b ** c, b ** d) : ANY;
    return [0, 1];
  }
  const [x = ANY, y = ANY, z = ANY] = e.args.map(rangeOf);
  switch (e.call) {
    case "sin": case "cos": return [-1, 1];
    case "wave": case "tri": case "saw": case "pulse": case "fract": case "hash": case "step": return [0, 1];
    case "min": return [Math.min(x[0], y[0]), Math.min(x[1], y[1])];
    case "max": return [Math.max(x[0], y[0]), Math.max(x[1], y[1])];
    case "clamp": return [Math.max(x[0], y[0]), Math.min(x[1], z[1])];
    case "mix": return of(...x, ...y);
    case "abs": return [0, Math.max(Math.abs(x[0]), Math.abs(x[1]))];
    case "sqrt": return [0, Math.sqrt(Math.max(0, x[1]))];
    case "floor": case "ceil": case "round": return [Math.floor(x[0]), Math.ceil(x[1])];
    case "thrown": return x;
    // Nothing sent, it is 0; many at once, any number of them.
    case "sum": return [Math.min(0, x[0] * Infinity || 0), Math.max(0, x[1] * Infinity || 0)];
    case "most": case "least": return [Math.min(0, x[0]), Math.max(0, x[1])];
    case "arrives": return [0, 1];
    default: return ANY;
  }
}
/**
 * `definition` with room in each emitter for the most its rate and its life may come to, by what is written or by what
 * is linked to them: one that throws faster than its copies can keep in the air would not. Never fewer copies than it had.
 */
export function roomed(definition: EntityDefinition, registry: Registry): EntityDefinition {
  const moves = Object.values(definition.racks ?? {}).flatMap((rack) => (isBehaviour(rack) ? rack.moves : []));
  const arrangements: Record<string, ArrangementRoot> = {};
  for (const [group, root] of Object.entries(definition.arrangements ?? {})) {
    if (!JSON.stringify(root).includes('"emits"')) continue;
    let next = root;
    for (const { component, slots } of controlsOf(group, numbered(root), registry)) {
      const found = slots.find(({ at }) => at.at(-2) === "emits");
      if (found === undefined) continue;
      const holder = found.at.slice(0, -2);
      const { count, emits } = readAt(next, holder) as Arrangement;
      if (typeof count !== "number" || emits === undefined) continue;
      /** The most `key` may come to: past what its row goes to only where it is a number, or bounded, that does. */
      const most = (key: "rate" | "life"): number => {
        const { kind } = slots.find((slot) => slot.key === key && slot.at.at(-2) === "emits")!;
        const written = emits[key] ?? 0;
        const more = moves.reduce((sum, { to, scale }) => (to === `${component}.${key}` ? sum + Math.max(0, scale ?? 1) : sum), 0);
        const top = typeof written === "number" ? written : rangeOf(parseFormula(withOwn(written, { ...registry.functions, ...root.functions })))[1];
        return Number.isFinite(top) ? top + more : kind.range!.max;
      };
      // With numbers alone it has what it was given.
      const moved = (["rate", "life"] as const).some((key) => typeof emits[key] === "string" || moves.some(({ to }) => to === `${component}.${key}`));
      if (!moved || emits.rate === undefined) continue;
      const asks = Math.min(THROWN_AT_MOST, Math.ceil(most("rate") * most("life") - 1e-6));
      if (asks > count) next = writtenAt(next, [...holder, "count"], asks) as ArrangementRoot;
    }
    if (next !== root) arrangements[group] = next;
  }
  return Object.keys(arrangements).length === 0 ? definition : { ...definition, arrangements: { ...definition.arrangements, ...arrangements } };
}
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What is typed, as it is kept: a plain number a number, anything else a formula, spaces a keyboard puts in for its own reasons gone. */
export function tidied(text: string): Formula {
  const clean = text.replace(/[\u00a0\u2000-\u200b\u202f\u3000]/g, " ").replace(/[\u2212\u2013\u2014]/g, "-").replace(/\u00d7/g, "*").replace(/\u00f7/g, "/").replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ (?=[),])/g, "").trim();
  return /^-?(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : clean;
}

/** `definition` with the value at `at` written as `formula`. */
export function withFormula(definition: EntityDefinition, at: FormulaAt, formula: Formula, registry: Registry): EntityDefinition {
  const root = rootWith(at, definition.arrangements![at.group]!, formula, registry);
  return root === undefined ? definition : { ...definition, arrangements: { ...definition.arrangements, [at.group]: root } };
}

/** Whether `formula` at `at` is a curve along the shape. */
export const isCurve = (at: FormulaAt, formula: Formula, functions: ArrangementRoot["functions"] = at.functions): boolean => at.curve !== undefined && typeof formula === "string" && namesIn(withOwn(formula, functions)).includes(ALONG_SHAPE);

/** What `formula` at `at` gives each copy (one number for a shape that is not one of several), worked out as the scene would; throws, saying why, where it cannot be. */
export function across(at: FormulaAt, formula: Formula, registry: Registry, functions: ArrangementRoot["functions"] = at.functions): number[] {
  if (typeof formula === "string" && formula.trim() === "") throw new Error("nothing is written");
  if (at.context === "place") {
    if (typeof formula === "number") return at.copies.map(() => formula);
    const gives = at.copies.map((_, i) => placeGives(formula, { ...copyAtRest(at, i, at.copies.length), ...at.given }, functions));
    // Made, for what only the scene would refuse: a motion's setting it has not.
    arrange(at.group, { ...rootWith(at, at.root, formula, registry)!, ...(functions === undefined ? {} : { functions }) } as ArrangementRoot, registry, at.racks);
    return gives;
  }
  const { functions: _had, ...bare } = rootWith(at, at.root, formula, registry)!;
  const root = (functions === undefined ? bare : { ...bare, functions }) as ArrangementRoot;
  const made = arrange(at.group, root, registry, at.racks);
  const restOf = (value: unknown): number => (typeof value === "number" ? value : (value as { readonly rest?: number } | undefined)?.rest ?? 0);
  // A curve: what it is along the shape, for the copy in the middle.
  if (isCurve(at, formula, functions)) {
    const middle = made[at.copies[Math.floor(at.copies.length / 2)]!];
    return at.curve!.map((point) => restOf(middle?.properties?.[point]));
  }
  if (at.context !== "layout") return at.copies.map((name) => restOf(made[name]?.properties?.[at.key]));
  // A layout's knob is not kept on anything made: worked out here as a copy would, from its numbers and the other knobs.
  if (typeof formula === "number") return at.copies.map(() => formula);
  const text = withOwn(formula, functions);
  const others = at.given ?? {};
  const count = at.copies.length;
  return at.copies.map((_, i) => {
    const known = copyAtRest(at, i, count);
    return evaluate(text, { ...known, ...others, ...(known.count === undefined ? {} : { count }) });
  });
}

/** Why `formula` cannot be a value at `at`, in a few words; undefined where it can. */
export function refusal(at: FormulaAt, formula: Formula, registry: Registry, functions?: ArrangementRoot["functions"]): string | undefined {
  try {
    across(at, formula, registry, functions);
    return undefined;
  } catch (error) {
    return said(error instanceof Error ? error.message : String(error));
  }
}
/** An engine's refusal, as short as it can be said under a field. */
export const said = (message: string): string =>
  message
    .replace(/^the formula "[^"]*" (cannot be read: |reads |gives )?/, "")
    .replace(/, which is not known here.*$/, " is not known here")
    .replace(/^"([^"]+)" is not expected here$/, "$1 is not expected here");

/** A name a formula may use at `at`: what it is, and for a function how many values it takes. */
export interface Named {
  readonly name: string;
  readonly of: "copy" | "scene" | "value" | "selector" | "own" | "motion" | "named" | "function" | "constant" | "sent";
  readonly takes?: number;
  /** What it is written as where it is put in, if not its name: a motion with what plays it. */
  readonly text?: string;
}
const ARRIVES = "arrives";
const OF_SENT: ReadonlySet<string> = new Set([...OVER_SENT, ARRIVES]);
/** Whether what shapes send may be read there: by a shape, wherever it reads the scene; no layout or group is at one place to hear it from. */
const readsWhatIsSent = (at: FormulaAt): boolean => at.scene.length > 0 && at.curve === undefined && (at.context === "copies" || at.context === "one");
/** Whether the caret, at `to`, is inside a call worked out for each thing sent. */
export function overSentAt(text: string, to: number): boolean {
  const open: boolean[] = [];
  for (const [part] of text.slice(0, to).matchAll(/([A-Za-z_]\w*)?\s*\(|\)/g)) {
    if (part === ")") open.pop();
    else open.push((OVER_SENT as readonly string[]).includes(/^\w*/.exec(part)![0]));
  }
  return open.includes(true);
}
/** `name`, one of what is sent, as it is put in at `at`: inside a call over it as it is, elsewhere with one around it, so it is whole. */
export function sentText(name: string, text: string, at: number): string {
  if ((OVER_SENT as readonly string[]).includes(name)) return overSentAt(text, at) ? "sent.strength" : `${name}(sent.strength)`;
  const it = name === ARRIVES ? `${ARRIVES}(200)` : name;
  return overSentAt(text, at) ? it : name === ARRIVES ? `sum(sent.strength * ${it})` : `most(${it})`;
}
/** A copy's place is the layout's to give, not a value written on the shape: a neighbour's is not read. */
const PLACES: readonly string[] = ["x", "y", "angle", "scale", "opacity"];
/** Every name known at `at`, those nearest to hand first: the copy's, the shape's other values, one's own functions, the library's, the constants. */
export function namesAt(at: FormulaAt): Named[] {
  return [
    ...(at.curve === undefined ? [] : [{ name: ALONG_SHAPE, of: "copy" as const }]),
    ...at.words.map((name) => ({ name, of: "copy" as const })),
    ...at.scene.map((name) => ({ name, of: "scene" as const })),
    ...at.others.map(({ key }) => ({ name: key, of: "value" as const })),
    // A neighbour's values, where there is one: a copy among several, reading what the shape has.
    ...(at.context === "copies" && at.words.length > 0 ? NEIGHBOURS.filter((which) => which !== "nearest" || !at.words.includes("parent.index")).flatMap((which) => at.others.filter(({ key }) => !PLACES.includes(key)).map(({ key }) => ({ name: `${which}.${key}`, of: "selector" as const }))) : []),
    // One of a component's, made for it alone, is named by it too ("part-3 early"): no formula can write that.
    ...Object.entries(at.functions).filter(([name]) => /^\w+$/.test(name)).map(([name, fn]) => ({ name, of: "own" as const, takes: fn.params.length })),
    ...(at.scene.length === 0 ? [] : [...at.racks].filter(([name, ref]) => !name.includes(".") || at.racks.get(name.split(".")[0]!) !== ref).map(([name, ref]) => ({ name, of: "named" as const, ...(typeof ref === "string" ? {} : { text: `one(${name}, ${at.words.length > 0 ? "i" : 0})` }) }))),
    ...(readsWhatIsSent(at) ? [...OVER_SENT, ARRIVES, ...SENT_WORDS].map((name) => ({ name, of: "sent" as const })) : []),
    ...Object.entries(FUNCTIONS).filter(([name]) => !OF_SENT.has(name)).map(([name, fn]) => ({ name, of: "function" as const, takes: fn.arity })),
    ...Object.keys(CONSTANTS).map((name) => ({ name, of: "constant" as const })),
  ];
}

/** Every motion of the library as a name to write: its word, and what it is first written as, `swell(hold)`. */
export function motionNames(registry: Registry): Named[] {
  const seen = new Set<string>();
  return [...motionWords(registry).values()].flatMap((name) => {
    // A state is made with its arrows, never written; one that goes by where a thing is, is linked.
    if (seen.has(name) || name === "state" || registry.expressions![name]!.measured !== undefined) return [];
    seen.add(name);
    return [{ name: wordsOfMotion(name, registry.expressions![name]!)[0]!, of: "motion" as const, text: firstCall(name, registry) }];
  });
}
/** The motion `behaviour` as it is first written, played by what suits it: `swell(hold)`. */
export function firstCall(behaviour: string, registry: Registry): string {
  const one = registry.expressions![behaviour]!;
  const port = playedInput(one);
  const takes = port === undefined ? undefined : one.takes?.[port];
  const plays = port !== undefined && (typeof one.inputs[port] === "string" || typeof takes === "string");
  return `${wordsOfMotion(behaviour, one)[0]}(${!plays ? "" : (typeof takes === "string" ? takes : inputShape(one.inputs[port]!)) === "moment" ? "tap" : "hold"})`;
}

/** The group's functions with `name` as `fn`, or without it. */
export function withFunction(definition: EntityDefinition, group: string, name: string, fn: OwnFunction | undefined): EntityDefinition {
  const root = definition.arrangements?.[group];
  if (root === undefined) return definition;
  const { [name]: _was, ...rest } = root.functions ?? {};
  const functions = fn === undefined ? rest : { ...root.functions, [name]: fn };
  const { functions: _had, ...bare } = root;
  return { ...definition, arrangements: { ...definition.arrangements, [group]: (Object.keys(functions).length === 0 ? bare : { ...bare, functions }) as ArrangementRoot } };
}

/** What a function's key puts in a formula: its name with something in every place, `first` in the one worked on. */
export function callOf(name: string, takes: number, first: string): { readonly text: string; readonly from: number; readonly to: number } {
  const rest: Readonly<Record<string, readonly string[]>> = { pow: ["2"], min: ["1"], max: ["0"], clamp: ["0", "1"], atan2: ["1"] };
  const args = name === "mix" ? ["0", "1", first] : name === "step" ? ["0.5", first] : [first, ...(rest[name] ?? Array.from({ length: Math.max(0, takes - 1) }, () => "1"))].slice(0, Math.max(takes, 1));
  const at = args.indexOf(first);
  const before = `${name}(${args.slice(0, at).map((arg) => `${arg}, `).join("")}`;
  return { text: `${name}(${args.join(", ")})`, from: before.length, to: before.length + first.length };
}

/**
 * `text` with `name` put in at the selection `from` to `to`, so the formula is whole after every press: after a value it
 * multiplies, and a function comes with something in every place, the first selected (or what was selected, wrapped).
 */
export function inserted(text: string, from: number, to: number, name: string, takes?: number, first = "position"): { readonly text: string; readonly from: number; readonly to: number } {
  const [before, chosen, after] = [text.slice(0, from), text.slice(from, to), text.slice(to)];
  const join = /[\w.)]\s*$/.test(before) ? (/\s$/.test(before) ? "* " : " * ") : "";
  const tail = /^\s*[\w.(]/.test(after) ? " * " : "";
  const start = before.length + join.length;
  if (takes === undefined) return { text: before + join + name + tail + after, from: start + name.length, to: start + name.length };
  const call = callOf(name, takes, chosen === "" ? first : chosen);
  const end = start + call.text.length;
  return { text: before + join + call.text + tail + after, ...(chosen === "" ? { from: start + call.from, to: start + call.to } : { from: end, to: end }) };
}

/** How a value is shown where its row is in pixels (a circle's width over its radius): shown = base + per × kept. */
export interface Shown {
  readonly per: number;
  readonly base: number;
  /** What its row calls it there: a circle's size is its width. */
  readonly label?: string;
}
const plainly = (shown: Shown | undefined): boolean => shown === undefined || shown.per === 0 || (shown.per === 1 && shown.base === 0);
const WRAPPED = /^\(\((.*)\) - (-?[\d.]+)\) \/ (-?[\d.]+)$|^\((.*)\) \/ (-?[\d.]+)$/;
/** What is typed in the row's own measure, as it is kept in the engine's. */
export function keptAs(typed: Formula, shown: Shown | undefined): Formula {
  if (plainly(shown)) return typed;
  const { per, base } = shown!;
  if (typeof typed === "number") return +((typed - base) / per).toFixed(4);
  return base === 0 ? `(${typed}) / ${per}` : `((${typed}) - ${base}) / ${per}`;
}
/** What is kept, as its row reads: what was typed if it was typed in this measure, else the kept formula brought into it. */
export function shownAs(kept: Formula, shown: Shown | undefined): Formula {
  if (plainly(shown)) return kept;
  const { per, base } = shown!;
  if (typeof kept === "number") return +(base + per * kept).toFixed(3);
  const found = WRAPPED.exec(kept);
  if (found !== null) {
    const [typed, b, p] = found[1] !== undefined ? [found[1], Number(found[2]), Number(found[3])] : [found[4]!, 0, Number(found[5])];
    if (p === per && b === base) return typed;
  }
  return base === 0 ? `${per} * (${kept})` : `${base} + ${per} * (${kept})`;
}
