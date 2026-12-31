// Charts: a thing's states as one diagram (docs/mockups/group-states.html,
// docs/states-plan.md). A state is on or off; an arrow takes a chart from one
// to another once what it reads is so. An event is never asked for: a tap or a
// hold changes an input, and an arrow reads that input as it reads any other
// value: a property, a value of the chart's own that its states fill and
// drain, how long a state has been on, or whether one is.
//
// States nest one deep. Those inside another run while it is on, from the
// first of them. On a group the outer states are the group's, and those inside
// one are each copy's own: every copy is in one of them by itself.
//
// Whose value is read is a selector's business. In a group's copies: the one
// before, the one after, the nearest, all the others, the group; from the
// group, its copies. Which copies those are is worked out once, as the patch
// is built, from where each is at rest, so a reading is a node like any other.
// Two are worked out as it runs, from where each copy is and how large it is
// by then: those it is `touching`, and those `near` it. What it has to do with
// them all is a value of each copy's too (`MEETING`): how far the closest is,
// how many it touches, how many are near, and where it is itself.
//
// Where a selector finds several they are made one: the most, the least, the
// average or all of them together (of states, how many are on); where it finds
// none, nothing is so, unless the condition says that is as good (`orNone`).
//
// A motion may read through a selector too, wherever it takes a source:
// "@nearest(petals) most › petals (each).scale" (`written`). It is then played
// a copy at a time, as one that hears an input of the copy's own is.
//
// Everything is read a step late, or `ago` seconds, so copies may read each
// other, and a state itself, without a loop. All of it compiles to the core's
// nodes; nothing here runs.

import type { Node, Property, Ref } from "../core/index.ts";
import type { NodeDefinition } from "./entity.ts";
import type { Scope } from "./formula.ts";
import { heardBy, ownOf, thingOf } from "./reach.ts";

/** Finds components from one: absent, the one that reads. */
export const SELECTORS = ["group", "previous", "next", "nearest", "touching", "near", "others", "copies"] as const;
export type Selector = (typeof SELECTORS)[number];
export const FOLDS = ["most", "average", "least", "total"] as const;
export type Fold = (typeof FOLDS)[number];
/** The selectors that may find several. */
export const MANY: ReadonlySet<Selector> = new Set(["nearest", "touching", "near", "others", "copies"]);
/** Those worked out as it runs, from where the copies are. */
export const MOVING: ReadonlySet<Selector> = new Set(["touching", "near"]);
/**
 * What a copy is among the rest, now, in pixels of its group: from its edge to
 * the closest other's (less than 0, how deep in it), how many it touches, how
 * many are near (closer, edge to edge, than their two sizes; those it touches
 * too), and where its middle is, from its group's.
 */
export const MEETING = ["its gap", "its touching", "its near", "its across", "its down"] as const;
export type Meeting = (typeof MEETING)[number];
export const isMeeting = (read: string): read is Meeting => (MEETING as readonly string[]).includes(read);

/** Where one of a group's copies is and how large, as the nodes and properties that say so. */
export interface Body {
  readonly x: Ref;
  readonly y: Ref;
  /** From its middle to its edge: what of its own adds up to that, before its scale. */
  readonly radius: readonly { readonly ref: Ref; readonly times: number }[];
  readonly scale: Ref;
}
/** Where each of `bodies` is and how large, given what each name is now. */
const placedBy = (bodies: readonly Body[], now: (ref: string) => number | undefined) => {
  const at = (ref: Ref) => (typeof ref === "number" ? ref : now(ref) ?? 0);
  return bodies.map(({ x, y, radius, scale }) => ({ x: at(x), y: at(y), r: at(scale) * radius.reduce((sum, { ref, times }) => sum + times * at(ref), 0) }));
};
/** Which of `bodies` the `i`th is touching, or near, given what each name is now: itself never. For an editor to show; the engine's own is `chartNodes`. */
export function metBy(of: Selector, i: number, bodies: readonly Body[], now: (ref: string) => number | undefined): number[] {
  const placed = placedBy(bodies, now);
  const me = placed[i];
  return me === undefined ? [] : placed.flatMap((it, j) => (j !== i && Math.hypot(it.x - me.x, it.y - me.y) < (it.r + me.r) * (of === "near" ? 2 : 1) ? [j] : []));
}
/** What `read` comes to for the `i`th of `bodies`, likewise; undefined where there is nothing to say. */
export function meetingBy(read: Meeting, i: number, bodies: readonly Body[], now: (ref: string) => number | undefined): number | undefined {
  if (read === "its touching" || read === "its near") return bodies.length === 0 ? undefined : metBy(read === "its near" ? "near" : "touching", i, bodies, now).length;
  const placed = placedBy(bodies, now);
  const me = placed[i];
  if (me === undefined) return undefined;
  if (read === "its across") return me.x;
  if (read === "its down") return me.y;
  const gaps = placed.flatMap((it, j) => (j === i ? [] : [Math.hypot(it.x - me.x, it.y - me.y) - it.r - me.r]));
  return gaps.length === 0 ? undefined : Math.min(...gaps);
}

