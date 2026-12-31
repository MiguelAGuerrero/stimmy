// An entity's rules (src/scene/rules.ts) as the editor changes them: a line
// written, a rule named anew or taken away, with whatever reads it following,
// and why one cannot be.

import { asWord, chartsOf, countWord, parseFormula, readByLine, eachOf, rulesWritten, ruleWord, type Chart, type EntityDefinition, type Json, type Registry } from "../../src/scene/index.ts";

const word = (name: string) => new RegExp(`(?<![\\w.])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.(])`, "g");
/** Fields that name a kind of thing, never a value. */
const NAMES = new Set(["kind", "use", "shape", "blend", "behaviour", "on", "parent"]);
/** Where a formula may be written among an entity's: a string that is one name exactly is a reading, any other a line that may hold it. */
const renamed = <T>(value: T, was: string, name: string): T => {
  if (typeof value === "string") return (value === was ? name : /^\w+(\.\w+)?$/.test(was) ? value.replace(word(was), name) : value) as T;
  if (Array.isArray(value)) return value.map((one) => renamed(one, was, name)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, NAMES.has(key) ? inner : renamed(inner, was, name)])) as T;
};

/** What the rule `name` is one of each of, "shots" of "shots.far"; undefined where it is the whole's. */
export const setOf = (definition: EntityDefinition, name: string): string | undefined => {
  const [set, its] = name.split(".");
  return its === undefined || its === "count" || !Object.hasOwn(definition.rules ?? {}, name) ? undefined : set;
};
/** The rules, nodes and words the line of the rule `name` reads, by their whole names: `far`, in one of each shot's, is shots.far. Which of them it is, `i`, is none. */
export function readBy(definition: EntityDefinition, name: string, line: string): string[] {
  const set = setOf(definition, name);
  return [...new Set(readByLine(line).filter((read) => !(set !== undefined && read === "i") && !/^\w+\.i$/.test(read))
    .map((read) => (set !== undefined && Object.hasOwn(definition.rules ?? {}, `${set}.${read}`) ? `${set}.${read}` : read)))];
}

/** What reads the rule `name`, in a word or two; undefined where nothing does. */
export function readerOf(definition: EntityDefinition, name: string): string | undefined {
  const other = Object.entries(definition.rules ?? {}).find(([one, line]) => one !== name && readBy(definition, one, line).includes(name));
  if (other !== undefined) return other[0];
  for (const chart of Object.values(chartsOf(definition))) for (const { from, to, when } of Object.values(chart.arrows)) {
    if (when.some(({ read }) => read === name)) return `${chart.states[from]?.name} → ${chart.states[to]?.name}`;
  }
  if (definition.links.some(({ from }) => from === name)) return definition.links.find(({ from }) => from === name)!.to;
  const event = Object.entries(definition.exposes.events).find(([, { when }]) => when === name);
  if (event !== undefined) return event[0];
  const inside = Object.entries({ ...definition.arrangements, ...definition.racks }).find(([, one]) => JSON.stringify(renamed(one as Json, name, "\u0000")).includes("\\u0000"));
  return inside?.[0];
}

/** Why `line` cannot be the rule `name`; undefined where it can. `isInput` says what the scene gives. */
export function refusedLine(definition: EntityDefinition, name: string, line: string, registry: Registry, isInput: (name: string) => boolean): string | undefined {
  try {
    parseFormula(line);
  } catch (error) {
    return (error as Error).message;
  }
  const known = (read: string) => read === name || Object.hasOwn(definition.rules ?? {}, read) || Object.hasOwn(definition.nodes, read) || Object.hasOwn(definition.properties, read) || isInput(read) || countWord(read, definition.arrangements) !== undefined || ruleWord(read, chartsOf(definition), registry.senses) !== undefined;
  const missing = readBy(definition, name, line).find((read) => !known(read));
  if (missing !== undefined) return `there is no ${missing}`;
  try {
    const rules = { ...definition.rules, [name]: line };
    const none = [...eachOf(rules, definition.arrangements)].find(([, size]) => size === 0);
    if (none !== undefined) return `how many ${none[0]} there are is not said: ${none[0]}.count`;
    rulesWritten(rules, chartsOf(definition), registry.senses, definition.arrangements);
  } catch (error) {
    return (error as Error).message;
  }
  return undefined;
}

