// The patch as a graph of primitive nodes.
//
// Every node is one of a small set of primitives. Its inputs are references: a
// number (a constant), the name of another node, "group=phase" (1 while that
// group is in that phase, else 0), or, failing those, the name of an input
// supplied by the caller.
//
//   No memory:  constant, add, multiply, divide, clamp, compare, curve, mix, wave,
//               math (a function no composition of the others gives: a sine, a root ...),
//               among (something worked out for each of several others, and added up)
//   Memory:     age       seconds since a trigger last fired
//               latch     a value captured when a trigger fired
//               previous  a value as it was one step ago
//               history   when the last few triggers fired
//               recall    seconds since one of a history's events
//               log       what happened to several things, and what was so of each as it did
//   Structure:  group     one active phase at a time, switched by triggers
//
// Loops are allowed only through `previous`, `delay` and `log`, which are read as
// the last step left them.
//
// A group's phases are branches of memoryless nodes that read the group's
// "@age" (seconds since the phase began) and "@from" (the value handed over
// when it began). The group holds that state; its phases hold none. A phase
// with a duration finishes when its age reaches it.
//
// Properties are nodes too: each compiles to a chain that sums rest and its
// links, applies its range (clamp) and its maximum rate (limitRate), and ends
// in a node with the property's name. Other nodes can read it by that name.
//
// Familiar kinds are presets that expand into primitives, in src/presets/ by
// category: generators, detectors, responses and states. Links' envelopes and
// transitions are shorthand for the responses adsr and transition.

import { finish, type Pieces } from "./pieces.ts";
import type { Curve, Patch } from "./link.ts";
import { adsr, limitRate, transition } from "../library/presets/index.ts";

/**
 * A constant, a node's name, "group=phase" (1 while the group is in that phase),
 * or an input's name. Inside a phase also "@age" and "@from".
 */
export type Ref = number | string;

export type Test = ">" | ">=" | "<" | "<=" | "==" | "!=";

export type Shape = "sine" | "triangle" | "square" | "saw";

/**
 * A deterministic scatter of `x` into 0 up to 1: the same `x` always gives
 * the same number. Integer mixing (a 32-bit finaliser) at a thousandth's resolution.
 */
