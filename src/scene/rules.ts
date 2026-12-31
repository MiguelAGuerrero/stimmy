// An entity's rules: lines of formulas, each a value of its name that the rest
// of it reads, its states' arrows, its links and its groups' formulas alike:
//
//   "full":  "count(tap.lands, starts(state.playing)) >= 3"
//
// They are data as written, so an editor shows what is behind an arrow that
// reads one and changes it there (web/ui/rule-rows.ts). As the entity is built each
// line becomes a node of its name, and what it is worked out from nodes named
// after it ("full part 1"), all of them primitives the core has.
//
// A line reads the other lines, the entity's inputs and nodes, and by a word:
//
//   tap.lands, tap.x, beat, tempo, hold …   what a formula reads of the running
//                          scene (./senses.ts), places from the entity's middle
//   state.playing          how far on the state so called is: the whole's, or
//                          those of the only thing that has any
//   state.beats            beats since that changed
//   ring.count             how many the group ring has, as its layout says; of a
//                          group in it, the way there: rings.ring.count
//
// and calls, besides a formula's own functions, what remembers:
//
//   was(x, first)          x, a name, as it was a step ago
//   keep(x, when, first)   x as it was the last step `when` was not 0
//   since(when)            seconds since `when` was last not 0, 100 at most
//   starts(x)              1 on the step x stops being 0, else 0
//   each(x)                1 on the step x comes to its next whole number: each(beat)
//   count(x, again)        how often x has started since `again` was last not 0
//   toward(x, seconds, first)  x, eased after over about so many seconds
//
// A rule may be one that each of many has, "shots.far": as many as the group
// so called has copies, or as a rule "shots.count" says. Its line is each's
// own: `i` is which it is, from 0, and a plain name another of its own first
// (`was(far)`). From anywhere, all of them are read by
//
//   sum(shots.live)        added up; most( ) and least( ), the most and least
//   sum(shots.live and shots.at == i)   worked out for each: `shots.` is theirs,
//                          anything else, `i` too, that of what asks; shots.i is
//                          which of them, was(shots.far) theirs a step ago
//   one(shots.far, k)      that of the kth: what a copy reads too, one(shots.far, i)
//
// and unless(x), 1 where x is 0; ease(x), 0 to 1, slow at both ends; and sin,
// cos, sqrt, atan2 and hash, as a formula does.

import type { AmongNode } from "../core/index.ts";
import { BEATS } from "./beat.ts";
import { chartRef, type Chart } from "./chart.ts";
import { CONSTANTS, parseFormula, partsOf, type Expr } from "./formula.ts";
import type { NodeDefinition } from "./entity.ts";
import { asWord } from "./motions.ts";
import { SENSES, type SensesDefinition } from "./senses.ts";

export type Rules = Readonly<Record<string, string>>;
type Arrangements = Readonly<Record<string, object>>;
type From = string | number;
type Nodes = Record<string, NodeDefinition>;
const LONG = 100;
/** The functions a line may call that remember, with what each takes: what an editor offers. */
export const RULE_FUNCTIONS = { was: 1, keep: 2, since: 1, starts: 1, each: 1, count: 2, toward: 2, unless: 1, ease: 1, one: 2 } as const;

/** What the nodes a word needs are called, whichever lines read it. */
const SENSE = "~rule ";
const STATE = "state.";

/** What of a line remembers: worked out once, never for each of many. */
const REMEMBERS = new Set(["was", "keep", "since", "starts", "each", "count", "toward"]);
const argsOf = (e: Expr): readonly Expr[] => ("motion" in e ? e.args : partsOf(e));
/** The value each of many has: the nodes, first to last. */
type Many = (name: string) => readonly From[] | undefined;