export const withRule = (definition: EntityDefinition, name: string, line: string): EntityDefinition => ({ ...definition, rules: { ...definition.rules, [name]: line } });
/** Those `line`, the rule `name`'s, reads of each of many that are not there yet, where how many is known: begun, each 0, to be written. */
export function withBegun(definition: EntityDefinition, name: string, line: string): EntityDefinition {
  let out = definition;
  let read: readonly string[] = [];
  try {
    read = readBy(definition, name, line);
  } catch {
    return definition;
  }
  for (const one of read) {
    const [, set, its] = /^(\w+)\.(\w+)$/.exec(one) ?? [];
    if (set === undefined || its === "count" || set === "state" || Object.hasOwn(out.rules ?? {}, one)) continue;
    if (Object.hasOwn(out.rules ?? {}, `${set}.count`) || countWord(`${set}.count`, out.arrangements) !== undefined) out = withRule(out, one, "0");
  }
  return out;
}
/** A rule's name not yet had. */
export function freshRule(definition: EntityDefinition, base = "rule"): string {
  const taken = (name: string) => Object.hasOwn(definition.rules ?? {}, name) || Object.hasOwn(definition.nodes, name);
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}${n}`)) return `${base}${n}`;
}
/** The rule `was` called `name`, and so wherever it is read; the reason, where there is one so called. */
export function withRuleCalled(definition: EntityDefinition, was: string, name: string): EntityDefinition | string {
  if (Object.hasOwn(definition.rules ?? {}, name) || Object.hasOwn(definition.nodes, name)) return `there is a ${name} already`;
  const [set, its] = [setOf(definition, was), name.split(".")];
  const all = Object.entries(definition.rules ?? {});
  if (was.endsWith(".count") && all.some(([one]) => setOf(definition, one) === was.slice(0, -6))) return `each ${was.slice(0, -6)} has rules of its own`;
  if (set !== undefined && (its.length !== 2 || its[0] !== set || !/^\w+$/.test(its[1]!) || its[1] === "count" || its[1] === "i")) return `each ${set} has its own: ${set}. and a word`;
  if (set === undefined && !/^\w+$/.test(name) && all.some(([one, line]) => one !== was && readBy(definition, one, line).includes(was))) return "a rule others read is one word";
  // Made one of each of many: how many is known, and nothing waits for it as the whole's.
  if (set === undefined && its.length > 1) {
    const reader = readerOf(definition, was);
    if (reader !== undefined) return `${reader} reads ${was}`;
    if (its.length > 2 || (its[1] !== "count" && !Object.hasOwn(definition.rules ?? {}, `${its[0]}.count`) && countWord(`${its[0]}.count`, definition.arrangements) === undefined)) return `how many ${its[0]} there are is not said: ${its[0]}.count`;
  }
  // What each has of its own is read there by its last word alone, and comes before the whole's.
  const last = (one: string) => (set === undefined ? one : one.split(".")[1]!);
  const beside = (one: string) => (set === undefined ? setOf(definition, one) !== undefined : setOf(definition, one) === set);
  const taken = all.find(([one, line]) => beside(one) && (set === undefined ? readBy(definition, one, line).includes(was) && Object.hasOwn(definition.rules!, `${setOf(definition, one)}.${name}`) : readByLine(line).includes(last(name))));
  if (taken !== undefined) return `${taken[0]} reads another ${last(name)}`;
  const rules = Object.fromEntries(all.map(([one, line]) => {
    const whole = set !== undefined || readBy(definition, one, line).includes(was) || one === was ? renamed(line, was, name) : line;
    return [one === was ? name : one, set !== undefined && setOf(definition, one) === set ? renamed(whole, last(was), last(name)) : whole];
  }));
  const { charts, links, exposes, arrangements, racks } = definition;
  return {
    ...definition,
    rules,
    links: links.map((link) => (link.from === was ? { ...link, from: name } : link)),
    exposes: { ...exposes, events: Object.fromEntries(Object.entries(exposes.events).map(([event, one]) => [event, one.when === was ? { ...one, when: name } : one])) },
    ...(charts === undefined ? {} : { charts: Object.fromEntries(Object.entries(charts).map(([on, chart]) => [on, readingAs(chart, was, name)])) }),
    ...(arrangements === undefined ? {} : { arrangements: renamed(arrangements, was, name) }),
    ...(racks === undefined ? {} : { racks: renamed(racks, was, name) }),
  };
}
const readingAs = (chart: Chart, was: string, name: string): Chart => ({ ...chart, arrows: Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]) => [id, { ...arrow, when: arrow.when.map((one) => (one.read === was ? { ...one, read: name } : one)) }])) });
/** Without the rule `name`; what still reads it, where something does. */
export function withoutRule(definition: EntityDefinition, name: string): EntityDefinition | string {
  const reader = readerOf(definition, name);
  if (reader !== undefined) return `${reader} reads ${name}`;
  const { [name]: _gone, ...left } = definition.rules ?? {};
  const { rules: _rules, ...rest } = definition;
  return Object.keys(left).length === 0 ? rest : { ...rest, rules: left };
}
/** The rules reading a state of the whole's by what it is called, once it is called something else. */
export function stateCalled(definition: EntityDefinition, was: string, name: string): EntityDefinition {
  if (definition.rules === undefined || was === name) return definition;
  return { ...definition, rules: Object.fromEntries(Object.entries(definition.rules).map(([one, line]) => [one, line.replace(word(`state.${asWord(was)}`), `state.${asWord(name)}`)])) };
}