/**
 * A value, and whose. `read` is a property ("disc.radius"), one of the scene's
 * inputs ("hit"), what is remembered of one ("tapRecent(hit)", a motion of
 * one input; "tapCount(hit) in 0.75", looking back so many seconds), a state or a value of a chart (`chartRef`), what a copy
 * is among the rest (`MEETING`), a formula of the scene's ("formula early", named.ts), "time": seconds since the state it is in came on, or how
 * often an input has come since then ("times(hit)", so `times(onBeat)` is beats).
 */
export interface Reading {
  readonly of?: Selector;
  readonly read: string;
  /** What several are made. The most, if absent. */
  readonly fold?: Fold;
  /** As it was this many seconds ago. */
  readonly ago?: number;
}
export interface Condition extends Reading {
  readonly test: ">" | "<";
  readonly at: number;
  /** Only as it becomes so: for an input that is a moment, which one touch gives for several steps. */
  readonly rises?: true;
  /** So too where the selector finds none: the first of a row has no previous one to wait for. */
  readonly orNone?: true;
}
export interface ChartState {
  readonly name: string;
  /** The state it is inside. */
  readonly in?: string;
  /** Where an editor draws it. */
  readonly x: number;
  readonly y: number;
  /** What it adds to the chart's values each second. */
  readonly does?: Readonly<Record<string, number>>;
}
export interface ChartArrow {
  readonly from: string;
  readonly to: string;
  /** Taken once all it reads is so; else any. */
  readonly all?: true;
  /** Seconds it takes the look of one to become the other's. `CHART_OVER` if absent. */
  readonly over?: number;
  readonly when: readonly Condition[];
}
/** A value of the chart's own, 0 to 1. */
export interface ChartValue {
  readonly name: string;
  /** On a group: each copy has its own. */
  readonly each?: true;
  readonly start: number;
}
export interface Chart {
  readonly states: Readonly<Record<string, ChartState>>;
  readonly arrows: Readonly<Record<string, ChartArrow>>;
  readonly values?: Readonly<Record<string, ChartValue>>;
}

/** Those of a chart's states inside `box`, or its outermost, in order: the first is where it starts. */
export const statesInside = (chart: Chart, box?: string): string[] => Object.keys(chart.states).filter((id) => chart.states[id]!.in === box);

/** What a state or a value of the chart on `on` (a component; "" for the whole entity) is called wherever it is read. */
export const chartRef = (on: string, id: string): string => `${on === "" ? "*" : on} states.${id}`;
/**
 * How far on a state is, 0 to 1, while an arrow is on its way: what motions are
 * played by. Those of one level always come to 1 between them, so all that the
 * states move goes together, from wherever it had got to if turned back.
 */
export const shareRef = (on: string, id: string): string => `${chartRef(on, id)}.share`;
/** Seconds an arrow takes, unless it says. */
export const CHART_OVER = 0.6;
/** The chart and the state or value `ref` names, among `charts`. */
export function chartAt(charts: Readonly<Record<string, Chart>> | undefined, ref: string): { readonly on: string; readonly chart: Chart; readonly id: string } | undefined {
  for (const [on, chart] of Object.entries(charts ?? {})) {
    const start = chartRef(on, "");
    if (!ref.startsWith(start)) continue;
    const id = ref.slice(start.length).replace(/\.share$/, "");
    if (Object.hasOwn(chart.states, id) || Object.hasOwn(chart.values ?? {}, id)) return { on, chart, id };
  }
  return undefined;
}

/** A reading as a source: what a motion of the group `group` takes it by. */
export const written = (reading: Reading, group = ""): string => `@${reading.of ?? "this"}(${group}) ${reading.fold ?? "most"}${reading.ago ? ` ${reading.ago}s` : ""} › ${reading.read}`;
export function readingOf(source: string): { readonly reading: Reading; readonly group: string } | undefined {
  const match = /^@(\w+)\((.*?)\) (\w+)(?: ([\d.]+)s)? › (.*)$/.exec(source);
  if (match === null) return undefined;
  const [, of, group, fold, ago, read] = match;
  return { group: group!, reading: { ...(of === "this" ? {} : { of: of as Selector }), read: read!, ...(fold === "most" ? {} : { fold: fold as Fold }), ...(ago === undefined ? {} : { ago: Number(ago) }) } };
}

