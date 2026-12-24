// A value as a formula (docs/mockups/formula-values.html): any property of a
// shape in a group is a number, or a formula of which copy it is (`index`,
// `count`, `position`), of the shape's other values and of the group's
// functions. Data in and data out: where a value is written, what it gives
// each copy, what may be read there.

import { arrange, CONSTANTS, controlName, controlsOf, evaluate, withOwn, controlWritten, COPY_WORDS, NEIGHBOURS, copyCentres, FUNCTIONS, isArrangement, withControl, type ArrangementRoot, type EntityDefinition, type Formula, type OwnFunction, type Registry } from "../../src/scene/index.ts";

/** A value that may be a formula: a property of what a group's copies hold. */
export interface FormulaAt {
  /** The property, as the views name it. */
  readonly property: string;
  readonly group: string;
  readonly root: ArrangementRoot;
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
  /** How it is worked out: a shape's value a copy at a time, a layout's knob (read by every copy), or one shape's own. */
  readonly context: "copies" | "layout" | "one";
  /** For a layout's knob, where it is written, down from the group's root. */
  readonly at?: readonly (string | number)[];
  /** For a layout's knob, its other knobs that are numbers, as they are. */
  readonly given?: Readonly<Record<string, number>>;
  /** The shape's other values a formula may read, by key. */
  readonly others: readonly { readonly key: string; readonly label: string }[];
}

/**
 * `property` as a value that may be a formula, with what is there to read: a value of a shape a group's copies hold
 * (each copy's own numbers, the shape's other values), a knob of a group's layout (the copy's numbers, the layout's
 * other knobs: a radius by `index` is a spiral), or a value of one shape (its other values, and nothing of copies,
 * for it is not one). Undefined for anything else: a group's place, which no copy reads.
 */