export function hash(x: number): number {
  let h = Math.imul(Math.round(x * 1000) | 0, 0x9e3779b1) ^ 0x85ebca6b;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** What a math node works out from `a` (and `b`, 0 if it has none): only what the other primitives cannot be composed into. */
export const MATHS = {
  /** Of radians. */
  sin: (a: number, _b: number) => Math.sin(a),
  cos: (a: number, _b: number) => Math.cos(a),
  /** The angle of (b, a), in radians. */
  atan2: (a: number, b: number) => Math.atan2(a, b),
  /** Of 0 or more. */
  sqrt: (a: number, _b: number) => Math.sqrt(Math.max(0, a)),
  /** `a` to the power `b`; 0 where that is no finite number, as dividing by zero is. */
  pow: (a: number, b: number) => {
    const p = Math.pow(a, b);
    return Number.isFinite(p) ? p : 0;
  },
  floor: (a: number, _b: number) => Math.floor(a),
  hash: (a: number, _b: number) => hash(a),
} as const;

export type MathName = keyof typeof MATHS;

/** Each shape over one cycle; `t` is the fraction of the cycle, from 0 up to 1. */
export const SHAPES: Record<Shape, (t: number) => number> = {
  sine: (t) => (1 + Math.sin(2 * Math.PI * t)) / 2,
  triangle: (t) => 1 - Math.abs(2 * ((t + 0.25) % 1) - 1),
  square: (t) => (t < 0.5 ? 1 : 0),
  saw: (t) => (t + 0.5) % 1,
};

export type Node =
  | { readonly op: "constant"; readonly value: number }
  | { readonly op: "add" | "multiply" | "divide"; readonly a: Ref; readonly b: Ref }
  | { readonly op: "clamp"; readonly x: Ref; readonly min: Ref; readonly max: Ref }
  /** 1 if `a test b` holds, else 0. */
  | { readonly op: "compare"; readonly a: Ref; readonly test: Test; readonly b: Ref }
  /** Shapes a 0 to 1 progress along a curve. */
  | { readonly op: "curve"; readonly x: Ref; readonly curve: Curve }
  /** `a` when t is 0, `b` when t is 1. */
  | { readonly op: "mix"; readonly a: Ref; readonly b: Ref; readonly t: Ref }
  /**
   * A repeating shape between 0 and 1, one cycle per unit of `x`. Every shape
   * except square starts at its midpoint, rising. An `x` that is not finite
   * gives 0.5, the shape's average: where an oscillation settles on average.
   */
  | { readonly op: "wave"; readonly x: Ref; readonly shape: Shape }
  /** A function of `a`, and for atan2 and pow of `b` (`MATHS`). */
  | { readonly op: "math"; readonly fn: MathName; readonly a: Ref; readonly b?: Ref }
  /** Seconds since `reset` was last non-zero, counted from the start of that step; stops at `limit`. */
  | { readonly op: "age"; readonly reset: Ref; readonly limit?: number }
  /** Takes `value` on steps where `when` is non-zero, and holds it otherwise. */
  | { readonly op: "latch"; readonly value: Ref; readonly when: Ref; readonly initial?: number }
  /** `x` as it was at the end of the last step. */
  | { readonly op: "previous"; readonly x: Ref; readonly initial?: number }
  /**
   * `x` as it was `seconds` ago, as `previous` is a step ago: a loop may pass
   * through it. Before it has gone that long, `x` as it first was.
   */
  | { readonly op: "delay"; readonly x: Ref; readonly seconds: number }
  /**
   * Remembers when its last `size` events happened: the steps on which `when`
   * was non-zero, newest first, on the patch's own clock. Its value is how many
   * it holds, from 0 up to `size`. Older events are forgotten.
   */
  | { readonly op: "history"; readonly when: Ref; readonly size: number }
  /**
   * Seconds since an event in the history node named `from`: `index` 0 is the
   * latest, 1 the one before. Counted like `age`, and stops at `limit`. An event
   * that has not happened, or has been forgotten, reads as `limit`, or as NEVER
   * if there is none.
   */
  | { readonly op: "recall"; readonly from: string; readonly index: number; readonly limit?: number }
  /**
   * Remembers what happens to any of `from`, each with what is so as it does:
   * on a step where a `when` is non-zero, the time and all its `gives`, by the
   * names in `keeps`. One list for them all, the latest `size`, each for `lasts`
   * seconds. It takes them in as the step ends, so what reads it (an among, by
   * `log`) reads what had happened by the step before, and may itself be what
   * makes the next thing happen. Its value is how many it holds.
   */
  | LogNode
  | AmongNode
  | GroupNode;

export interface LogNode {
  readonly op: "log";
  readonly keeps: readonly string[];
  readonly from: readonly { readonly when: Ref; readonly gives: Readonly<Record<string, Ref>> }[];
  readonly size: number;
  readonly lasts: number;
}

/**
 * What one thing has to do with several others, added up: `nodes`, memoryless
 * and private to it, are worked out once for each of `others`, and it gives
 * the sum of what `output` came to. Inside, "@x" is what that other gives as
 * its `x`; anything else is one of the nodes, or read from outside, the same
 * for every other. So a pull, a crowd or an overlap is a formula of two, and
 * how many there are is not written anywhere.
 *
 * n things that each ask it of the rest are n nodes that go through n: written
 * out in adds and multiplies they would be as many nodes as there are pairs,
 * times the length of the formula.
 */
export interface AmongNode {
  readonly op: "among";
  /** What each gives, under the same names: usually its place, its size and so on, a step ago. */
  readonly others: readonly Readonly<Record<string, Ref>>[];
  /**
   * In place of `others` (then none): each happening the log node of this name
   * keeps, oldest first. "@ago" is how many seconds ago it was, and "@x" what
   * the log kept as `x`.
   */
  readonly log?: string;
  /** Which of `others` is the one asking, if it is among them: it is passed over. */
  readonly self?: number;
  readonly nodes: Readonly<Record<string, Node>>;
  readonly output: Ref;
  /** Only the others for which this is not 0 count; the rest of `nodes` is not worked out for one passed over. */
  readonly only?: Ref;
  /** Only the one of `others` at this place, from 0, to the nearest whole, and no other gone through: none where there is no such. It is read from outside. */
  readonly at?: Ref;
  /** The most, or the least, any came to, rather than all of it added up. Of none, 0. */
  readonly fold?: "most" | "least";
}

/** What an among has come to with one more of them, the `k`th, giving `next`. */
export const folded = (fold: AmongNode["fold"], so: number, next: number, k: number): number =>
  fold === undefined ? so + next : k === 0 ? next : fold === "most" ? Math.max(so, next) : Math.min(so, next);

/** The age `recall` gives an event that never happened: long ago, but a finite number, so state still saves as JSON. */
export const NEVER = 1e9;

/** One phase of a group: a branch of memoryless nodes, and how long it lasts if it ends by itself. */
export interface GroupPhase {
  readonly nodes?: Readonly<Record<string, Node>>;
  readonly output: Ref;
  /** Seconds until the phase is done. Absent: it lasts until a trigger leaves it. */
  readonly duration?: number;
}

/**
 * Leave phase `from` (one name or several) for phase `to` on a step where the
 * trigger `when` is non-zero, or when the phase is "done". The first matching
 * trigger switch listed wins.
 */
export interface Switch {
  readonly from: string | readonly string[];
  readonly when: Ref | "done";
  readonly to: string;
}

export interface GroupNode {
  readonly op: "group";
  readonly start: string;
  readonly phases: Readonly<Record<string, GroupPhase>>;
  readonly switches: readonly Switch[];
}

/** From 0 to 1 as `t` is, level at both ends, and no further either side. */
const eased = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const CURVES: Record<Curve, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // Goes about 10% past the end, then settles.
  backOut: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  // Rings past the end and back a few times, the first swing about 37%.
  elasticOut: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  // As a breath goes: no part of it hurried.
  arc: (t) => (1 - Math.cos(Math.PI * t)) / 2,
  // Draws back by about a third, waits, then is there almost at once.
  snap: (t) => (t < 0.94 ? -0.36 * eased(t / 0.5) : -0.36 + 1.36 * eased((t - 0.94) / 0.06)),
  // Stays until near the end, then goes.
  drop: (t) => eased((t - 0.85) / 0.15),
};