/** A source, or what a chart reads, with the components it names called by `to`. */
export function readBy(text: string, to: (component: string) => string): string {
  if (isMeeting(text) || text.startsWith("formula ")) return text;
  const source = readingOf(text);
  if (source !== undefined) return written({ ...source.reading, read: readBy(source.reading.read, to) }, to(`${source.group} (path)`).replace(/ \(path\)$/, ""));
  const dot = text.indexOf(".");
  if (dot < 0) return to(text);
  const thing = text.slice(0, dot);
  return `${thing.endsWith(" states") ? `${to(thing.slice(0, -" states".length))} states` : to(thing)}${text.slice(dot)}`;
}
/** Charts with the components they are on, and read, called by `to`. */
export const chartsBy = (charts: Readonly<Record<string, Chart>>, to: (component: string) => string): Record<string, Chart> =>
  Object.fromEntries(Object.entries(charts).map(([on, chart]) => [to(on), { ...chart, arrows: Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]) => [id, { ...arrow, when: arrow.when.map((one) => (inputOf(one.read) !== undefined || one.read === "time" || isMeeting(one.read) ? one : { ...one, read: readBy(one.read, to) })) }])) }]));

/** What is remembered of an input, and how many seconds back it looks if it says. */
export interface Memory {
  readonly expression: string;
  readonly input: string;
  readonly within?: number;
}
/** The input whose comings since the state came on `read` counts. */
export const timesOf = (read: string): string | undefined => /^times\((.+)\)$/.exec(read)?.[1];
export const timesRead = (input: string): string => `times(${input})`;
export const memoryOf = (read: string): Memory | undefined => {
  if (timesOf(read) !== undefined) return undefined;
  const match = /^(\w+)\((.+)\)(?: in ([\d.]+))?$/.exec(read);
  return match === null ? undefined : { expression: match[1]!, input: match[2]!, ...(match[3] === undefined ? {} : { within: Number(match[3]) }) };
};
/** The same as it is read: "tapCount(hit) in 0.75". */
export const memoryRead = ({ expression, input, within }: Memory): string => `${expression}(${input})${within === undefined ? "" : ` in ${within}`}`;
const isInput = (read: string) => read !== "time" && !isMeeting(read) && !read.includes(".") && !read.startsWith("formula ") && timesOf(read) === undefined;
/** The input `read` listens to, if it is one, a memory of one, or how often it came. */
export const inputOf = (read: string): string | undefined => timesOf(read) ?? memoryOf(read)?.input ?? (isInput(read) ? read : undefined);
/** What copy `i`'s chart hears `input` as: only a touch of that copy, whoever the group says answers. */
export const TOUCHED = "touched ";

/** A group whose copies have states, or read each other, as an expanded definition keeps it. */
export interface Charted {
  readonly arrangement: string;
  readonly path: string;
  readonly copies: readonly Scope[];
  /** What each is called, for a component's instances. */
  readonly names?: readonly string[];
  /** Where each is as it runs; none where one of them has no body. */
  readonly bodies: readonly Body[];
  /** What its copies' motions read through a selector. */
  readonly readings: readonly string[];
}

/** The inputs the copies of a chart listen to by themselves. */
export function ownInputs(chart: Chart): string[] {
  const out = new Set<string>();
  for (const { from, when } of Object.values(chart.arrows)) for (const { of, read } of when) {
    const input = inputOf(read);
    // What one of its things sounds is that thing's, not a touch.
    if (input === undefined || of === "group" || input.endsWith(" (each)")) continue;
    if (chart.states[from]?.in !== undefined || of === "copies") out.add(input);
  }
  return [...out];
}
/** What a chart gives each copy for itself: its inner states, and the values it says each has. */
export const ownRefs = (on: string, chart: Chart): string[] => [
  ...Object.keys(chart.states).filter((id) => chart.states[id]!.in !== undefined).flatMap((id) => [chartRef(on, id), shareRef(on, id)]),
  ...Object.keys(chart.values ?? {}).filter((id) => chart.values![id]!.each === true).map((id) => chartRef(on, id)),
];

/** Which copies `of` finds from copy `i`, where that does not change as they move (`metBy`): the nearest are all those as near as the nearest, give or take a twentieth. */
export function foundFrom(of: Selector | undefined, i: number, copies: readonly Scope[]): number[] {
  if (of === undefined) return [i];
  if (of === "previous") return i > 0 ? [i - 1] : [];
  if (of === "next") return i < copies.length - 1 ? [i + 1] : [];
  if (of === "group" || MOVING.has(of)) return [];
  const all = copies.map((_, j) => j);
  if (of === "copies") return all;
  const others = all.filter((j) => j !== i);
  if (of === "others") return others;
  const far = (j: number) => Math.hypot(copies[j]!.x! - copies[i]!.x!, copies[j]!.y! - copies[i]!.y!);
  const least = Math.min(...others.map(far));
  return others.filter((j) => far(j) <= least * 1.05 + 0.5);
}

