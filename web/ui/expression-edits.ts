// A value's one formula (docs/mockups/one-expression.html): "40 + 24 *
// wave(position * 6) + 45 * swell(hold)". What is kept in two places, a
// formula where the value is written and a rack for each motion linked to it,
// is read as one text, and one text is written back to both. Data in and data
// out, for the rows and the field of web/ui/expression-view.ts.
//
//   a number              what the value is at rest
//   amount * motion(...)  a link, a rack as the tray makes one (web/ui/links.ts)
//   amount * its name     a link of a motion with a name of its own, shared or not
//   anything else         a part of the formula: what a copy reads, and products

import { asWord, CONSTANTS, evaluate, inputShape, isBehaviour, motionsIn, motionWords, namesIn, parseFormula, playedInput, wordsOfMotion, componentProperties, effectProperties, withProperty, type BehaviourUse, type EntityDefinition, type Expr, type Formula, type Json, type Registry } from "../../src/scene/index.ts";
import { BINDINGS } from "../bindings.ts";
import type { Knob } from "./entity-graph.ts";
import { formulaAt, keptAs, refusal, said, shownAs, tidied, withFormula, type FormulaAt, type Shown } from "./formula-edits.ts";
import { baseOf, freshRack, kindOf, link, linksOn, outputFor, suits, unlink, useOf, withAmount, type Defaults, type Driver } from "./links.ts";
import { formulasRead, isState, playedBy, tidied as swept } from "./motion-links.ts";
import { wordOf } from "../vocabulary.ts";

// ---- A formula as a sum

/** One thing added: `amount` times what is multiplied together. */
export interface Term {
  readonly amount: number;
  readonly factors: readonly string[];
}
export interface Sum {
  readonly base: number;
  readonly terms: readonly Term[];
}