// ---------------------------------------------------------------- compiling

/** Where a reference reads from, resolved once when the patch is compiled. */
export type Source =
  | { readonly kind: "constant"; readonly value: number }
  | { readonly kind: "node"; readonly id: string }
  | { readonly kind: "input"; readonly name: string }
  | { readonly kind: "age" }
  | { readonly kind: "from" }
  | { readonly kind: "local"; readonly index: number }
  /** 1 while the group is in the phase, else 0: its state, read as a flag. */
  | { readonly kind: "phase"; readonly group: string; readonly phase: string }
  /** Inside an among: the `index`th thing the other gives. */
  | { readonly kind: "theirs"; readonly index: number };

type Memoryless = Extract<Node, { op: "constant" | "add" | "multiply" | "divide" | "clamp" | "compare" | "curve" | "mix" | "wave" | "math" }>;
const MEMORYLESS = new Set(["constant", "add", "multiply", "divide", "clamp", "compare", "curve", "mix", "wave", "math"]);

/** A node with its references resolved. */
export interface CompiledStep {
  readonly node: Memoryless;
  readonly sources: Readonly<Record<string, Source>>;
  /** Where the node's value is written in the group's scratch space. */
  readonly slot: number;
}

export interface CompiledPhase {
  readonly steps: readonly CompiledStep[];
  readonly output: Source;
  readonly duration?: number;
  /** True if the phase's value changes with its age; then it never counts as settled. */
  readonly usesAge: boolean;
}

export interface CompiledGroup {
  readonly phases: ReadonlyMap<string, CompiledPhase>;
  readonly triggers: readonly { readonly from: ReadonlySet<string>; readonly when: Source; readonly to: string }[];
  /** The phase each phase moves to when done, if any. */
  readonly done: ReadonlyMap<string, string>;
  /** Scratch space for evaluating a phase's nodes. */
  readonly scratch: Float64Array;
}

/** An among, its insides in order and each other's values where "theirs" finds them. */
export interface CompiledAmong {
  /** How many things each gives. */
  readonly fields: number;
  /** The log its others are what is kept of, first how long ago each was: then `others` is empty. */
  readonly log?: string;
  /** Each other but the one asking: what it gives, by index. */
  readonly others: readonly (readonly Source[])[];
  readonly steps: readonly CompiledStep[];
  readonly output: Source;
  readonly fold: AmongNode["fold"];
  readonly only?: Source;
  readonly at?: Source;
}

export interface CompiledNode {
  readonly id: string;
  readonly node: Node;
  /** All it reads, by field; of an among, all its insides read from outside it too. */
  readonly sources: Readonly<Record<string, Source>>;
  readonly among?: CompiledAmong;
  readonly group?: CompiledGroup;
}

export interface CompiledLink {
  readonly to: string;
  readonly from: string;
  /** The node whose output is the link's contribution. */
  readonly output: string;
  /** The group a link's envelope shorthand expanded into, if any. */
  readonly envelope?: string;
}