/** Nodes from `lines`, each a formula of the others, of inputs, and of what `word` says a name is, if not itself; `many`, what a name is where each of many has one. */
export function linesWritten(lines: Rules, word: (name: string) => From | undefined, many: Many = () => undefined): Nodes {
  const nodes: Nodes = {};
  for (const [name, line] of Object.entries(lines)) {
    let parts = 0;
    /** Where nodes go: among the entity's, or inside what is worked out for each of many. */
    let sink = nodes;
    const node = (definition: NodeDefinition): string => {
      const id = `${name} part ${++parts}`;
      sink[id] = definition;
      return id;
    };
    const both = (op: "add" | "multiply" | "divide", a: From, b: From) => node({ op, a, b });
    const less = (a: From, b: From) => both("add", a, typeof b === "number" ? -b : both("multiply", b, -1));
    const truth = (a: From) => node({ op: "compare", a, test: "!=", b: 0 });
    const floor = (a: From) => node({ op: "math", fn: "floor", a });
    const unless = (x: From) => node({ op: "compare", a: x, test: "==", b: 0 });
    /** A node that reads itself: its name is known before what it is made of. */
    const itself = (made: (own: string) => NodeDefinition): string => {
      const id = node({ op: "constant", value: 0 });
      nodes[id] = made(id);
      return id;
    };
    const starts = (x: From) => {
      const on = truth(x);
      return node({ op: "compare", a: on, test: ">", b: node({ op: "previous", x: on, initial: 0 }) });
    };
    const most = Number.MAX_VALUE;
    const calls: Readonly<Record<string, (...of: From[]) => From>> = {
      floor,
      sin: (a) => node({ op: "math", fn: "sin", a }),
      cos: (a) => node({ op: "math", fn: "cos", a }),
      sqrt: (a) => node({ op: "math", fn: "sqrt", a }),
      atan2: (a, b) => node({ op: "math", fn: "atan2", a, b }),
      hash: (a) => node({ op: "math", fn: "hash", a }),
      round: (x) => floor(both("add", x, 0.5)),
      min: (a, b) => node({ op: "clamp", x: a, min: -most, max: b }),
      max: (a, b) => node({ op: "clamp", x: a, min: b, max: most }),
      abs: (x) => node({ op: "clamp", x, min: both("multiply", x, -1), max: most }),
      clamp: (x, min, max) => node({ op: "clamp", x, min, max }),
      mix: (a, b, t) => node({ op: "mix", a, b, t }),
      unless,
      was: (x, initial = 0) => node({ op: "previous", x, initial: Number(initial) }),
      keep: (value, when, initial = 0) => node({ op: "latch", value, when, initial: Number(initial) }),
      since: (reset) => node({ op: "age", reset, limit: LONG }),
      starts,
      each: (x) => {
        const whole = floor(x);
        return node({ op: "compare", a: whole, test: "!=", b: node({ op: "previous", x: whole, initial: -1 }) });
      },
      count: (x, again = 0) => {
        const come = starts(x);
        const kept = unless(again);
        return itself((own) => ({ op: "multiply", a: both("add", node({ op: "previous", x: own, initial: 0 }), come), b: kept }));
      },
      toward: (x, seconds = 0.2, first = 0) => {
        const share = node({ op: "clamp", x: both("divide", node({ op: "age", reset: 1 }), seconds), min: 0, max: 1 });
        return itself((own) => ({ op: "mix", a: node({ op: "previous", x: own, initial: Number(first) }), b: x, t: share }));
      },
      ease: (x) => {
        const t = node({ op: "clamp", x, min: 0, max: 1 });
        return both("multiply", both("multiply", t, t), less(3, both("multiply", 2, t)));
      },
    };
    const isTheirs = (e: Expr): boolean => ("name" in e ? many(e.name) !== undefined : argsOf(e).some(isTheirs));
    /** `e` for each of many, added up, or the most or least it comes to; of the `which`th alone, where that is said. */
    const over = (fold: string, e: Expr, which?: Expr): From => {
      const fields: Record<string, readonly From[]> = {};
      const inner: Nodes = {};
      const theirs = (e: Expr): From => {
        if (!isTheirs(e)) {
          const was = sink;
          sink = nodes;
          const out = walk(e);
          sink = was;
          return out;
        }
        const [only] = argsOf(e);
        const before = "motion" in e && e.motion === "was" && only !== undefined && "name" in only;
        if ("name" in e || before) {
          const its = "name" in e ? e.name : (only as { readonly name: string }).name;
          const key = before ? `was ${its}` : its;
          fields[key] ??= many(its)!.map((ref) => {
            if (!before || typeof ref === "number") return ref;
            // One for all that ask.
            nodes[`${ref} was`] ??= { op: "previous", x: ref, initial: 0 };
            return `${ref} was`;
          });
          return `@${key}`;
        }
        const called = "motion" in e ? e.motion : "call" in e ? e.call : "";
        if (REMEMBERS.has(called)) throw new Error(`"${name}" asks ${called} for each of many: only was, of one of their values, is known there`);
        return worked(e, theirs);
      };
      sink = inner;
      if (which !== undefined && isTheirs(which)) throw new Error(`"${name}": which of them is not itself of each of many`);
      sink = nodes;
      const at = which === undefined ? undefined : walk(which);
      sink = inner;
      // Where what is first in it is 0, so is all of it: the rest is not worked out.
      const gate = which === undefined && fold === "sum" && "op" in e && (e.op === "*" || e.op === "and") ? theirs(e.a) : undefined;
      const output = theirs(e);
      const size = Math.max(0, ...Object.values(fields).map((all) => all.length));
      if (Object.values(fields).some((all) => all.length !== size)) throw new Error(`"${name}" asks two sets at once, which are not as many`);
      sink = nodes;
      if (Object.keys(fields).length === 0) throw new Error(`"${name}" asks ${which === undefined ? fold : "one"} of what is not of each of many`);
      if (size === 0) return 0;
      return node({
        op: "among",
        others: Array.from({ length: size }, (_, k) => Object.fromEntries(Object.entries(fields).map(([key, all]) => [key, all[k]!]))),
        nodes: inner as AmongNode["nodes"],
        output,
        ...(gate === undefined ? {} : { only: gate }),
        ...(at === undefined ? {} : { at }),
        ...(fold === "sum" ? {} : { fold: fold as "most" | "least" }),
      });
    };
    /** What `e` comes to, what it is made of worked out by `walk`. */
    const worked = (e: Expr, walk: (e: Expr) => From): From => {
      if ("num" in e) return e.num;
      if ("name" in e) return word(e.name) ?? e.name;
      if ("neg" in e) return "num" in e.neg ? -e.neg.num : both("multiply", walk(e.neg), -1);
      if ("not" in e) return unless(walk(e.not));
      if ("op" in e) {
        const [a, b] = [walk(e.a), walk(e.b)];
        switch (e.op) {
          case "+": return both("add", a, b);
          case "-": return less(a, b);
          case "*": return both("multiply", a, b);
          case "/": return both("divide", a, b);
          case "%": return less(a, both("multiply", floor(both("divide", a, b)), b));
          case "^": return node({ op: "math", fn: "pow", a, b });
          case "and": return both("multiply", truth(a), truth(b));
          case "or": return truth(both("add", truth(a), truth(b)));
          default: return node({ op: "compare", a, test: e.op, b });
        }
      }
      const called = "motion" in e ? e.motion : e.call;
      const call = Object.hasOwn(calls, called) ? calls[called] : undefined;
      if (call === undefined) throw new Error(`"${name}" calls "${called}", which a line cannot`);
      return call(...e.args.map(walk));
    };
    const walk = (e: Expr): From => {
      if ("name" in e && many(e.name) !== undefined) throw new Error(`each has its own ${e.name}: sum(${e.name}), or one(${e.name}, 0)`);
      const called = "motion" in e ? e.motion : "call" in e ? e.call : "";
      if (called === "one") {
        const [what, which] = argsOf(e);
        if (what === undefined || which === undefined) throw new Error(`"${name}": one takes what, and which of them`);
        if ("num" in which && "name" in what) return many(what.name)?.[which.num] ?? 0;
        return over("sum", what, which);
      }
      if (called === "sum" || called === "most" || called === "least") return over(called, argsOf(e)[0]!);
      return worked(e, walk);
    };
    const from = walk(parseFormula(line));
    // The last of its parts is the line itself, unless it reads itself.
    const last = `${name} part ${parts}`;
    if (from === last && parts > 0) {
      nodes[name] = nodes[last]!;
      delete nodes[last];
    } else nodes[name] = { op: "add", a: from, b: 0 };
  }
  return nodes;
}