const LEVEL: Readonly<Record<string, number>> = { or: 1, and: 2, "<": 4, "<=": 4, ">": 4, ">=": 4, "==": 4, "!=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6, "^": 9 };
/** How tightly a part of a formula holds together. */
const levelOf = (e: Expr): number => ("op" in e ? LEVEL[e.op]! : "not" in e ? 3 : "neg" in e || ("num" in e && e.num < 0) ? 7 : 10);
/** A number as it is written: no more places than anyone would read. */
const numeral = (value: number): string => String(Math.abs(value) < 1e-6 ? 0 : +value.toPrecision(6));

/** A part of a formula as text, with the parentheses it needs and no others. */
export function written(e: Expr): string {
  const inside = (part: Expr, least: number) => (levelOf(part) < least ? `(${written(part)})` : written(part));
  if ("num" in e) return numeral(e.num);
  if ("name" in e) return e.name;
  if ("neg" in e) return `-${inside(e.neg, 9)}`;
  if ("not" in e) return `not ${inside(e.not, 3)}`;
  if ("op" in e) {
    const level = LEVEL[e.op]!;
    // Left to right, but for a power; what is compared is not compared again.
    const [a, b] = e.op === "^" ? [level + 1, 7] : [level === 4 ? 5 : level, level + 1];
    return e.op === "^" ? `${inside(e.a, a)}^${inside(e.b, b)}` : `${inside(e.a, a)} ${e.op} ${inside(e.b, b)}`;
  }
  if ("call" in e) return `${e.call}(${e.args.map(written).join(", ")})`;
  return `${e.motion}(${[...e.args.map(written), ...Object.entries(e.named).map(([key, value]) => `${key}: ${written(value)}`)].join(", ")})${e.out === undefined ? "" : `.${e.out}`}`;
}

/** What a part comes to where it reads nothing. */
function plain(e: Expr): number | undefined {
  const reads = (one: Expr): boolean => ("name" in one ? !Object.hasOwn(CONSTANTS, one.name) : "motion" in one ? true : "op" in one ? reads(one.a) || reads(one.b) : "neg" in one ? reads(one.neg) : "not" in one ? reads(one.not) : "call" in one ? one.args.some(reads) : false);
  if (reads(e)) return undefined;
  try {
    return evaluate(written(e), {});
  } catch {
    return undefined;
  }
}

/** A formula as what is added up in it. */
export function sumOf(formula: Formula): Sum {
  if (typeof formula === "number") return { base: formula, terms: [] };
  const walk = (e: Expr): Sum => {
    const value = plain(e);
    if (value !== undefined) return { base: value, terms: [] };
    const times = ({ base, terms }: Sum, by: number): Sum => ({ base: base * by, terms: terms.map((term) => ({ ...term, amount: term.amount * by })) });
    if ("neg" in e) return times(walk(e.neg), -1);
    if ("op" in e) {
      if (e.op === "+" || e.op === "-") {
        const [a, b] = [walk(e.a), times(walk(e.b), e.op === "-" ? -1 : 1)];
        return { base: a.base + b.base, terms: [...a.terms, ...b.terms] };
      }
      if (e.op === "/") {
        const by = plain(e.b);
        if (by !== undefined && by !== 0) return times(walk(e.a), 1 / by);
      }
      if (e.op === "*") {
        const [a, b] = [plain(e.a), plain(e.b)];
        if (a !== undefined) return times(walk(e.b), a);
        if (b !== undefined) return times(walk(e.a), b);
        const [left, right] = [walk(e.a), walk(e.b)];
        const one = (sum: Sum, whole: Expr): Term => (sum.base === 0 && sum.terms.length === 1 ? sum.terms[0]! : { amount: 1, factors: [factor(whole)] });
        const [l, r] = [one(left, e.a), one(right, e.b)];
        return { base: 0, terms: [{ amount: l.amount * r.amount, factors: [...l.factors, ...r.factors] }] };
      }
    }
    return { base: 0, terms: [{ amount: 1, factors: [factor(e)] }] };
  };
  return walk(parseFormula(formula));
}
/** A part as something multiplied: in parentheses where it would come apart. */
const factor = (e: Expr): string => (levelOf(e) < 7 ? `(${written(e)})` : written(e));
export const asFactor = (text: string): string => factor(parseFormula(text));

/** What is added up, as text; a number where that is all there is. */
export function sumText({ base, terms }: Sum): Formula {
  let out = base === 0 && terms.length > 0 ? "" : numeral(base);
  for (const { amount, factors } of terms) {
    const size = Math.abs(amount);
    const term = size === 1 && factors.length > 0 ? factors.join(" * ") : [numeral(size), ...factors].join(" * ");
    out += out === "" ? (amount < 0 ? `-${term}` : term) : ` ${amount < 0 ? "-" : "+"} ${term}`;
  }
  return terms.length === 0 ? Number(out) : out;
}

// ---- A motion as it is written

/** What a person does, by the word a formula reads it by, and the input it gives. */
export const EVENT_INPUTS: Readonly<Record<string, string>> = { tap: BINDINGS.touch.tap, hold: BINDINGS.touch.hold, ...(BINDINGS.touch.drag === undefined ? {} : { drag: BINDINGS.touch.drag }) };
const eventOf = (input: string): string | undefined => Object.keys(EVENT_INPUTS).find((word) => EVENT_INPUTS[word] === input);

/** What a motion is called where nobody has named it (`rackName` in web/main.ts): by what plays it, or could. */
function plainNames({ behaviour, in: fed = {} }: Pick<BehaviourUse, "behaviour" | "in">, registry: Registry): string[] {
  const label = registry.expressions?.[behaviour]?.label ?? kindOf(behaviour);
  const by = [...Object.values(fed).filter((from) => typeof from === "string"), ...Object.values(EVENT_INPUTS)].map((from) => wordOf(from)?.label ?? from);
  return [label, ...by.flatMap((one) => [`${label} by ${one}`, `${one} ${label}`])];
}
const plainName = (use: Pick<BehaviourUse, "behaviour" | "in">, registry: Registry): string => plainNames(use, registry)[Object.values(use.in ?? {}).some((from) => typeof from === "string") ? 1 : 0]!;
/** Whether somebody gave `rack` its name. */
export const isNamed = (rack: string, use: BehaviourUse, registry: Registry): boolean => !plainNames(use, registry).includes(rack.replace(/ \d+$/, ""));
/** A name for `use` as if nobody had given it one. */
export const unnamed = (definition: EntityDefinition, use: BehaviourUse, registry: Registry): string => freshRack(definition, plainName(use, registry));

/** `use` as a call, "swell(hold, build: 2)"; undefined where a call does not say all it is. */
export function callOfUse(use: BehaviourUse, registry: Registry): string | undefined {
  const one = registry.expressions?.[use.behaviour];
  if (one === undefined || use.adds !== undefined || use.slots !== undefined || use.events !== undefined || isState(use)) return undefined;
  const port = playedInput(one);
  const args: string[] = [];
  const named: string[] = [];
  for (const [input, from] of Object.entries(use.in ?? {})) {
    const taken = one.takes?.[input];
    if (typeof taken === "object" && taken.input === from) continue;
    const word = typeof from === "number" ? numeral(from) : eventOf(from);
    if (word === undefined) return undefined;
    if (input === port) args.push(word);
    else if (typeof from === "number" && from === taken) continue;
    else named.push(`${input}: ${word}`);
  }
  for (const [key, value] of Object.entries(use.knobs ?? {})) {
    if (value === one.knobs?.[key]?.default) continue;
    // The sound one lands on is its own view's to say.
    if (typeof value !== typeof one.knobs?.[key]?.default) return undefined;
    if (typeof value !== "number" && !(typeof value === "string" && /^[A-Za-z_]\w*$/.test(value))) return undefined;
    named.push(`${key}: ${typeof value === "number" ? numeral(value) : value}`);
  }
  return `${wordsOfMotion(use.behaviour, one)[0]}(${[...args, ...named].join(", ")})`;
}

/** A call as a use of the motion it names; undefined where a link cannot say it (a setting that changes from copy to copy, how near a finger is). Throws, saying why, for one that can be nothing. */
export function useOfCall(text: string, registry: Registry): (Pick<BehaviourUse, "behaviour" | "in" | "knobs"> & { readonly out?: string }) | undefined {
  const call = parseFormula(text);
  // One of a rule each of many has is a value read, never a motion.
  if (!("motion" in call) || call.motion === "one") return undefined;
  const behaviour = motionWords(registry).get(call.motion);
  if (behaviour === undefined) throw new Error(`there is no function "${call.motion}"`);
  const one = registry.expressions![behaviour]!;
  const port = playedInput(one);
  if (call.args.length > (port === undefined ? 0 : 1)) return undefined;
  const fed: Record<string, string | number> = {};
  for (const [input, from] of Object.entries(one.takes ?? {})) if (typeof from === "object") fed[input] = from.input;
    else if (typeof from === "number") fed[input] = from;
  const knobs: Record<string, Json> = {};
  const given = (e: Expr): string | number | undefined => ("name" in e ? EVENT_INPUTS[e.name] ?? plain(e) : plain(e));
  for (const [input, e] of [...(call.args.length === 1 ? [[port!, call.args[0]!] as const] : []), ...Object.entries(call.named).filter(([key]) => Object.hasOwn(one.inputs, key))]) {
    const from = given(e);
    if (from === undefined) return undefined;
    fed[input] = from;
  }
  for (const [key, e] of Object.entries(call.named)) {
    if (Object.hasOwn(one.inputs, key)) continue;
    const spec = one.knobs?.[key];
    if (spec === undefined) throw new Error(`"${call.motion}" has no "${key}"`);
    const value = typeof spec.default === "string" && "name" in e ? e.name : plain(e);
    if (value === undefined) return undefined;
    if (typeof value !== typeof spec.default) throw new Error(`"${value}" cannot be the ${key} of "${call.motion}"`);
    knobs[key] = value;
  }
  for (const [input, shape] of Object.entries(one.inputs)) if (typeof shape === "string" && !Object.hasOwn(fed, input)) {
    if (call.args.length === 0 && one.takes !== undefined) return undefined;
    throw new Error(`"${call.motion}" needs what plays it, as ${call.motion}(${inputShape(shape) === "moment" ? "tap" : "hold"})`);
  }
  if (call.out !== undefined && !Object.hasOwn(one.outputs, call.out)) throw new Error(`"${call.motion}" has no "${call.out}"`);
  return { behaviour, ...(Object.keys(fed).length === 0 ? {} : { in: fed }), ...(Object.keys(knobs).length === 0 ? {} : { knobs }), ...(call.out === undefined ? {} : { out: call.out }) };
}

// ---- A value, in both places it is kept

/** A value and all it is kept as. */
export interface Value {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  readonly registry: Registry;
  readonly property: string;
  /** The property as a motion moves it; none for what only a formula says (a layout's knob). */
  readonly knob?: Knob;
  /** Where a formula may be written; none for what is only ever a number and its links. */
  readonly at?: FormulaAt;
  /** The measure its row is in. */
  readonly measure?: Shown;
}

/** One part of a value as a row: a motion linked to it, or a part of its formula. */
export interface Part extends Term {
  /** The motion it is a link of, if it is one. */
  readonly rack?: string;
}
export interface Expression {
  readonly base: number;
  readonly parts: readonly Part[];
  /** The whole of it. */
  readonly text: Formula;
}

/** The value `property`, or undefined where there is no such thing. */
export function valueAt(definition: EntityDefinition, racks: readonly string[], property: string, registry: Registry, knob?: Knob, measure?: Shown): Value | undefined {
  const at = formulaAt(definition, property, registry);
  if (at === undefined && restOf(definition, property, registry) === undefined) return undefined;
  return { definition, racks, registry, property, ...(knob === undefined ? {} : { knob }), ...(at === undefined ? {} : { at }), ...(measure === undefined ? {} : { measure }) };
}
/** What a property is at rest where it is only a number. */
function restOf(definition: EntityDefinition, property: string, registry: Registry): number | undefined {
  const dot = property.indexOf(".");
  const [component, key] = [property.slice(0, dot), property.slice(dot + 1)];
  const [use, effect] = [definition.components?.[component], definition.effects?.[component]];
  return (effect !== undefined ? effectProperties(effect, registry) : use === undefined ? {} : componentProperties(use, registry))[key]?.rest;
}

/** What a link's word may not be: something else already is. */
const taken = (value: Value): ReadonlySet<string> => new Set([...Object.keys(CONSTANTS), ...Object.keys(EVENT_INPUTS), "time", "index", "count", "position", "near", ...(value.at?.words ?? []), ...(value.at?.scene ?? []), ...(value.at?.others ?? []).map(({ key }) => key)]);

/** The motions linked to the value, each as it is written; not one that mixes toward a colour, which adds nothing. */
function linked(value: Value): (Part & { readonly rack: string; readonly factors: readonly [string] })[] {
  const { knob, registry } = value;
  if (knob === undefined) return [];
  const per = value.measure?.per || 1;
  const names = taken(value);
  return linksOn(value.definition, value.racks, knob).filter(({ mixes }) => !mixes).map(({ rack, use, amount, ago, shared }) => {
    const move = use.moves.find(({ to }) => to === knob.property)!;
    const first = Object.keys(registry.expressions?.[use.behaviour]?.outputs ?? {})[0];
    const usual = outputFor(use.behaviour, knob).from ?? first;
    const out = move.from ?? first;
    const call = shared || ago > 0 || move.by !== undefined || isNamed(rack, use, registry) ? undefined : callOfUse(use, registry);
    const word = asWord(rack);
    const text = (call ?? (names.has(word) ? `${word}_` : word)) + (out === usual || out === undefined ? "" : `.${out}`);
    return { rack, amount: amount * per, factors: [text] as const };
  });
}

/** The value as one formula. */
export function expressionOf(value: Value): Expression {
  const kept: Formula = value.at?.written ?? restOf(value.definition, value.property, value.registry) ?? 0;
  const { base, terms } = sumOf(shownAs(kept, value.measure));
  const parts: Part[] = [...terms, ...linked(value)];
  // Nothing linked, it reads as it was written.
  const text = parts.some(({ rack }) => rack !== undefined) ? sumText({ base, terms: parts }) : typeof kept === "number" ? sumText({ base, terms: [] }) : shownAs(kept, value.measure);
  return { base, parts, text };
}

/** The motions a value may read by name, by the word each is read by. */
export function racksByWord(value: Value): ReadonlyMap<string, string> {
  const names = taken(value);
  return new Map(Object.entries(value.definition.racks ?? {}).filter(([, use]) => isBehaviour(use)).map(([rack]) => [names.has(asWord(rack)) ? `${asWord(rack)}_` : asWord(rack), rack]));
}

/** `definition` with the value's formula, or its number, as `formula`. */
function kept(value: Value, definition: EntityDefinition, formula: Formula): EntityDefinition {
  const engine = keptAs(formula, value.measure);
  if (value.at !== undefined) return withFormula(definition, { ...value.at, root: definition.arrangements![value.at.group]! }, engine, value.registry);
  return withProperty(definition, value.property, { rest: engine as number }, value.registry);
}

export interface Written {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
}
/**
 * The value written as `typed`: its motions linked, changed where they are, or
 * taken off, and the rest kept as its formula. Why not, in a few words, where
 * it cannot be; nothing is then changed.
 */
export function withExpression(value: Value, typed: string): Written | string {
  try {
    return write(value, tidied(typed));
  } catch (error) {
    return said(error instanceof Error ? error.message : String(error));
  }
}
function write(value: Value, typed: Formula): Written | string {
  if (typed === "") return "nothing is written";
  const { knob, registry, at } = value;
  const { base, terms } = sumOf(typed);
  const per = value.measure?.per || 1;
  const were = linked(value);
  const names = racksByWord(value);
  const left: Term[] = [];
  const amounts = new Map<string, number>();
  const fresh: { readonly term: Term; readonly use: NonNullable<ReturnType<typeof useOfCall>>; rack?: string }[] = [];
  for (const term of terms) {
    const [only, ...others] = term.factors;
    // A layout's knob reads a motion in its formula; one it is linked to already stays a link.
    const as = others.length > 0 || knob === undefined ? undefined : were.find((one) => one.factors[0] === only && !amounts.has(one.rack))?.rack ?? (at?.context === "layout" ? undefined : names.get(only!));
    if (as !== undefined) {
      const use = value.definition.racks![as] as BehaviourUse;
      if (were.some(({ rack }) => rack === as) || suits(use.behaviour, knob!)) {
        amounts.set(as, (amounts.get(as) ?? 0) + term.amount);
        continue;
      }
    }
    const use = others.length > 0 || knob === undefined || at?.context === "layout" || callsOwn(value, only!) ? undefined : useOfCall(only!, registry);
    if (use !== undefined && suits(use.behaviour, knob!)) fresh.push({ term, use });
    else left.push(term);
  }
  // A call changed (a setting, what plays it) is the same link still.
  for (const one of fresh) {
    const same = were.find(({ rack, factors }) => {
      const use = value.definition.racks![rack] as BehaviourUse;
      return factors[0].includes("(") && use.behaviour === one.use.behaviour && !amounts.has(rack) && !fresh.some((other) => other.rack === rack);
    });
    if (same !== undefined) one.rack = same.rack;
  }

  const rest = left.length === 0 ? base : terms.length === left.length ? typed : sumText({ base, terms: left });
  if (left.length > 0) {
    const why = unsaid(value, left);
    if (why !== undefined) return why;
  }
  if (at !== undefined) {
    const refused = refusal(at, keptAs(rest, value.measure), registry);
    if (refused !== undefined) return refused;
  }

  let next: Written = { definition: value.definition, racks: value.racks };
  const readBefore = new Set(Object.keys(value.definition.racks ?? {}).filter((rack) => formulasRead(value.definition, rack)));
  const now = value.at?.written ?? restOf(value.definition, value.property, registry);
  const was = shownAs(now ?? 0, value.measure);
  // Its formula said another way round, as it is once links are added to it, is the same.
  if (String(rest) !== String(was) && sumText({ base, terms: left }) !== sumText(sumOf(was))) next = { ...next, definition: kept(value, next.definition, rest) };
  // Written before anything is taken off, so a motion the formula now reads stays for it.
  for (const { rack } of were) if (!amounts.has(rack) && !fresh.some((one) => one.rack === rack)) next = unlink(next.definition, next.racks, rack, knob!);
  const withRack = (rack: string, change: (use: BehaviourUse) => BehaviourUse) => {
    next = { ...next, definition: { ...next.definition, racks: { ...next.definition.racks, [rack]: change(next.definition.racks![rack] as BehaviourUse) } } };
  };
  const on = knob?.component ?? "";
  const nowAt = (rack: string, amount: number) => {
    if (Math.abs((were.find((one) => one.rack === rack)?.amount ?? NaN) - amount) < 1e-5 * Math.max(1, Math.abs(amount))) return;
    next = { ...next, definition: withAmount(next.definition, rack, knob!, +(amount / per).toPrecision(8)) };
  };
  for (const [rack, amount] of amounts) {
    if (!were.some((one) => one.rack === rack)) {
      const made = link(next.definition, next.racks, { kind: "shared", rack }, on, [knob!], rack, {});
      if (made === undefined) return `${rack} cannot move it`;
      next = made;
    }
    nowAt(rack, amount);
  }
  for (const { term, use: { out, ...use }, rack } of fresh) {
    let name = rack;
    if (rack !== undefined) withRack(rack, ({ in: _in, knobs: _knobs, ...had }) => ({ ...had, ...use }));
    else {
      const made = link(next.definition, next.racks, { kind: "copy", use }, on, [knob!], plainName(use, registry), {});
      if (made === undefined) return `${term.factors[0]} cannot move it`;
      [name, next] = [made.rack, made];
    }
    withRack(name!, (had) => ({ ...had, moves: had.moves.map((move) => (move.to !== knob!.property ? move : from(move, out ?? outputFor(use.behaviour, knob!).from))) }));
    nowAt(name!, term.amount);
    // One just made may be the size that was given, and is given it all the same.
    next = { ...next, definition: withAmount(next.definition, name!, knob!, +(term.amount / per).toPrecision(8)) };
  }
  // One kept only to be read, and read no more, goes.
  for (const rack of readBefore) {
    const use = next.definition.racks?.[rack];
    if (use === undefined || !isBehaviour(use) || use.moves.length > 0 || isState(use) || use.events !== undefined || formulasRead(next.definition, rack) || playedBy(next.definition, rack).some((one) => one.rack !== rack)) continue;
    const { [rack]: _gone, ...racks } = next.definition.racks!;
    next = swept(next.definition, { ...next.definition, racks }, next.racks.filter((one) => one !== rack));
  }
  return next;
}
const from = <T extends { readonly from?: string }>(move: T, output: string | undefined): T => {
  const { from: _was, ...rest } = move;
  return (output === undefined ? rest : { ...rest, from: output }) as T;
};
/** Whether what moves can be read by the value's formula: motions multiplied, a setting that changes from copy to copy. */
export const movesInside = ({ at }: Value): boolean => at !== undefined && at.scene.length > 0;
/** Whether a call is to one of the group's own functions, which is written as a motion's is. */
const callsOwn = ({ at }: Value, text: string): boolean => Object.hasOwn(at?.functions ?? {}, /^[A-Za-z_]\w*/.exec(text)?.[0] ?? "");
/** Why the parts that are no links cannot be written on this value: one that holds a number alone cannot read what moves, but by a link. */
function unsaid(value: Value, left: readonly Term[]): string | undefined {
  if (movesInside(value)) return undefined;
  for (const { factors } of left) {
    const text = factors.join(" * ");
    const motion = motionsIn(text).find((one) => one !== "one" && !callsOwn(value, one));
    if (motion !== undefined) return factors.length > 1 ? `${motion} takes only an amount here` : `${motion} cannot be played by that here`;
    if (value.at === undefined) return `${namesIn(text)[0] ?? text} is not known here`;
  }
  return undefined;
}

// ---- What the rows change

/** `expression` with part `k` as `next`, or without it. */
export function withPart({ base, parts }: Expression, k: number, next: Term | undefined): Formula {
  return sumText({ base, terms: parts.flatMap((part, i) => (i !== k ? [part] : next === undefined ? [] : [next])) });
}
export const withBase = ({ parts }: Expression, base: number): Formula => sumText({ base, terms: parts });
export const withTerm = ({ base, parts }: Expression, term: Term): Formula => sumText({ base, terms: [...parts, term] });

/** The motion called in factor `f` of part `k` given a name of its own, to be read by any value; why not where it cannot be. */
export function withNamed(value: Value, k: number, f: number, name: string): Written | string {
  const expression = expressionOf(value);
  const part = expression.parts[k]!;
  if (name === "" || /[.=$@]/.test(name)) return "a name is words, without . = $ or @";
  if (freshRack(value.definition, name) !== name) return `there is a ${name} already`;
  const use = useOfCall(part.factors[f]!, value.registry);
  if (use === undefined) return "it is not one motion";
  const { out, ...played } = use;
  const rack: BehaviourUse = { ...played, on: value.at?.component ?? value.knob!.component, moves: [] };
  const definition = { ...value.definition, racks: { ...value.definition.racks, [name]: rack } };
  const next: Value = { ...value, definition, racks: [...value.racks, name], ...(value.at === undefined ? {} : { at: formulaAt(definition, value.property, value.registry)! }) };
  const word = [...racksByWord(next)].find(([, one]) => one === name)![0];
  return withExpression(next, String(withPart(expression, k, { amount: part.amount, factors: part.factors.map((text, i) => (i === f ? word + (out === undefined ? "" : `.${out}`) : text)) })));
}

/** How far a part moves a value at first, in its row's measure. */
export function firstAmount({ knob, at, measure }: Value): number {
  const now = Math.abs(Number(at?.written) || 0);
  return +((knob === undefined ? 0.5 * Math.max(1, now) : 0.4 * baseOf(knob)) * Math.abs(measure?.per || 1)).toPrecision(2);
}
/** What `driver` is as a part of a formula, "swell(hold)"; undefined for one no formula can say. */
export function termOf(driver: Driver, value: Value, defaults: Defaults): string | undefined {
  if (driver.kind === "reading") return asFactor(driver.text);
  if (driver.kind === "shared") return [...racksByWord(value)].find(([, rack]) => rack === driver.rack)?.[0];
  const use = driver.kind === "value" ? undefined : useOf(driver, defaults);
  if (use === undefined || value.registry.expressions?.[use.behaviour]?.measured !== undefined) return undefined;
  return callOfUse({ ...use, on: "", moves: [] }, value.registry);
}

/** What could be made of how a factor is written: a motion called, a curve of what a copy reads, or neither. */
export type Shaped =
  | { readonly is: "motion"; readonly behaviour: string; readonly by: string | undefined; readonly named: Readonly<Record<string, string>>; readonly out?: string }
  | { readonly is: "wave"; readonly fn: string; readonly of: string; readonly times: number }
  | { readonly is: "text" };
export function shapedAs(text: string, registry: Registry): Shaped {
  const e = parseFormula(text);
  if ("motion" in e) {
    const behaviour = motionWords(registry).get(e.motion);
    if (behaviour === undefined) return { is: "text" };
    return { is: "motion", behaviour, by: e.args[0] === undefined ? undefined : written(e.args[0]), named: Object.fromEntries(Object.entries(e.named).map(([key, one]) => [key, written(one)])), ...(e.out === undefined ? {} : { out: e.out }) };
  }
  if ("call" in e && e.args.length === 1) {
    const { base, terms } = sumOf(written(e.args[0]!));
    if (base === 0 && terms.length === 1) return { is: "wave", fn: e.call, of: terms[0]!.factors.join(" * "), times: terms[0]!.amount };
  }
  return { is: "text" };
}
/** A factor as `shaped` says it. */
export function shapedText(shaped: Exclude<Shaped, { readonly is: "text" }>, registry: Registry): string {
  if (shaped.is === "wave") return `${shaped.fn}(${sumText({ base: 0, terms: [{ amount: shaped.times, factors: [shaped.of] }] }).toString().replace(/^([\d.]+) \* (.+)$/, "$2 * $1")})`;
  const { behaviour, by, named, out } = shaped;
  return `${wordsOfMotion(behaviour, registry.expressions![behaviour]!)[0]}(${[...(by === undefined ? [] : [by]), ...Object.entries(named).map(([key, value]) => `${key}: ${value}`)].join(", ")})${out === undefined ? "" : `.${out}`}`;
}

/** What a copy reads, offered as a motion is: its name on the chip, and how it is written. */
export const READINGS: readonly { readonly label: string; readonly text: string }[] = [
  { label: "wave", text: "wave(position)" },
  { label: "along", text: "position" },
  { label: "every other", text: "index % 2" },
  { label: "scatter", text: "hash(index)" },
];
/** What a part is called on its row, and what plays it. */
export function calledPart({ factors }: Term, registry: Registry): { readonly name: string; readonly by: string } {
  const names = factors.map((text) => {
    const reading = READINGS.find((one) => one.text === text || `(${one.text})` === text);
    const shaped = shapedAs(text, registry);
    if (shaped.is === "motion") return registry.expressions![shaped.behaviour]!.label ?? shaped.behaviour;
    return reading?.label ?? (shaped.is === "wave" ? (shaped.fn === "hash" ? "scatter" : shaped.fn) : text);
  });
  const read = new Set(factors.flatMap((text) => namesIn(text)).map((name) => (["index", "position", "count"].includes(name) || /^(parent|previous|next)\./.test(name) ? "copies" : name === "time" ? "by itself" : name.replace(/\..*/, ""))));
  return { name: names.join(" × "), by: [...read].join(", ") || "by itself" };
}