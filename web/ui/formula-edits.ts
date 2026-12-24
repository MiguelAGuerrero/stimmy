// A value as a formula (docs/mockups/formula-values.html): any property of a
// shape in a group is a number, or a formula of which copy it is (`index`,
// `count`, `position`), of the shape's other values and of the group's
// functions. Data in and data out: where a value is written, what it gives
// each copy, what may be read there.

import { ALONG_SHAPE, namesIn, pointOf, arrange, CONSTANTS, controlName, controlsOf, evaluate, withOwn, controlWritten, COPY_WORDS, EMITTED, THROWN_AT_MOST, isBehaviour, type Arrangement, type Emits, PARENT_WORDS, NEAR, NEIGHBOURS, FAR_WORDS, motionWords, playedInput, rackWords, wordsOfMotion, inputShape, SENSE_WORDS, SENSES_AT_REST, copyCentres, FUNCTIONS, isArrangement, withControl, type ArrangementRoot, type EntityDefinition, type PathSettings, type Formula, type OwnFunction, type Registry } from "../../src/scene/index.ts";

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
  readonly racks: ReadonlyMap<string, string>;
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
  const racks = rackWords(definition.racks ?? {}, registry);
  // A layout's knob written as a formula is no property of the group's path (nothing can drive it, for each copy has its own): found as it would be were it a number.
  const control = controlsOf(group, use.kind === "path" ? numbered(root) : root, registry).find((one) => one.component === component);
  const slot = control?.slots.find((one) => one.property === key);
  if (control === undefined || slot === undefined) return undefined;
  const label = slot.kind.label ?? key;
  const kept = slot.opens === undefined ? readAt(root, slot.at) : undefined;
  const written: Formula = typeof kept === "number" || typeof kept === "string" ? kept : slot.kind.rest;
  const curves = registry.components?.[use.kind === "each" ? use.of ?? "" : use.kind]?.curves;
  const curve = curves?.[key] !== undefined ? { curve: Array.from({ length: curves[key]! }, (_, k) => pointOf(key, k + 1)) } : {};
  const valuesOf = () => control.slots.filter((one) => one.property !== key && one.of === "values" && one.at[0] !== "path").map((one) => ({ key: one.property, label: one.property }));
  // A place, turn, scale or opacity of a group or of one shape: one number, whatever copy reads it.
  if (slot.opens === undefined && slot.at.at(-2) === "path") {
    const holder = readAt(root, slot.at.slice(0, -2)) as { readonly count?: unknown; readonly path?: PathSettings } | undefined;
    const is = holder?.path?.formulas?.[slot.key]?.is;
    const beside = control.slots.filter((one) => one.at.at(-2) === "path" && one.key !== slot.key && one.at.length === slot.at.length && (Object.hasOwn(PLACE_RESTS, one.key) || typeof readAt(root, one.at) === "number"));
    const given: Record<string, number> = { ...PLACE_RESTS, ...(typeof holder?.count === "number" ? { count: holder.count } : {}) };
    for (const [name, value] of Object.entries(holder?.path ?? {})) if (typeof value === "number") given[name] = value;
    delete given[slot.key];
    const others = [...(typeof holder?.count === "number" ? [{ key: "count", label: "count" }] : []), ...beside.map((one) => ({ key: one.key, label: one.key }))];
    return { property, group, root, component, key, label, written: is ?? (typeof kept === "number" ? kept : slot.kind.rest), copies: [component], words: [], context: "place", scene: [], racks, others, given, at: slot.at };
  }
  if (use.kind === "each") {
    if (!isArrangement(root) || slot.opens !== undefined || slot.of !== "values") return undefined;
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
    return { property, group, root, component, key, label, written, copies, words, context: "copies", racks, scene: copies.length > 1 ? [...SENSE_WORDS, NEAR, ...FAR_WORDS] : SENSE_WORDS, others: slot.at.at(-2) === "knobs" ? [] : valuesOf(), ...curve };
  }
  if (use.kind === "path") {
    // A knob of the layout, at the top of the group: every copy works it out for itself.
    if (!isArrangement(root) || slot.of !== "knobs" || component !== controlName.path(group)) return undefined;
    // How an emitter throws is one number for all it throws, and reads none of the others.
    const throws = slot.at.at(-2) === "emits";
    const count = throws ? 1 : copyCentres(root, registry).length;
    const beside = throws ? [] : control.slots.filter((one) => one.of === "knobs" && one.part === slot.part && one.key !== slot.key);
    const others = beside.map((one) => ({ key: one.key, label: one.key }));
    const given = Object.fromEntries(beside.map((one) => [one.key, readAt(root, one.at) ?? one.kind.rest]).filter(([, value]) => typeof value === "number")) as Record<string, number>;
    // What lays out rooms does so once: it reads nothing that moves.
    const uses = readAt(root, slot.at.slice(0, -2)) as { readonly use?: string } | undefined;
    const still = uses?.use !== undefined && registry.entries?.[uses.use]?.container !== undefined;
    return { racks, scene: still ? [] : SENSE_WORDS, given, at: slot.at, property, group, root, component, key, label, written, copies: Array.from({ length: count }, (_, i) => String(i)), words: count > 1 ? [...COPY_WORDS, ...(root.emits === undefined ? [] : EMITTED)] : [], ...(root.emits === undefined || throws ? {} : { life: Number(root.emits.life) || 1 }), context: "layout", others };
  }
  // One shape, the group's whole: its own values, or its library entry's knob.
  if (component !== group || isArrangement(root) || slot.of !== "values" || slot.at[0] === "path") return undefined;
  return { property, group, root, component, key, label, written, copies: [component], words: [], context: "one", racks, scene: SENSE_WORDS, others: slot.at[0] === "knobs" ? [] : valuesOf(), ...curve };
}
/** `root` with its layouts' knobs that are formulas left out, so each is found where a number would be. */
function numbered(root: ArrangementRoot): ArrangementRoot {
  if (!isArrangement(root)) return root;
  const { emits } = root;
  if (emits !== undefined) root = { ...root, emits: Object.fromEntries(Object.entries(emits).filter(([, value]) => typeof value === "number")) as unknown as Emits };
  if (root.steps === undefined) return root;
  const steps = root.steps.map((step) => {
    const { knobs } = step as { readonly knobs?: Readonly<Record<string, Formula>> };
    return knobs === undefined ? step : { ...step, knobs: Object.fromEntries(Object.entries(knobs).filter(([, value]) => typeof value === "number")) };
  });
  return { ...root, steps } as ArrangementRoot;
}
/** Whether what is written at `at` is in something an emitter throws. */
const emitsAt = (root: ArrangementRoot, at: readonly (string | number)[]): boolean => at.some((_, k) => (readAt(root, at.slice(0, k)) as { readonly emits?: unknown } | undefined)?.emits !== undefined);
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
  const gave = typeof formula === "number" ? formula : placeGives(formula, at.given ?? {}, root.functions);
  const formulas = typeof formula === "number" ? rest : { ...rest, [name]: { is: formula, gave } };
  const { formulas: _had, ...bare } = path;
  return writtenAt(root, where, { ...bare, [name]: gave, ...(Object.keys(formulas).length === 0 ? {} : { formulas }) }) as ArrangementRoot;
}
/** What a place is where nothing is written. */
const PLACE_RESTS: Readonly<Record<string, number>> = { x: 0, y: 0, angle: 0, scale: 1, opacity: 1, along: 0, wide: 1, tall: 1 };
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
export function settled(definition: EntityDefinition): EntityDefinition {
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
    const numbers: Record<string, number> = { ...PLACE_RESTS, ...(typeof out.count === "number" ? { count: out.count } : {}) };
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
  const arrangements = Object.fromEntries(Object.entries(definition.arrangements ?? {}).map(([name, root]) => [name, walk(root, root.functions) as ArrangementRoot]));
  return changed ? { ...definition, arrangements } : definition;
}
/**
 * `definition` with room in each emitter for what moves its rate: links that throw faster than its copies can keep in
 * the air would move nothing. Never fewer copies than it had, and no more than its rate alone may ask for.
 */