/** The names a line reads, each once, as they are written. */
export function readByLine(line: string): string[] {
  const out = new Set<string>();
  const walk = (e: Expr): void => {
    if ("name" in e) out.add(e.name);
    else if ("neg" in e) walk(e.neg);
    else if ("not" in e) walk(e.not);
    else if ("op" in e) [e.a, e.b].forEach(walk);
    else if ("args" in e) e.args.forEach(walk);
  };
  walk(parseFormula(line));
  return [...out];
}

type Charts = Readonly<Record<string, Chart>>;
/** The states a line means by `state.`, and what they are on: the whole's, or, where it has none, those of the one thing that has some. */
export function mainChart(charts: Charts | undefined): readonly [on: string, chart: Chart] | undefined {
  const whole = charts?.[""];
  if (whole !== undefined) return ["", whole];
  const all = Object.entries(charts ?? {});
  return all.length === 1 ? all[0] : undefined;
}
const outermost = (chart: Chart | undefined): string[] => Object.entries(chart?.states ?? {}).filter(([, state]) => state.in === undefined).map(([id]) => id);
const COUNT = ".count";
/** How many copies a word says: "ring.count", or of what a group holds, "rings.ring.count"; undefined where it is no group, or its count no number. */
export function countWord(name: string, arrangements: Arrangements | undefined): number | undefined {
  if (!name.endsWith(COUNT)) return undefined;
  const [group, ...way] = name.slice(0, -COUNT.length).split(".");
  let at: unknown = Object.entries(arrangements ?? {}).find(([key]) => asWord(key) === group)?.[1];
  for (const step of way) at = Object.entries((at as { readonly each?: object } | undefined)?.each ?? {}).find(([key]) => asWord(key) === step)?.[1];
  const count = (at as { readonly count?: unknown } | undefined)?.count;
  return typeof count === "number" ? count : undefined;
}
/** The node a word of a line's is, where it is no line, node or input by its own name: undefined for one of those, and for a state there is none of. */
export function ruleWord(name: string, charts: Charts | undefined, senses: SensesDefinition | undefined): string | undefined {
  if (senses !== undefined && Object.hasOwn(SENSES, name)) return `${SENSE}${senses.words[name as keyof typeof SENSES]}`;
  if (!name.startsWith(STATE)) return undefined;
  const called = name.slice(STATE.length);
  const [on, chart] = mainChart(charts) ?? [];
  const id = Object.entries(chart?.states ?? {}).find(([key, state]) => key === called || asWord(state.name) === called)?.[0];
  return id !== undefined ? chartRef(on!, id) : called === "beats" ? `${SENSE}state.beats` : undefined;
}

