// The library's motions called where a value is written: "40 + 45 *
// swell(hold, build: 2)". A call is played by what is written first in it, and
// its settings follow by name; it is built as any use of a motion is
// (src/scene/expression.ts), once for each thing it comes to, so copies that
// call it alike share it and copies that give it numbers of their own each
// have their own.
//
// A motion linked in the editor (a rack) is read by its name, "45 * squeeze":
// a step late, so what reads it may play it in turn, and one switched off
// adds nothing.

import type { Ref } from "../core/index.ts";
import { buildNodes, isBehaviour, type Json, type RackDefinition, type Registry } from "./entity.ts";
import { buildExpression, inputShape, type ExpressionDefinition } from "./expression.ts";
import { isLive, type Called, type Emit, type Live, type Play } from "./live.ts";

/** A name of several words as one: "swell 2" is swell2, "follows finger" followsFinger. */
export const asWord = (name: string): string => {
  const [first = "", ...rest] = name.split(/[^A-Za-z0-9_]+/).filter((part) => part !== "");
  const word = first + rest.map((part) => part[0]!.toUpperCase() + part.slice(1)).join("");
  return /^\d/.test(word) ? `_${word}` : word;
};

/** The words a motion is called by: what a person calls it, and its name in the registry. */
export const wordsOfMotion = (name: string, { label }: ExpressionDefinition): readonly string[] => [...new Set([asWord(label ?? name), asWord(name)])];

const known = new WeakMap<object, ReadonlyMap<string, string>>();
/** The registry's motions by the words they are called by. */
export function motionWords(registry: Pick<Registry, "expressions">): ReadonlyMap<string, string> {
  const { expressions } = registry;
  if (expressions === undefined) return new Map();
  let words = known.get(expressions);
  if (words === undefined) {
    const out = new Map<string, string>();
    // What it is called first, so a label never hides behind another's name.
    for (const which of [0, 1]) for (const [name, one] of Object.entries(expressions)) {
      const word = wordsOfMotion(name, one)[which];
      if (word !== undefined && !out.has(word)) out.set(word, name);
    }
    for (const [name, { was }] of Object.entries(expressions)) if (was !== undefined && !out.has(asWord(was))) out.set(asWord(was), name);
    known.set(expressions, (words = out));
  }
  return words;
}

/** The input what is written first in a call plays: the first its definition says is played, else its first. None for one that goes by itself, or by the beat. */
export function playedInput(one: ExpressionDefinition): string | undefined {
  const takes = Object.entries(one.takes ?? {}).filter(([, from]) => typeof from !== "object");
  return takes.find(([, from]) => typeof from === "string")?.[0] ?? takes[0]?.[0] ?? (one.lands !== undefined ? undefined : Object.keys(one.inputs)[0]);
}
/** Whether a call must say what plays it: nothing stands in for it. */
const mustBePlayed = (one: ExpressionDefinition): boolean => Object.values(one.inputs).some((input) => typeof input === "string") && one.takes === undefined;

/** Plays calls for the group `root`, writing their nodes with `emit`. */
export function playerFor(registry: Registry, root: string, emit: Emit): Play {
  const played = new Map<string, string>();
  return ({ word, args, named, out, copy }: Called): Live => {
    const name = motionWords(registry).get(word);
    if (name === undefined) throw new Error(`there is no function "${word}"`);
    const one = registry.expressions![name]!;
    if (one.measured !== undefined) throw new Error(`"${word}" goes by where a thing is: link it by itself`);
    const port = playedInput(one);
    if (args.length > (port === undefined ? 0 : 1)) throw new Error(`"${word}" takes ${port === undefined ? "only its settings, by name" : "what plays it, then its settings by name"}`);
    if (args.length === 0 && mustBePlayed(one)) throw new Error(`"${word}" needs what plays it, as ${word}(${inputShape(one.inputs[port!]!) === "moment" ? "tap" : "hold"})`);
    const fed: Record<string, Ref> = {};
    for (const [input, from] of Object.entries(one.takes ?? {})) if (typeof from === "object") fed[input] = from.input;
      else if (typeof from === "number" && typeof one.inputs[input] === "string") fed[input] = from;
    if (args.length === 1) fed[port!] = isLive(args[0]) ? args[0].ref : args[0]!;
    const knobs: Record<string, Json> = {};
    // Those that do not go alike: each copy its own.
    if (typeof one.each === "string" && copy !== undefined) knobs[one.each] = Number(one.knobs![one.each]!.default) + copy;
    for (const [key, value] of Object.entries(named)) {
      if (Object.hasOwn(one.inputs, key) && typeof value !== "string") fed[key] = isLive(value) ? value.ref : value;
      else if (Object.hasOwn(one.knobs ?? {}, key)) {
        if (typeof value === "object") throw new Error(`"${key}" of "${word}" is set once: it cannot read what moves`);
        if (typeof value !== typeof one.knobs![key]!.default) throw new Error(`"${value}" cannot be the ${key} of "${word}"`);
        knobs[key] = value;
      } else throw new Error(`"${word}" has no "${key}"`);
    }
    for (const [input, shape] of Object.entries(one.inputs)) if (typeof shape === "string" && !Object.hasOwn(fed, input)) throw new Error(`"${word}" needs its "${input}"`);
    const output = out ?? Object.keys(one.outputs)[0]!;
    if (!Object.hasOwn(one.outputs, output)) throw new Error(`"${word}" has no "${output}"`);
    const key = JSON.stringify([name, fed, knobs]);
    let id = played.get(key);
    if (id === undefined) {
      played.set(key, (id = `~${root}/${word} ${played.size}`));
      for (const [at, node] of Object.entries(buildExpression(id, { expression: name, in: fed, knobs }, registry, buildNodes))) emit(node, at);
    }
    return { ref: `${id}.${output}`, at: 0 };
  };
}

/** What a word reads on the entity: a node, or, of a rule each of many has (rules.ts), theirs, first to last. */
export type RackWords = ReadonlyMap<string, string | readonly string[]>;
/**
 * The motions linked on an entity, by the words a formula reads them by: each output, the first by the name alone. And
 * `nodes`, the entity's own, by theirs, where one is a word and no motion has it: read a step late, as a motion is.
 */
export function rackWords(racks: Readonly<Record<string, RackDefinition>>, registry: Registry, nodes: Readonly<Record<string, unknown>> = {}, each: ReadonlyMap<string, readonly string[]> = new Map()): RackWords {
  const out = new Map<string, string | readonly string[]>();
  for (const [name, rack] of Object.entries(racks)) {
    if (!isBehaviour(rack)) continue;
    Object.keys(registry.expressions?.[rack.behaviour]?.outputs ?? {}).forEach((output, k) => {
      for (const word of [...(k === 0 ? [asWord(name)] : []), `${asWord(name)}.${output}`]) if (!out.has(word)) out.set(word, `${name}.${output}`);
    });
  }
  for (const name of Object.keys(nodes)) if (/^[A-Za-z_]\w*$/.test(name) && !out.has(name)) out.set(name, name);
  for (const [name, all] of each) out.set(name, all);
  return out;
}