export interface CompiledProperty {
  readonly name: string;
  /** Where the property starts: its rest, within its range. */
  readonly start: number;
  /** The sum of its links over rest, within its range: where it is heading. */
  readonly wanted: Source;
}

export interface Compiled {
  /** Every node, each after the nodes it reads, except through `previous`. */
  readonly order: readonly CompiledNode[];
  readonly links: readonly CompiledLink[];
  /** Each property is also a node of the same name, whose output is its value. */
  readonly properties: readonly CompiledProperty[];
}

const compiled = new WeakMap<Patch, Compiled>();

/** The references a node reads, by field name. */
function refsOf(node: Node): Record<string, Ref> {
  switch (node.op) {
    case "constant":
    case "group":
      return {};
    case "add":
    case "multiply":
    case "divide":
    case "compare":
      return { a: node.a, b: node.b };
    case "clamp":
      return { x: node.x, min: node.min, max: node.max };
    case "curve":
    case "wave":
    case "previous":
    case "delay":
      return { x: node.x };
    case "mix":
      return { a: node.a, b: node.b, t: node.t };
    case "math":
      return { a: node.a, b: node.b ?? 0 };
    case "age":
      return { reset: node.reset };
    case "latch":
      return { value: node.value, when: node.when };
    case "history":
      return { when: node.when };
    case "recall":
      // Read for ordering only: a recall runs after the history it reads.
      return { from: node.from };
    case "log": {
      const refs: Record<string, Ref> = {};
      node.from.forEach(({ when, gives }, k) => {
        refs[`${k} when`] = when;
        for (const name of node.keeps) refs[`${k} is ${name}`] = gives[name] ?? 0;
      });
      return refs;
    }
    case "among": {
      const refs: Record<string, Ref> = {};
      node.others.forEach((other, k) => {
        if (k !== node.self) for (const [name, ref] of Object.entries(other)) refs[`${k} ${name}`] = ref;
      });
      for (const ref of [...Object.values(node.nodes).flatMap((inner) => Object.values(refsOf(inner))), node.output, ...(node.only === undefined ? [] : [node.only]), ...(node.at === undefined ? [] : [node.at])]) {
        if (typeof ref === "string" && !ref.startsWith("@") && !Object.hasOwn(node.nodes, ref)) refs[`of ${ref}`] = ref;
      }
      return refs;
    }
  }
}

/**
 * `node` with every reference to something outside it renamed by `rename`:
 * the refs it reads, a recall's history, and, in a group, its phases' outer
 * refs and its switches' triggers. Numbers, a phase's own local nodes, "@age"
 * and "@from" are left as they are. Used to place a node under a new name,
 * as a motion's nodes are placed under the name of its use.
 */
export function renameRefs(node: Node, rename: (ref: string) => Ref): Node {
  const one = (ref: Ref): Ref => (typeof ref === "number" ? ref : rename(ref));
  if (node.op === "group") {
    const phases: Record<string, GroupPhase> = {};
    for (const [name, phase] of Object.entries(node.phases)) {
      const local = phase.nodes ?? {};
      const inner = (ref: Ref): Ref => (typeof ref === "string" && (ref in local || ref === "@age" || ref === "@from") ? ref : one(ref));
      const nodes = Object.fromEntries(Object.entries(local).map(([id, n]) => [id, renameFields(n, inner)]));
      phases[name] = { ...phase, ...(phase.nodes !== undefined && { nodes }), output: inner(phase.output) };
    }
    const switches = node.switches.map((s) => (s.when === "done" ? s : { ...s, when: one(s.when) }));
    return { ...node, phases, switches };
  }
  if (node.op === "recall") {
    const from = rename(node.from);
    if (typeof from !== "string") throw new Error(`a recall's history must be a node, not ${from}`);
    return { ...node, from };
  }
  if (node.op === "among") {
    const inner = (ref: Ref): Ref => (typeof ref === "string" && (ref.startsWith("@") || Object.hasOwn(node.nodes, ref)) ? ref : one(ref));
    const log = node.log === undefined ? undefined : rename(node.log);
    if (typeof log === "number") throw new Error(`an among's log must be a node, not ${log}`);
    return {
      ...node,
      ...(log === undefined ? {} : { log }),
      others: node.others.map((other) => Object.fromEntries(Object.entries(other).map(([name, ref]) => [name, one(ref)]))),
      nodes: Object.fromEntries(Object.entries(node.nodes).map(([id, n]) => [id, renameFields(n, inner)])),
      output: inner(node.output),
      ...(node.only === undefined ? {} : { only: inner(node.only) }),
      ...(node.at === undefined ? {} : { at: one(node.at) }),
    };
  }
  if (node.op === "log") return { ...node, from: node.from.map(({ when, gives }) => ({ when: one(when), gives: Object.fromEntries(Object.entries(gives).map(([name, ref]) => [name, one(ref)])) })) };
  return renameFields(node, one);
}

