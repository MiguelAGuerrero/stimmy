// A value as a formula (docs/mockups/formula-values.html): any property of a
// shape in a group is a number, or a formula of which copy it is (`index`,
// `count`, `position`), of the shape's other values and of the group's
// functions. Data in and data out: where a value is written, what it gives
// each copy, what may be read there.

import { arrange, CONSTANTS, controlsOf, controlWritten, COPY_WORDS, copyCentres, FUNCTIONS, isArrangement, withControl, type ArrangementRoot, type EntityDefinition, type Formula, type OwnFunction, type Registry } from "../../src/scene/index.ts";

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
  /** The shape's other values a formula may read, by key. */
  readonly others: readonly { readonly key: string; readonly label: string }[];
}

/** `property` as a value that may be a formula; undefined for one that is not of a shape several copies hold. */
export function formulaAt(definition: EntityDefinition, property: string, registry: Registry): FormulaAt | undefined {
  const components = definition.components ?? {};
  const component = Object.keys(components).filter((name) => property.startsWith(`${name}.`)).sort((a, b) => b.length - a.length)[0];
  const use = component === undefined ? undefined : components[component];
  if (component === undefined || use?.kind !== "each" || use.made === undefined) return undefined;
  const group = use.made;
  const root = definition.arrangements?.[group];
  if (root === undefined || !isArrangement(root)) return undefined;
  const key = property.slice(component.length + 1);
  const control = controlsOf(group, root, registry).find((one) => one.component === component);
  const slot = control?.slots.find((one) => one.property === key);
  if (control === undefined || slot === undefined || slot.opens !== undefined || slot.of !== "values") return undefined;
  // The copies of the shape itself, by the names an arrangement gives them.
  const [, part] = new RegExp(`^${escaped(group)} › (.+) \\(each\\)$`).exec(component) ?? [];
  const count = copyCentres(root, registry).length;
  const copies = part === undefined || part.includes(" › ") ? [] : Array.from({ length: count }, (_, i) => `${group} ${i + 1} ${part}`).filter((name) => Object.hasOwn(components, name));
  if (copies.length < 2) return undefined;
  const others = control.slots.filter((one) => one.property !== key && one.of === "values" && one.opens === undefined).map((one) => ({ key: one.property, label: one.property }));
  return { property, group, root, component, key, label: slot.kind.label ?? key, written: controlWritten(group, root, component, key, registry) ?? slot.kind.rest, copies, others };
}
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What is typed, as it is kept: a plain number a number, anything else a formula, spaces a keyboard puts in for its own reasons gone. */
export function tidied(text: string): Formula {
  const clean = text.replace(/[\u00a0\u2000-\u200b\u202f\u3000]/g, " ").replace(/[\u2212\u2013\u2014]/g, "-").replace(/\u00d7/g, "*").replace(/\u00f7/g, "/").replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ (?=[),])/g, "").trim();
  return /^-?(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : clean;
}

/** `definition` with the value at `at` written as `formula`. */
export function withFormula(definition: EntityDefinition, at: FormulaAt, formula: Formula, registry: Registry): EntityDefinition {
  const root = withControl(at.group, definition.arrangements![at.group]!, at.component, at.key, formula, registry);
  return root === undefined ? definition : { ...definition, arrangements: { ...definition.arrangements, [at.group]: root } };
}

/** What `formula` at `at` gives each copy, worked out as the scene would; throws, saying why, where it cannot be. */
export function across(at: FormulaAt, formula: Formula, registry: Registry, functions: ArrangementRoot["functions"] = at.root.functions): number[] {
  if (typeof formula === "string" && formula.trim() === "") throw new Error("nothing is written");
  const { functions: _had, ...bare } = withControl(at.group, at.root, at.component, at.key, formula, registry)!;
  const root = (functions === undefined ? bare : { ...bare, functions }) as ArrangementRoot;
  const made = arrange(at.group, root, registry);
  return at.copies.map((name) => {
    const value = made[name]?.properties?.[at.key];
    return typeof value === "number" ? value : (value as { readonly rest?: number } | undefined)?.rest ?? 0;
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
  readonly of: "copy" | "value" | "own" | "function" | "constant";
  readonly takes?: number;
}
/** Every name known at `at`, those nearest to hand first: the copy's, the shape's other values, one's own functions, the library's, the constants. */
export function namesAt(at: FormulaAt): Named[] {
  return [
    ...COPY_WORDS.map((name) => ({ name, of: "copy" as const })),
    ...at.others.map(({ key }) => ({ name: key, of: "value" as const })),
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
export function inserted(text: string, from: number, to: number, name: string, takes?: number): { readonly text: string; readonly from: number; readonly to: number } {
  const [before, chosen, after] = [text.slice(0, from), text.slice(from, to), text.slice(to)];
  const join = /[\w.)]\s*$/.test(before) ? (/\s$/.test(before) ? "* " : " * ") : "";
  const tail = /^\s*[\w.(]/.test(after) ? " * " : "";
  const start = before.length + join.length;
  if (takes === undefined) return { text: before + join + name + tail + after, from: start + name.length, to: start + name.length };
  const call = callOf(name, takes, chosen === "" ? "position" : chosen);
  const end = start + call.text.length;
  return { text: before + join + call.text + tail + after, ...(chosen === "" ? { from: start + call.from, to: start + call.to } : { from: end, to: end }) };
}