/** The machine that says which of a chart's states is on: the outermost, or those inside `box`. Its phase is the state's id; while `box` is off, `OFF`. */
export const machineRef = (on: string, box?: string): string => `${chartRef(on, "")}at${box === undefined ? "" : ` in ${box}`}`;

const PATH = " (path)";
/** Who reads, for `refOf`. */
export interface Reader {
  /** What the chart is on. */
  readonly on: string;
  /** The state the reader's is inside. */
  readonly box?: string;
  /** Its group, and which copy; without them, the whole. */
  readonly arrangement?: string;
  readonly copy?: number;
  /** What its copies are called, for a component's instances (`thingOf`). */
  readonly names?: readonly string[] | undefined;
  /** Whether each copy has `name` for itself, among a chart's states and values, and properties. */
  readonly isOwn: (name: string) => boolean;
  readonly hasOwn: (property: string) => boolean;
}
/** The node, or the input, that is `read` for the reader, now; undefined where there is none (a copy's state, asked of the whole). */
export function refOf(read: string, reader: Reader): string | undefined {
  const { on, box, arrangement, copy, names, isOwn, hasOwn } = reader;
  const mine = (name: string) => (arrangement === undefined || copy === undefined ? name : ownOf(arrangement, copy, name));
  if (read === "time") return mine(machineRef(on, box));
  if (timesOf(read) !== undefined) return copy !== undefined && box === undefined ? undefined : `${mine(machineRef(on, box))} ${read}`;
  if (read.startsWith("formula ")) return mine(read);
  if (isMeeting(read)) return copy === undefined ? undefined : mine(`${chartRef(on, "")}${read}`);
  // What a thing of this copy's sounds, or a property of it that is not the group's to say; one that has none reads its first, as a component by itself.
  const group = arrangement ?? (on.endsWith(PATH) ? on.slice(0, -PATH.length) : undefined);
  const thing = group === undefined ? undefined : thingOf(read, group, copy ?? 0, names);
  if (thing !== undefined && (read.endsWith(" (each)") || (!isOwn(read) && !hasOwn(mine(read)) && hasOwn(thing)))) return thing;
  if (memoryOf(read) !== undefined) return `${mine(chartRef(on, ""))}${read}.amount`;
  if (isInput(read)) return arrangement === undefined || copy === undefined ? read : heardBy(arrangement, copy, `${TOUCHED}${read}`);
  if (arrangement !== undefined && copy === undefined) return isOwn(read) ? undefined : read;
  return arrangement !== undefined && (isOwn(read) || hasOwn(mine(read))) ? mine(read) : read;
}

/** The phase of what is inside a state while that one is off. */
export const OFF = "off";

/** What the parts of a chart are built with. */
interface Around {
  readonly properties: Readonly<Record<string, Property>>;
  /** The groups of the entity whose copies have parts of their own. */
  readonly charted: readonly Charted[];
}