export function roomed(definition: EntityDefinition, registry: Registry): EntityDefinition {
  let next = definition;
  const moves = Object.values(definition.racks ?? {}).flatMap((rack) => (isBehaviour(rack) ? rack.moves : []));
  for (const [group, root] of Object.entries(definition.arrangements ?? {})) {
    if (!JSON.stringify(root).includes('"emits"')) continue;
    for (const { component, slots } of controlsOf(group, root, registry)) {
      const slot = slots.find(({ key, at }) => key === "rate" && at.at(-2) === "emits");
      const more = moves.reduce((sum, { to, scale }) => (to === `${component}.rate` ? sum + Math.max(0, scale ?? 1) : sum), 0);
      if (slot === undefined || more === 0) continue;
      const holder = slot.at.slice(0, -2);
      const { count, emits } = readAt(root, holder) as Arrangement;
      if (typeof count !== "number" || typeof emits?.life !== "number") continue;
      const asks = Math.min(THROWN_AT_MOST, Math.ceil((slot.kind.rest + more) * emits.life - 1e-6));
      if (asks > count) next = { ...next, arrangements: { ...next.arrangements, [group]: writtenAt(next.arrangements![group], [...holder, "count"], asks) as ArrangementRoot } };
    }
  }
  return next;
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
export const isCurve = (at: FormulaAt, formula: Formula, functions: ArrangementRoot["functions"] = at.root.functions): boolean => at.curve !== undefined && typeof formula === "string" && namesIn(withOwn(formula, functions)).includes(ALONG_SHAPE);

/** What `formula` at `at` gives each copy (one number for a shape that is not one of several), worked out as the scene would; throws, saying why, where it cannot be. */
export function across(at: FormulaAt, formula: Formula, registry: Registry, functions: ArrangementRoot["functions"] = at.root.functions): number[] {
  if (typeof formula === "string" && formula.trim() === "") throw new Error("nothing is written");
  if (at.context === "place") return [typeof formula === "number" ? formula : placeGives(formula, at.given ?? {}, functions)];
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
  return at.copies.map((_, i) => evaluate(text, { ...SENSES_AT_REST, ...Object.fromEntries([...at.racks.keys()].map((word) => [word, 0])), ...others, i, n: count, t: i / count, u: count > 1 ? i / (count - 1) : 0, index: i, count, position: i / count, ...(at.life === undefined ? {} : { age: (i / count) * at.life, life: at.life, throw: i }) }));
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
  readonly of: "copy" | "scene" | "value" | "selector" | "own" | "motion" | "named" | "function" | "constant";
  readonly takes?: number;
  /** What it is written as where it is put in, if not its name: a motion with what plays it. */
  readonly text?: string;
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
    ...Object.entries(at.root.functions ?? {}).map(([name, fn]) => ({ name, of: "own" as const, takes: fn.params.length })),
    ...(at.scene.length === 0 ? [] : [...at.racks].filter(([name, ref]) => !name.includes(".") || at.racks.get(name.split(".")[0]!) !== ref).map(([name]) => ({ name, of: "named" as const }))),
    ...Object.entries(FUNCTIONS).map(([name, fn]) => ({ name, of: "function" as const, takes: fn.arity })),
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