/** A non-group node with each field it reads passed through `rename`. */
function renameFields(node: Node, rename: (ref: Ref) => Ref): Node {
  const fields = refsOf(node);
  const renamed: Record<string, unknown> = { ...node };
  for (const [field, ref] of Object.entries(fields)) renamed[field] = rename(ref);
  return renamed as unknown as Node;
}

/** A node's references resolved to sources, by field name. */
function sourcesOf(node: Node, resolve: (ref: Ref) => Source): Record<string, Source> {
  const refs = refsOf(node);
  const sources: Record<string, Source> = {};
  for (const field in refs) sources[field] = resolve(refs[field]!);
  return sources;
}

/**
 * The ids of `waitsFor` in an order where each comes after every id it waits
 * for: a depth-first topological sort. A loop throws the error that `loop`
 * gives for the id where it closed.
 */
function sortByDependency(waitsFor: ReadonlyMap<string, readonly string[]>, loop: (id: string) => string): string[] {
  const order: string[] = [];
  const marks = new Map<string, "visiting" | "done">();
  const visit = (id: string): void => {
    const mark = marks.get(id);
    if (mark === "done") return;
    if (mark === "visiting") throw new Error(loop(id));
    marks.set(id, "visiting");
    for (const dep of waitsFor.get(id)!) visit(dep);
    marks.set(id, "done");
    order.push(id);
  };
  for (const id of waitsFor.keys()) visit(id);
  return order;
}

/**
 * Check a patch and put its nodes in evaluation order, expanding link
 * shorthand into nodes. The result is cached per patch object, so a patch must
 * not be changed after first use.
 */
export function compile(patch: Patch): Compiled {
  return finish(compiling(patch));
}