export function formulaAt(definition: EntityDefinition, property: string, registry: Registry): FormulaAt | undefined {
  const components = definition.components ?? {};
  const component = Object.keys(components).filter((name) => property.startsWith(`${name}.`)).sort((a, b) => b.length - a.length)[0];
  const use = component === undefined ? undefined : components[component];
  if (component === undefined || use?.made === undefined) return undefined;
  const group = use.made;
  const root = definition.arrangements?.[group];
  if (root === undefined) return undefined;
  const key = property.slice(component.length + 1);
  // A layout's knob written as a formula is no property of the group's path (nothing can drive it, for each copy has its own): found as it would be were it a number.
  const control = controlsOf(group, use.kind === "path" ? numbered(root) : root, registry).find((one) => one.component === component);
  const slot = control?.slots.find((one) => one.property === key);
  if (control === undefined || slot === undefined) return undefined;
  const label = slot.kind.label ?? key;
  const kept = slot.opens === undefined ? readAt(root, slot.at) : undefined;
  const written: Formula = typeof kept === "number" || typeof kept === "string" ? kept : slot.kind.rest;
  const valuesOf = () => control.slots.filter((one) => one.property !== key && one.of === "values" && one.at[0] !== "path").map((one) => ({ key: one.property, label: one.property }));
  if (use.kind === "each") {
    if (!isArrangement(root) || slot.opens !== undefined || slot.of !== "values") return undefined;
    // The copies of the shape itself, by the names an arrangement gives them.
    const [, part] = new RegExp(`^${escaped(group)} › (.+) \\(each\\)$`).exec(component) ?? [];
    const count = copyCentres(root, registry).length;
    const copies = part === undefined || part.includes(" › ") ? [] : Array.from({ length: count }, (_, i) => `${group} ${i + 1} ${part}`).filter((name) => Object.hasOwn(components, name));
    if (copies.length === 0) return undefined;
    return { property, group, root, component, key, label, written, copies, words: copies.length > 1 ? COPY_WORDS : [], context: "copies", others: valuesOf() };
  }
  if (use.kind === "path") {
    // A knob of the layout, at the top of the group: every copy works it out for itself.
    if (!isArrangement(root) || slot.of !== "knobs" || component !== controlName.path(group)) return undefined;
    const count = copyCentres(root, registry).length;
    const beside = control.slots.filter((one) => one.of === "knobs" && one.part === slot.part && one.key !== slot.key);
    const others = beside.map((one) => ({ key: one.key, label: one.key }));
    const given = Object.fromEntries(beside.map((one) => [one.key, readAt(root, one.at) ?? one.kind.rest]).filter(([, value]) => typeof value === "number")) as Record<string, number>;
    return { given, at: slot.at, property, group, root, component, key, label, written, copies: Array.from({ length: count }, (_, i) => String(i)), words: count > 1 ? COPY_WORDS : [], context: "layout", others };
  }
  // One shape, the group's whole: its own values, or its library entry's knob.
  if (component !== group || isArrangement(root) || slot.of !== "values" || slot.at[0] === "path") return undefined;
  return { property, group, root, component, key, label, written, copies: [component], words: [], context: "one", others: slot.at[0] === "knobs" ? [] : valuesOf() };
}
/** `root` with its layouts' knobs that are formulas left out, so each is found where a number would be. */
function numbered(root: ArrangementRoot): ArrangementRoot {
  if (!isArrangement(root) || root.steps === undefined) return root;
  const steps = root.steps.map((step) => {
    const { knobs } = step as { readonly knobs?: Readonly<Record<string, Formula>> };
    return knobs === undefined ? step : { ...step, knobs: Object.fromEntries(Object.entries(knobs).filter(([, value]) => typeof value === "number")) };
  });
  return { ...root, steps } as ArrangementRoot;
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
const rootWith = (at: FormulaAt, root: ArrangementRoot, formula: Formula, registry: Registry): ArrangementRoot | undefined =>
  at.at !== undefined ? (writtenAt(root, at.at, formula) as ArrangementRoot) : withControl(at.group, root, at.component, at.key, formula, registry);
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

/** What `formula` at `at` gives each copy (one number for a shape that is not one of several), worked out as the scene would; throws, saying why, where it cannot be. */
export function across(at: FormulaAt, formula: Formula, registry: Registry, functions: ArrangementRoot["functions"] = at.root.functions): number[] {
  if (typeof formula === "string" && formula.trim() === "") throw new Error("nothing is written");
  const { functions: _had, ...bare } = rootWith(at, at.root, formula, registry)!;
  const root = (functions === undefined ? bare : { ...bare, functions }) as ArrangementRoot;
  const made = arrange(at.group, root, registry);
  const restOf = (value: unknown): number => (typeof value === "number" ? value : (value as { readonly rest?: number } | undefined)?.rest ?? 0);
  if (at.context !== "layout") return at.copies.map((name) => restOf(made[name]?.properties?.[at.key]));
  // A layout's knob is not kept on anything made: worked out here as a copy would, from its numbers and the other knobs.
  if (typeof formula === "number") return at.copies.map(() => formula);
  const text = withOwn(formula, functions);
  const others = at.given ?? {};
  const count = at.copies.length;
  return at.copies.map((_, i) => evaluate(text, { ...others, i, n: count, t: i / count, u: count > 1 ? i / (count - 1) : 0, index: i, count, position: i / count }));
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
  readonly of: "copy" | "value" | "selector" | "own" | "function" | "constant";
  readonly takes?: number;
}
/** A copy's place is the layout's to give, not a value written on the shape: a neighbour's is not read. */
const PLACES: readonly string[] = ["x", "y", "angle", "scale", "opacity"];
/** Every name known at `at`, those nearest to hand first: the copy's, the shape's other values, one's own functions, the library's, the constants. */
export function namesAt(at: FormulaAt): Named[] {
  return [
    ...at.words.map((name) => ({ name, of: "copy" as const })),
    ...at.others.map(({ key }) => ({ name: key, of: "value" as const })),
    // A neighbour's values, where there is one: a copy among several, reading what the shape has.
    ...(at.context === "copies" && at.words.length > 0 ? NEIGHBOURS.flatMap((which) => at.others.filter(({ key }) => !PLACES.includes(key)).map(({ key }) => ({ name: `${which}.${key}`, of: "selector" as const }))) : []),
    ...Object.entries(at.root.functions ?? {}).map(([name, fn]) => ({ name, of: "own" as const, takes: fn.params.length })),
    ...Object.entries(FUNCTIONS).map(([name, fn]) => ({ name, of: "function" as const, takes: fn.arity })),
    ...Object.keys(CONSTANTS).map((name) => ({ name, of: "constant" as const })),
  ];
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