/** The nodes of every chart, and of every selector a motion reads through. */
export function chartNodes(charts: Readonly<Record<string, Chart>>, { properties, charted }: Around): Record<string, NodeDefinition> {
  const nodes: Record<string, NodeDefinition> = {};
  const add = (id: string, node: Node | NodeDefinition): string => {
    nodes[id] ??= node as NodeDefinition;
    return id;
  };
  const sum = (id: string, parts: readonly (string | number)[]): string | number => {
    let at: string | number = parts[0] ?? 0;
    for (let k = 1; k < parts.length; k++) at = add(`${id} +${k}`, { op: "add", a: at, b: parts[k]! });
    return at;
  };
  const peak = (id: string, a: string, b: string, test: ">" | "<"): string => add(id, { op: "mix", a, b, t: add(`${id} is`, { op: "compare", a: b, test, b: a }) });
  /** `ref` among the copies' own, if it is one: the chart's inner states and each copy's values. */
  const own = new Set(Object.entries(charts).flatMap(([on, chart]) => (charted.some(({ path }) => path === on) ? ownRefs(on, chart) : [])));
  const startOf = (ref: string): number => {
    const chart = chartAt(charts, ref);
    return chart?.chart.values?.[chart.id]?.start ?? properties[ref]?.rest ?? 0;
  };

  /** What copy `i` of `group` gives the rest to find it by: where it is and how large, a step ago. */
  const bodyOf = (group: Charted, i: number) => {
    const { x, y, radius, scale } = group.bodies[i]!;
    const name = (what: string) => ownOf(group.arrangement, i, `its ${what} was`);
    const was = (what: string, ref: Ref, initial: number): Ref => (typeof ref === "number" ? ref : add(name(what), { op: "previous", x: ref, initial }));
    const size = sum(name("size"), radius.map(({ ref, times }, k) => add(`${name("size")} of ${k}`, { op: "multiply", a: ref, b: times })));
    return { x: was("x", x, group.copies[i]!.x!), y: was("y", y, group.copies[i]!.y!), r: was("r", add(name("whole size"), { op: "multiply", a: size, b: scale }), 0) };
  };
  /** Of copy `i` and each other: what `output` comes to, all of it together, of all or `only` some. `gap` is from edge to edge, `reach` their two sizes; `v` is what each `has`. */
  const amongAll = (id: string, group: Charted, i: number, output: Ref, more: { readonly fold?: "most" | "least"; readonly only?: string; readonly has?: readonly string[] } = {}): string => {
    const me = bodyOf(group, i);
    return add(id, {
      op: "among",
      others: group.copies.map((_, j) => ({ ...bodyOf(group, j), ...(more.has === undefined ? {} : { v: more.has[j]! }) })),
      self: i,
      nodes: {
        "less x": { op: "multiply", a: me.x, b: -1 }, "less y": { op: "multiply", a: me.y, b: -1 },
        dx: { op: "add", a: "@x", b: "less x" }, dy: { op: "add", a: "@y", b: "less y" },
        xx: { op: "multiply", a: "dx", b: "dx" }, yy: { op: "multiply", a: "dy", b: "dy" },
        square: { op: "add", a: "xx", b: "yy" }, away: { op: "math", fn: "sqrt", a: "square" },
        reach: { op: "add", a: "@r", b: me.r }, "less reach": { op: "multiply", a: "reach", b: -1 },
        gap: { op: "add", a: "away", b: "less reach" },
        touching: { op: "compare", a: "gap", test: "<", b: 0 }, near: { op: "compare", a: "gap", test: "<", b: "reach" },
      },
      output,
      ...(more.fold === undefined ? {} : { fold: more.fold }),
      ...(more.only === undefined ? {} : { only: more.only }),
    });
  };
  /** One of `MEETING`, under the name it is read by. */
  const meeting = (read: Meeting, ref: string, group: Charted, i: number): string => {
    if (read === "its across" || read === "its down") return add(ref, { op: "add", a: group.bodies[i]![read === "its across" ? "x" : "y"], b: 0 });
    if (read === "its gap") return amongAll(ref, group, i, "gap", { fold: "least" });
    return amongAll(ref, group, i, read === "its touching" ? "touching" : "near");
  };
  /** What those copy `i` is touching, or near, have of `refs`: the most, the least or the average, 0 where there are none; and how many there are. */
  const metValue = (what: Reading, group: Charted, i: number, refs: readonly string[]): { readonly value: string; readonly many: string } => {
    const { of, fold = "most" } = what;
    const many = one(of === "near" ? "its near" : "its touching", group.path, group, i, undefined)!;
    const id = ownOf(group.arrangement, i, written(what, group.arrangement));
    const its = `${id} of them`;
    if (fold === "average") {
      const total = amongAll(its, group, i, "@v", { only: of!, has: refs });
      return { many, value: add(`${id} mean`, { op: "divide", a: total, b: add(`${id} by`, { op: "clamp", x: many, min: 1, max: refs.length }) }) };
    }
    if (fold === "total") return { many, value: amongAll(its, group, i, "@v", { only: of!, has: refs }) };
    return { many, value: amongAll(its, group, i, "@v", { only: of!, has: refs, fold }) };
  };

  /** How often `input` has risen since the machine `at` last went from one of `ids` to another; what rises on that very step is the first. */
  const counts = (ref: string, input: string, at: string, ids: readonly string[]): string => {
    const came = sum(`${at} new`, ids.map((id) => add(`${at} came ${id}`, { op: "compare", a: `${at}=${id}`, test: ">", b: add(`${at} left ${id}`, { op: "previous", x: `${at}=${id}` }) })));
    const is = add(`${ref} is`, { op: "compare", a: input, test: ">", b: 0.1 });
    const rose = add(`${ref} rose`, { op: "compare", a: is, test: ">", b: add(`${ref} before`, { op: "previous", x: is }) });
    return add(ref, { op: "add", a: add(`${ref} had`, { op: "mix", a: add(`${ref} last`, { op: "previous", x: ref }), b: 0, t: came }), b: rose });
  };

  /** Where one value is now: copy `i` of `group`'s, or the whole's; undefined where there is none. `box` is the state the reader's is inside. */
  const one = (read: string, on: string, group: Charted | undefined, i: number | undefined, box: string | undefined): string | undefined => {
    const reader: Reader = { on, ...(box === undefined ? {} : { box }), ...(group === undefined ? {} : { arrangement: group.arrangement, names: group.names }), ...(i === undefined ? {} : { copy: i }), isOwn: (name) => own.has(name), hasOwn: (name) => Object.hasOwn(properties, name) };
    const ref = refOf(read, reader);
    if (isMeeting(read)) return ref === undefined || group === undefined || group.bodies.length === 0 ? undefined : meeting(read, ref, group, i!);
    const input = timesOf(read);
    if (input !== undefined && ref !== undefined) counts(ref, refOf(input, reader)!, ref.slice(0, -read.length - 1), statesInside(charts[on]!, box));
    const memory = memoryOf(read);
    if (memory !== undefined) add(ref!.slice(0, -".amount".length), { expression: memory.expression, in: { [memory.expression.startsWith("hold") ? "hold" : "tap"]: refOf(memory.input, reader)! }, ...(memory.within === undefined ? {} : { knobs: { within: memory.within } }) });
    return ref;
  };
  /** The same a step late, or `ago`. */
  const late = (ref: string, ago: number | undefined): string => {
    const id = `${ref} was${ago ? ` ${ago}` : ""}`;
    return add(id, ago ? { op: "delay", x: ref, seconds: ago } : { op: "previous", x: ref, initial: startOf(ref) });
  };
  /** Of all copies: for each, the most (or least) before and after it, so `others` costs a few nodes a copy, however many there are. */
  const runs = (key: string, refs: readonly string[], test: ">" | "<") => {
    const [before, after] = [[refs[0]!], [refs.at(-1)!]];
    for (let k = 1; k < refs.length; k++) {
      before.push(peak(`${key} to ${k}`, before[k - 1]!, refs[k]!, test));
      after.unshift(peak(`${key} from ${refs.length - 1 - k}`, after[0]!, refs[refs.length - 1 - k]!, test));
    }
    return { before, after };
  };
  /** Where a reading is, for copy `i` of `group` or the whole; undefined where its selector finds nothing. */
  const reading = (what: Reading, on: string, group: Charted | undefined, i: number | undefined, box: string | undefined): string | undefined => {
    const { of, read, fold = "most", ago } = what;
    if (of === undefined || of === "group" || group === undefined) {
      const ref = one(read, on, group, of === "group" ? undefined : i, of === "group" ? undefined : box);
      return ref === undefined ? undefined : late(ref, ago);
    }
    if (i === undefined && of !== "copies") return undefined;
    const from = (j: number) => {
      const ref = one(read, on, group, j, box);
      return ref === undefined ? undefined : late(ref, ago);
    };
    if (MOVING.has(of)) {
      const refs = group.copies.map((_, j) => from(j));
      return group.bodies.length < 2 || refs.includes(undefined) ? undefined : metValue(what, group, i!, refs as string[]).value;
    }
    const all = of === "others" || of === "copies";
    const refs = (all ? group.copies.map((_, j) => j) : foundFrom(of, i!, group.copies)).map(from).filter((ref) => ref !== undefined);
    const test = fold === "least" ? "<" : ">";
    if (!all) {
      if (refs.length < 2) return refs[0];
      const id = ownOf(group.arrangement, i!, written(what, group.arrangement));
      if (fold === "average") return add(`${id} mean`, { op: "multiply", a: sum(id, refs), b: 1 / refs.length });
      if (fold === "total") return add(`${id} all`, { op: "add", a: sum(id, refs), b: 0 });
      return refs.slice(1).reduce((most, ref, k) => peak(`${id} ${k}`, most, ref, test), refs[0]!);
    }
    const key = `~${group.arrangement}/${written({ ...what, of: "copies" }, group.arrangement)}`;
    if (fold === "average" || fold === "total") {
      const total = sum(key, refs);
      if (fold === "total") {
        if (of === "copies") return add(`${key} all`, { op: "add", a: total, b: 0 });
        return refs.length < 2 ? undefined : add(`${key} but ${i} all`, { op: "add", a: total, b: add(`${key} less ${i}`, { op: "multiply", a: refs[i!]!, b: -1 }) });
      }
      if (of === "copies") return add(`${key} mean`, { op: "multiply", a: total, b: 1 / refs.length });
      if (refs.length < 2) return undefined;
      const less = add(`${key} less ${i}`, { op: "multiply", a: refs[i!]!, b: -1 });
      return add(`${key} but ${i} mean`, { op: "multiply", a: add(`${key} but ${i}`, { op: "add", a: total, b: less }), b: 1 / (refs.length - 1) });
    }
    const { before, after } = runs(key, refs, test);
    if (of === "copies") return before.at(-1);
    const [left, right] = [before[i! - 1], after[i! + 1]];
    return left === undefined ? right : right === undefined ? left : peak(`${key} but ${i}`, left, right, test);
  };

  /** Where whether a condition is so is. */
  const flag = (condition: Condition, on: string, group: Charted | undefined, i: number | undefined, box: string | undefined): string | undefined => {
    const ref = reading(condition, on, group, i, box);
    if (ref === undefined) return condition.orNone === true ? add("~so", { op: "add", a: 1, b: 0 }) : undefined;
    const id = `${ref} ${condition.test} ${condition.at}`;
    add(`${id} is`, { op: "compare", a: ref, test: condition.test, b: condition.at });
    // Read for the first time, it is not known yet: a chart changed as it runs takes no arrow by mistake.
    add(`${ref} known`, { op: "previous", x: 1 });
    // Of those it touches: none is no answer, whichever side of the line 0 is on.
    if (condition.of !== undefined && MOVING.has(condition.of)) {
      const many = one(condition.of === "near" ? "its near" : "its touching", on, group, i, box)!;
      add(id, { op: "multiply", a: `${id} is`, b: add(`${id} any`, { op: "multiply", a: `${ref} known`, b: add(`${id} found`, { op: "compare", a: many, test: ">", b: 0 }) }) });
    } else add(id, { op: "multiply", a: `${id} is`, b: `${ref} known` });
    if (condition.rises !== true) return id;
    // As it was, known or not: what is so from the start has not become so.
    add(`${id} before`, { op: "previous", x: `${id} is` });
    return add(`${id} rose`, { op: "compare", a: id, test: ">", b: `${id} before` });
  };
  /**
   * How far on each of `ids`, the states of the machine `at`, is. All go at one
   * pace, that of the arrow taken last: `pace` is worked out from the states it
   * left and came to, and kept until the next.
   */
  const shares = (at: string, ids: readonly string[], chart: Chart, start: string | undefined, name: (id: string) => string, outer: string | number = CHART_OVER): string | number => {
    const ways = Object.values(chart.arrows).filter(({ from, to }) => ids.includes(from) && ids.includes(to));
    const over = ways.map((arrow) => add(`${at} ${arrow.from} to ${arrow.to}`, { op: "multiply", a: add(`${at} left ${arrow.from}`, { op: "previous", x: `${at}=${arrow.from}` }), b: `${at}=${arrow.to}` }));
    const apart = ways.map((arrow, k) => ({ taken: over[k]!, more: (arrow.over ?? CHART_OVER) - CHART_OVER })).filter(({ more }) => more !== 0);
    // Two arrows between the same two are one way: the first says.
    const said = apart.filter(({ taken }, k) => apart.findIndex((other) => other.taken === taken) === k);
    let over_: string | number = CHART_OVER;
    if (said.length > 0 || typeof outer === "string") {
      const left = (id: string) => add(`${at} left ${id}`, { op: "previous", x: `${at}=${id}` });
      // Turned on or off with the state it is inside, it goes as that one does.
      const around = typeof outer === "number" ? [] : [add(`${at} around`, { op: "multiply", a: add(`${at} edge`, { op: "add", a: left(OFF), b: `${at}=${OFF}` }), b: add(`${at} around more`, { op: "add", a: outer, b: -CHART_OVER }) })];
      const wanted = sum(`${at} over`, [CHART_OVER, ...around, ...said.map(({ taken, more }) => add(`${taken} more`, { op: "multiply", a: taken, b: more }))]);
      const changed = sum(`${at} went`, [...ids, ...(typeof outer === "string" ? [OFF] : [])].map((id) => add(`${at} came ${id}`, { op: "compare", a: `${at}=${id}`, test: ">", b: left(id) })));
      over_ = add(`${at} pace`, { op: "latch", value: wanted, when: changed, initial: CHART_OVER });
    }
    add(`${at} dt`, { op: "age", reset: 1 });
    // Three times as long as it takes to go most of the way: over it, 95% there.
    add(`${at} third`, { op: "multiply", a: over_, b: 1 / 3 });
    add(`${at} span`, { op: "add", a: `${at} dt`, b: `${at} third` });
    add(`${at} goes`, { op: "divide", a: `${at} dt`, b: `${at} span` });
    for (const id of ids) {
      const its = `${name(id)}.share`;
      add(`${its} last`, { op: "previous", x: its, initial: id === start ? 1 : 0 });
      add(`${its} near`, { op: "mix", a: `${its} last`, b: `${at}=${id}`, t: `${at} goes` });
      // Within a thousandth it is there, so the page can rest.
      add(`${its} off`, { op: "add", a: `${its} near`, b: add(`${its} less`, { op: "multiply", a: `${at}=${id}`, b: -1 }) });
      add(`${its} square`, { op: "multiply", a: `${its} off`, b: `${its} off` });
      add(its, { op: "mix", a: `${its} near`, b: `${at}=${id}`, t: add(`${its} there`, { op: "compare", a: `${its} square`, test: "<", b: 0.000001 }) });
    }
    return over_;
  };
  const switchesOf = (chart: Chart, box: string | undefined, on: string, group: Charted | undefined, i: number | undefined) => Object.values(chart.arrows).flatMap((arrow) => {
    if (chart.states[arrow.from] === undefined || chart.states[arrow.to] === undefined) throw new Error(`an arrow of the states of "${on}" joins "${arrow.from}" to "${arrow.to}", and one is not a state`);
    if (chart.states[arrow.from]!.in !== box || chart.states[arrow.to]!.in !== box) return [];
    const flags = arrow.when.map((condition) => flag(condition, on, group, i, box));
    if (arrow.all !== true || flags.length < 2) return flags.filter((when) => when !== undefined).map((when) => ({ from: arrow.from, when, to: arrow.to }));
    if (flags.includes(undefined)) return [];
    const when = (flags as string[]).reduce((so, next) => add(`${so} & ${next}`, { op: "multiply", a: so, b: next }));
    return [{ from: arrow.from, when, to: arrow.to }];
  });

  for (const [on, chart] of Object.entries(charts)) {
    const top = statesInside(chart);
    if (top.length === 0) continue;
    const group = charted.find(({ path }) => path === on);
    const at = machineRef(on);
    // The value of a chart that nothing asks the time of rests, and so may the page.
    const timed = Object.values(chart.arrows).some(({ when }) => when.some(({ read }) => read === "time"));
    const phase = { output: timed ? "@age" : 1 } as const;
    add(at, { op: "group", start: top[0]!, phases: Object.fromEntries(top.map((id) => [id, phase])), switches: switchesOf(chart, undefined, on, group, undefined) });
    for (const id of top) add(chartRef(on, id), { op: "add", a: `${at}=${id}`, b: 0 });
    const pace = shares(at, top, chart, top[0], (id) => chartRef(on, id));
    const subjects = group === undefined ? [undefined] : group.copies.map((_, i) => i);
    for (const box of top) {
      const inside = statesInside(chart, box);
      if (inside.length === 0) continue;
      const off = add(`${at} not ${box}`, { op: "compare", a: `${at}=${box}`, test: "==", b: 0 });
      for (const i of subjects) {
        const mine = (name: string) => (i === undefined ? name : ownOf(group!.arrangement, i, name));
        const its = mine(machineRef(on, box));
        add(its, {
          op: "group",
          start: OFF,
          phases: { [OFF]: { output: 0 }, ...Object.fromEntries(inside.map((id) => [id, phase])) },
          switches: [{ from: inside, when: off, to: OFF }, { from: OFF, when: `${at}=${box}`, to: inside[0]! }, ...switchesOf(chart, box, on, group, i)],
        });
        for (const id of inside) add(mine(chartRef(on, id)), { op: "add", a: `${its}=${id}`, b: 0 });
        shares(its, inside, chart, box === top[0] ? inside[0] : undefined, (id) => mine(chartRef(on, id)), pace);
      }
    }
    for (const [id, value] of Object.entries(chart.values ?? {})) {
      const ref = chartRef(on, id);
      const doing = Object.entries(chart.states).filter(([, state]) => state.does?.[id]);
      for (const i of value.each === true && group !== undefined ? subjects : [undefined]) {
        const its = i === undefined ? ref : ownOf(group!.arrangement, i, ref);
        const parts = doing.map(([state, { in: box, does }]) => {
          const name = chartRef(on, state);
          // What each copy does to the group's value adds up.
          const on_ = box === undefined || group === undefined ? name : i !== undefined ? ownOf(group.arrangement, i, name) : sum(`${name} all`, group.copies.map((_, j) => ownOf(group.arrangement, j, name)));
          return add(`${its} by ${state}`, { op: "multiply", a: on_, b: does![id]! });
        });
        add(`${its} dt`, { op: "age", reset: 1 });
        add(`${its} last`, { op: "previous", x: its, initial: value.start });
        add(`${its} step`, { op: "multiply", a: sum(`${its} by`, parts), b: `${its} dt` });
        add(`${its} next`, { op: "add", a: `${its} last`, b: `${its} step` });
        add(its, { op: "clamp", x: `${its} next`, min: 0, max: 1 });
      }
    }
  }
  // What motions read through a selector, under the name each copy's hears it by.
  for (const group of charted) {
    for (const source of group.readings) {
      const { reading: what } = readingOf(source)!;
      // For a motion of the whole group, and for one each copy plays.
      if (what.of === undefined || what.of === "group" || what.of === "copies") add(source, { op: "add", a: reading(what, group.path, group, undefined, undefined) ?? startOf(what.read), b: 0 });
      group.copies.forEach((_, i) => add(ownOf(group.arrangement, i, source), { op: "add", a: reading(what, group.path, group, i, undefined) ?? startOf(what.read), b: 0 }));
    }
  }
  return nodes;
}