/** How many properties or nodes are gone through between one place it can be left and the next. */
const AT_ONCE = 128;
/** The same, a piece at a time. */
export function* compiling(patch: Patch): Pieces<Compiled> {
  const cached = compiled.get(patch);
  if (cached !== undefined) return cached;
  let gone = 0;
  const enough = () => ++gone % AT_ONCE === 0;

  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    if (range !== undefined && !(range.min <= range.max)) {
      throw new Error(`Property "${name}" has a range whose min is above its max`);
    }
    if (property.maxRate !== undefined && !(property.maxRate > 0)) {
      throw new Error(`Property "${name}" needs a maxRate above 0, not ${property.maxRate}`);
    }
    if (patch.nodes !== undefined && name in patch.nodes) {
      throw new Error(`Property "${name}" has the same name as a node`);
    }
  }

  const nodes = new Map<string, Node>(Object.entries(patch.nodes ?? {}));
  const add = (fragment: Record<string, Node>) => {
    for (const [id, node] of Object.entries(fragment)) nodes.set(id, node);
  };
  const resolveOuter = (ref: Ref): Source =>
    typeof ref === "number" ? { kind: "constant", value: ref }
    : nodes.has(ref) ? { kind: "node", id: ref }
    : resolvePhase(ref) ?? { kind: "input", name: ref };
  // "group=phase": the group must exist and have that phase.
  const resolvePhase = (ref: string): Source | undefined => {
    const at = ref.indexOf("=");
    if (at < 0) return undefined;
    const group = ref.slice(0, at);
    const phase = ref.slice(at + 1);
    const node = nodes.get(group);
    if (node === undefined) return undefined;
    if (node.op !== "group") throw new Error(`"${ref}" reads the phase of "${group}", which is not a group`);
    if (!(phase in node.phases)) throw new Error(`"${ref}": group "${group}" has no phase "${phase}"`);
    return { kind: "phase", group, phase };
  };

  const links: CompiledLink[] = [];
  patch.links.forEach((link, i) => {
    if (!(link.to in patch.properties)) {
      throw new Error(`Link from "${link.from}" targets unknown property "${link.to}"`);
    }
    if ((link.blend === "mix") !== (link.toward !== undefined)) {
      throw new Error(`Link from "${link.from}" to "${link.to}": a mix says what it moves toward, and only a mix does`);
    }
    if (link.offset !== undefined && link.blend !== "set") {
      throw new Error(`Link from "${link.from}" to "${link.to}": only a set has an offset`);
    }
    if (link.blend !== undefined && link.blend !== "set" && link.blend !== "add" && link.blend !== "multiply" && link.blend !== "mix") {
      throw new Error(`Link from "${link.from}" to "${link.to}" has an unknown blend "${String(link.blend)}"`);
    }
    if (link.envelope !== undefined && link.transition !== undefined) {
      throw new Error(`Link from "${link.from}" to "${link.to}" has both a transition and an envelope`);
    }
    // In order: envelope, then scale, then transition.
    let source = link.from;
    let envelope: string | undefined;
    if (link.envelope !== undefined) {
      envelope = `link ${i} envelope`;
      add(adsr(envelope, source, link.envelope));
      source = envelope;
    }
    add({ [`link ${i} scale`]: { op: "multiply", a: source, b: link.scale } });
    source = `link ${i} scale`;
    if (link.transition !== undefined) {
      add(transition(`link ${i} transition`, source, link.transition.duration, link.transition.curve));
      source = `link ${i} transition`;
    }
    links.push({ to: link.to, from: link.from, output: source, ...(envelope && { envelope }) });
  });

  // Each property is a chain of nodes ending in a node with its own name:
  // rest, or the last setting link's offset plus its output; plus each added link's output, times each multiplying one, moved
  // toward each mixing one's value, then its range, then its maximum rate.
  // `wanted` is rest or a node just added, so it resolves now as it would later.
  const properties: CompiledProperty[] = [];
  // Links by the property they move, so a patch of many properties and links costs their sum, not their product.
  const linksTo = new Map<string, number[]>();
  links.forEach(({ to }, i) => {
    const into = linksTo.get(to);
    if (into === undefined) linksTo.set(to, [i]);
    else into.push(i);
  });
  yield;
  for (const [name, property] of Object.entries(patch.properties)) {
    if (enough()) yield;
    let sum: Ref = property.rest;
    const blended = (blend: string) => (linksTo.get(name) ?? []).filter((i) => (patch.links[i]!.blend ?? "add") === blend);
    blended("set").forEach((i) => {
      const link = links[i]!;
      nodes.set(`${name}.set ${i}`, { op: "add", a: patch.links[i]!.offset ?? 0, b: link.output });
      sum = `${name}.set ${i}`;
    });
    blended("add").forEach((i) => {
      const link = links[i]!;
      nodes.set(`${name}.sum ${i}`, { op: "add", a: sum, b: link.output });
      sum = `${name}.sum ${i}`;
    });
    blended("multiply").forEach((i) => {
      const link = links[i]!;
      nodes.set(`${name}.factor ${i}`, { op: "add", a: link.output, b: 1 });
      nodes.set(`${name}.times ${i}`, { op: "multiply", a: sum, b: `${name}.factor ${i}` });
      sum = `${name}.times ${i}`;
    });
    blended("mix").forEach((i) => {
      const link = links[i]!;
      nodes.set(`${name}.by ${i}`, { op: "clamp", x: link.output, min: 0, max: 1 });
      nodes.set(`${name}.mix ${i}`, { op: "mix", a: sum, b: patch.links[i]!.toward!, t: `${name}.by ${i}` });
      sum = `${name}.mix ${i}`;
    });
    let wanted: Ref = sum;
    const range = property.range;
    let start = property.rest;
    if (range !== undefined) {
      start = Math.min(range.max, Math.max(range.min, start));
      // One that nothing moves is held to its range here, once, not on every step.
      if (typeof sum === "number") wanted = start;
      else {
        nodes.set(`${name}.range`, { op: "clamp", x: sum, min: range.min, max: range.max });
        wanted = `${name}.range`;
      }
    }
    add(limitRate(name, wanted, property.maxRate ?? Infinity, start));
    properties.push({ name, start, wanted: resolveOuter(wanted) });
  }

  const compileGroup = (id: string, group: GroupNode): CompiledGroup => {
    const known = (name: string) => {
      if (!(name in group.phases)) throw new Error(`Group "${id}" refers to unknown phase "${name}"`);
    };
    known(group.start);
    let largest = 0;
    const phases = new Map<string, CompiledPhase>();
    for (const [name, phase] of Object.entries(group.phases)) {
      const local = phase.nodes ?? {};
      const index = new Map(Object.keys(local).map((localName, i) => [localName, i]));
      largest = Math.max(largest, index.size);
      let usesAge = false;
      const resolve = (ref: Ref): Source => {
        if (ref === "@age") {
          usesAge = true;
          return { kind: "age" };
        }
        if (ref === "@from") return { kind: "from" };
        if (typeof ref === "string" && index.has(ref)) return { kind: "local", index: index.get(ref)! };
        return resolveOuter(ref);
      };
      // Local nodes in dependency order, each written to its own scratch slot.
      const waitsFor = new Map<string, string[]>();
      for (const [localName, node] of Object.entries(local)) {
        if (!MEMORYLESS.has(node.op)) {
          throw new Error(`Phase "${name}" of group "${id}" can only hold memoryless nodes, not "${node.op}"`);
        }
        waitsFor.set(localName, Object.values(refsOf(node)).filter((ref) => typeof ref === "string" && index.has(ref)) as string[]);
      }
      const loop = (localName: string) => `Phase "${name}" of group "${id}" has a loop at "${localName}"`;
      const steps = sortByDependency(waitsFor, loop).map((localName): CompiledStep => {
        const node = local[localName] as Memoryless;
        return { node, sources: sourcesOf(node, resolve), slot: index.get(localName)! };
      });
      const output = resolve(phase.output);
      phases.set(name, {
        steps,
        output,
        ...(phase.duration !== undefined && { duration: phase.duration }),
        usesAge,
      });
    }
    const triggers: { from: Set<string>; when: Source; to: string }[] = [];
    const done = new Map<string, string>();
    for (const s of group.switches) {
      const from = typeof s.from === "string" ? [s.from] : [...s.from];
      for (const name of from) known(name);
      known(s.to);
      if (s.when === "done") {
        for (const name of from) if (!done.has(name)) done.set(name, s.to);
      } else {
        triggers.push({ from: new Set(from), when: resolveOuter(s.when), to: s.to });
      }
    }
    return { phases, triggers, done, scratch: new Float64Array(largest) };
  };

  const compileAmong = (id: string, node: AmongNode): CompiledAmong => {
    const log = node.log === undefined ? undefined : nodes.get(node.log);
    if (node.log !== undefined && log?.op !== "log") throw new Error(`Among "${id}" reads "${node.log}", which is not a log`);
    if (log !== undefined && node.others.length > 0) throw new Error(`Among "${id}" has both a log and others`);
    if (node.at !== undefined && (node.self !== undefined || typeof node.at === "string" && (node.at.startsWith("@") || Object.hasOwn(node.nodes, node.at)))) throw new Error(`Among "${id}" asks for the one at a place, which is of all of them and read from outside`);
    const names = log?.op === "log" ? ["ago", ...log.keeps] : Object.keys(node.others[0] ?? {});
    const all = node.others.map((other, k) => {
      if (Object.keys(other).length !== names.length || names.some((name) => !Object.hasOwn(other, name))) throw new Error(`Among "${id}": other ${k} does not give what the first does`);
      return names.map((name) => resolveOuter(other[name]!));
    });
    const index = new Map(Object.keys(node.nodes).map((name, i) => [name, i]));
    const resolve = (ref: Ref): Source => {
      if (typeof ref === "string" && ref.startsWith("@")) {
        const at = names.indexOf(ref.slice(1));
        if (at < 0 && (node.others.length > 0 || log !== undefined)) throw new Error(`Among "${id}" reads "${ref}", which the others do not give`);
        return { kind: "theirs", index: at };
      }
      return typeof ref === "string" && index.has(ref) ? { kind: "local", index: index.get(ref)! } : resolveOuter(ref);
    };
    const waits = new Map<string, string[]>();
    for (const [name, inner] of Object.entries(node.nodes)) {
      if (!MEMORYLESS.has(inner.op)) throw new Error(`Among "${id}" can only hold memoryless nodes, not "${inner.op}"`);
      waits.set(name, Object.values(refsOf(inner)).filter((ref) => typeof ref === "string" && index.has(ref)) as string[]);
    }
    const steps = sortByDependency(waits, (name) => `Among "${id}" has a loop at "${name}"`).map((name): CompiledStep => {
      const inner = node.nodes[name] as Memoryless;
      return { node: inner, sources: sourcesOf(inner, resolve), slot: index.get(name)! };
    });
    return { fields: node.others.length === 0 && log === undefined ? 0 : names.length, ...(node.log === undefined ? {} : { log: node.log }), others: all.filter((_, k) => k !== node.self), steps, output: resolve(node.output), fold: node.fold, ...(node.only === undefined ? {} : { only: resolve(node.only) }), ...(node.at === undefined ? {} : { at: resolveOuter(node.at) }) };
  };

  for (const [id, node] of nodes) {
    if (node.op === "history" && !(Number.isInteger(node.size) && node.size >= 1)) {
      throw new Error(`History "${id}" needs a size of 1 or more, not ${node.size}`);
    }
    if (node.op === "log") {
      if (!(Number.isInteger(node.size) && node.size >= 1)) throw new Error(`Log "${id}" needs a size of 1 or more, not ${node.size}`);
      if (!(node.lasts > 0)) throw new Error(`Log "${id}" needs to last longer than 0, not ${node.lasts}`);
      for (const { gives } of node.from) for (const name of node.keeps) if (!Object.hasOwn(gives, name)) throw new Error(`Log "${id}" keeps "${name}", which one of those it is of does not give`);
    }
    if (node.op === "recall") {
      const history = nodes.get(node.from);
      if (history?.op !== "history") throw new Error(`Recall "${id}" reads "${node.from}", which is not a history node`);
      if (!(Number.isInteger(node.index) && node.index >= 0 && node.index < history.size)) {
        throw new Error(`Recall "${id}" asks for event ${node.index}, but "${node.from}" keeps ${history.size}`);
      }
      if (node.limit !== undefined && !(node.limit > 0)) throw new Error(`Recall "${id}" needs a limit above 0`);
    }
  }

  // What each node must wait for: every node it reads, except through `previous`.
  const compiledNodes = new Map<string, CompiledNode>();
  const waitsFor = new Map<string, string[]>();
  for (const [id, node] of nodes) {
    if (enough()) yield;
    const sources = sourcesOf(node, resolveOuter);
    const entry: CompiledNode = node.op === "group" ? { id, node, sources, group: compileGroup(id, node) } : node.op === "among" ? { id, node, sources, among: compileAmong(id, node) } : { id, node, sources };
    compiledNodes.set(id, entry);
    const deps: string[] = [];
    const reads = (source: Source) => {
      if (source.kind === "node") deps.push(source.id);
      if (source.kind === "phase") deps.push(source.group);
    };
    if (node.op !== "previous" && node.op !== "delay" && node.op !== "log") Object.values(sources).forEach(reads);
    if (entry.group !== undefined) {
      for (const phase of entry.group.phases.values()) {
        for (const step of phase.steps) Object.values(step.sources).forEach(reads);
        reads(phase.output);
      }
      for (const trigger of entry.group.triggers) reads(trigger.when);
    }
    waitsFor.set(id, deps);
  }

  yield;
  const loop = (id: string) => `Node "${id}" is part of a loop; a loop must pass through "previous"`;
  const order = sortByDependency(waitsFor, loop).map((id) => compiledNodes.get(id)!);

  const result: Compiled = { order, links, properties };
  compiled.set(patch, result);
  return result;
}

