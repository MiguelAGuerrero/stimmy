// An entity's rules (src/scene/rules.ts) as the editor changes them: a line
// written, a rule named anew or taken away, with whatever reads it following,
// and why one cannot be.

import { asWord, chartsOf, countWord, parseFormula, readByLine, ruleWord, type Chart, type EntityDefinition, type Json, type Registry } from "../../src/scene/index.ts";

const word = (name: string) => new RegExp(`(?<![\\w.])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.(])`, "g");
/** Fields that name a kind of thing, never a value. */
const NAMES = new Set(["kind", "use", "shape", "blend", "behaviour", "on", "parent"]);
/** Where a formula may be written among an entity's: a string that is one name exactly is a reading, any other a line that may hold it. */
const renamed = <T>(value: T, was: string, name: string): T => {
  if (typeof value === "string") return (value === was ? name : /^\w+$/.test(was) ? value.replace(word(was), name) : value) as T;
  if (Array.isArray(value)) return value.map((one) => renamed(one, was, name)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, NAMES.has(key) ? inner : renamed(inner, was, name)])) as T;
};

/** What reads the rule `name`, in a word or two; undefined where nothing does. */
export function readerOf(definition: EntityDefinition, name: string): string | undefined {
  const other = Object.entries(definition.rules ?? {}).find(([one, line]) => one !== name && readByLine(line).includes(name));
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
  const known = (read: string) => read === name || Object.hasOwn(definition.rules ?? {}, read) || Object.hasOwn(definition.nodes, read) || Object.hasOwn(definition.properties, read) || isInput(read) || countWord(read, definition.arrangements) !== undefined || ruleWord(read, chartsOf(definition)[""], registry.senses) !== undefined;
  const missing = readByLine(line).find((read) => !known(read));
  return missing === undefined ? undefined : `there is no ${missing}`;
}

export const withRule = (definition: EntityDefinition, name: string, line: string): EntityDefinition => ({ ...definition, rules: { ...definition.rules, [name]: line } });
/** A rule's name not yet had. */
export function freshRule(definition: EntityDefinition, base = "rule"): string {
  const taken = (name: string) => Object.hasOwn(definition.rules ?? {}, name) || Object.hasOwn(definition.nodes, name);
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}${n}`)) return `${base}${n}`;
}
/** The rule `was` called `name`, and so wherever it is read; the reason, where there is one so called. */
export function withRuleCalled(definition: EntityDefinition, was: string, name: string): EntityDefinition | string {
  if (Object.hasOwn(definition.rules ?? {}, name) || Object.hasOwn(definition.nodes, name)) return `there is a ${name} already`;
  if (!/^\w+$/.test(name) && Object.entries(definition.rules ?? {}).some(([one, line]) => one !== was && readByLine(line).includes(was))) return "a rule others read is one word";
  const rules = Object.fromEntries(Object.entries(definition.rules ?? {}).map(([one, line]) => [one === was ? name : one, renamed(line, was, name)]));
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