/** The node of the `i`th's own of a rule each of many has. */
export const ofEach = (rule: string, i: number): string => `${rule} ${i}`;
/** The most there may be of what has rules of its own. */
const MOST_OF = 200;
/** The rules each of many has, by the word they are read by: the node of each, first to last. */
export function rulesOfEach(rules: Rules | undefined, arrangements: Arrangements | undefined): ReadonlyMap<string, readonly string[]> {
  if (rules === undefined) return new Map();
  const sizes = eachOf(rules, arrangements);
  return new Map(Object.keys(rules).flatMap((name): [string, string[]][] => {
    const [set, its] = name.split(".");
    const size = its === undefined || its === "count" ? undefined : sizes.get(set!);
    return size === undefined ? [] : [[name, Array.from({ length: size }, (_, k) => ofEach(name, k))]];
  }));
}
/** What has rules of its own, each of many, and how many it is: as a rule says ("doors.count"), or the group so called; none where that is gone, or was never. */
export function eachOf(rules: Rules, arrangements: Arrangements | undefined): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const name of Object.keys(rules)) {
    const [, set, its] = /^(\w+)\.(\w+)$/.exec(name) ?? [];
    if (set === undefined || its === "count" || out.has(set)) continue;
    const said = rules[`${set}${COUNT}`];
    const size = said === undefined ? countWord(`${set}${COUNT}`, arrangements) : Number(said);
    if (size !== undefined && (!Number.isInteger(size) || size < 1 || size > MOST_OF)) throw new Error(`${set}.count is a whole number, 1 to ${MOST_OF}`);
    out.set(set, size ?? 0);
  }
  return out;
}