/** The value of a memoryless node, given a way to read its sources. */
export function evaluate(node: Memoryless, read: (field: string) => number): number {
  switch (node.op) {
    case "constant":
      return node.value;
    case "add":
      return read("a") + read("b");
    case "multiply":
      return read("a") * read("b");
    case "divide": {
      // Dividing by zero gives zero, so a stray zero cannot spread NaN.
      const b = read("b");
      return b === 0 ? 0 : read("a") / b;
    }
    case "clamp":
      return Math.min(read("max"), Math.max(read("min"), read("x")));
    case "compare": {
      const a = read("a");
      const b = read("b");
      switch (node.test) {
        case ">": return a > b ? 1 : 0;
        case ">=": return a >= b ? 1 : 0;
        case "<": return a < b ? 1 : 0;
        case "<=": return a <= b ? 1 : 0;
        case "==": return a === b ? 1 : 0;
        case "!=": return a !== b ? 1 : 0;
      }
    }
    // falls through: unreachable, every test returns
    case "curve":
      return CURVES[node.curve](read("x"));
    case "wave": {
      const x = read("x");
      if (!Number.isFinite(x)) return 0.5;
      return SHAPES[node.shape](x - Math.floor(x));
    }
    case "math":
      return MATHS[node.fn](read("a"), read("b"));
    case "mix": {
      const t = read("t");
      // Exactly `a` at t = 0 and exactly `b` at t = 1.
      return read("a") * (1 - t) + read("b") * t;
    }
  }
}