const made = new WeakMap<Rules, { readonly on: string | undefined; readonly chart: Chart | undefined; readonly senses: SensesDefinition | undefined; readonly arrangements: Arrangements | undefined; readonly nodes: Readonly<Nodes> }>();
/** The nodes an entity's rules are, those its words need among them. */
export function rulesWritten(rules: Rules, charts: Charts | undefined, senses: SensesDefinition | undefined, arrangements?: Arrangements): Readonly<Nodes> {
  const [on, chart] = mainChart(charts) ?? [];
  const had = made.get(rules);
  if (had !== undefined && had.on === on && had.chart === chart && had.senses === senses && had.arrangements === arrangements) return had.nodes;
  const extra: Nodes = {};
  const sense = (name: string): string => {
    const id = `${SENSE}${name}`;
    if (!Object.hasOwn(extra, id)) {
      extra[id] = { op: "constant", value: 0 };
      extra[id] = Object.fromEntries(Object.entries(senses!.nodes[name]!).map(([key, value]) => [key, key !== "op" && typeof value === "string" && Object.hasOwn(senses!.nodes, value) ? sense(value) : value])) as unknown as NodeDefinition;
    }
    return id;
  };
  const word = (name: string): From | undefined => {
    if (Object.hasOwn(rules, name)) return undefined;
    if (Object.hasOwn(CONSTANTS, name)) return CONSTANTS[name];
    const copies = countWord(name, arrangements);
    if (copies !== undefined) return copies;
    const ref = ruleWord(name, charts, senses);
    if (ref === `${SENSE}state.beats`) {
      if (!Object.hasOwn(extra, ref)) Object.assign(extra, linesOfState(on ?? "", outermost(chart)));
    } else if (ref?.startsWith(SENSE) === true) sense(ref.slice(SENSE.length));
    else if (ref === undefined && name.startsWith(STATE)) throw new Error(`there is no state "${name.slice(STATE.length)}"`);
    return ref;
  };
  const each = eachOf(rules, arrangements);
  const many: Many = (name) => {
    const [, set, its] = /^(\w+)\.(\w+)$/.exec(name) ?? [];
    const size = set === undefined ? undefined : each.get(set);
    return size === undefined || its === "count" ? undefined : its === "i" ? Array.from({ length: size }, (_, k) => k) : Object.hasOwn(rules, name) ? Array.from({ length: size }, (_, k) => ofEach(name, k)) : undefined;
  };
  const nodes: Nodes = {};
  const whole: Record<string, string> = {};
  for (const [name, line] of Object.entries(rules)) {
    const size = many(name)?.length;
    if (size === undefined) whole[name] = line;
    else for (let i = 0; i < size; i++) Object.assign(nodes, linesWritten({ [ofEach(name, i)]: line }, (read) => {
      const own = `${name.split(".")[0]}.${read}`;
      return read === "i" ? i : many(own) !== undefined ? ofEach(own, i) : word(read);
    }, many));
  }
  Object.assign(nodes, linesWritten(whole, word, many));
  const all = { ...extra, ...nodes };
  made.set(rules, { on, chart, senses, arrangements, nodes: all });
  return all;
}

/** `state.beats`: beats since one of `states` was last arrived at. */
function linesOfState(on: string, states: readonly string[]): Nodes {
  const at = `${SENSE}state.`;
  const come = states.map((_, k) => `come${k}`);
  const lines: Rules = {
    ...Object.fromEntries(come.map((name, k) => [`${at}${name}`, `starts(s${k} > 0.5)`])),
    [`${at}beats`]: `beats - keep(beats, ${come.length === 0 ? "0" : come.join(" + ")})`,
  };
  return linesWritten(lines, (name) => {
    if (name === "beats") return BEATS;
    const k = /^s(\d+)$/.exec(name)?.[1];
    return k !== undefined ? chartRef(on, states[Number(k)]!) : `${at}${name}`;
  });
}
