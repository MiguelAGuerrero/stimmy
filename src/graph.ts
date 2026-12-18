// The patch as a graph of primitive nodes.
//
// Every node is one of a small set of primitives. Its inputs are references: a
// number (a constant), the name of another node, "group=phase" (1 while that
// group is in that phase, else 0), or, failing those, the name of an input
// supplied by the caller.
//
//   No memory:  constant, add, multiply, divide, clamp, compare, curve, mix, wave
//   Memory:     age       seconds since a trigger last fired
//               latch     a value captured when a trigger fired
//               previous  a value as it was one step ago
//               history   when the last few triggers fired
//               recall    seconds since one of a history's events
//   Structure:  group     one active phase at a time, switched by triggers
//
// Loops are allowed only through `previous`, which reads the last step.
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
// Familiar kinds are presets that expand into primitives: gate, scale,
// transition, limitRate, oscillator, countWithin and adsr. Links' transitions and envelopes are shorthand for them.

import type { Curve, Envelope, Patch, Phase as EnvelopePhase } from "./link.ts";

/**
 * A constant, a node's name, "group=phase" (1 while the group is in that phase),
 * or an input's name. Inside a phase also "@age" and "@from".
 */
export type Ref = number | string;

export type Test = ">" | ">=" | "<" | "<=" | "==" | "!=";

export type Shape = "sine" | "triangle" | "square" | "saw";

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
  /** Seconds since `reset` was last non-zero, counted from the start of that step; stops at `limit`. */
  | { readonly op: "age"; readonly reset: Ref; readonly limit?: number }
  /** Takes `value` on steps where `when` is non-zero, and holds it otherwise. */
  | { readonly op: "latch"; readonly value: Ref; readonly when: Ref; readonly initial?: number }
  /** `x` as it was at the end of the last step. */
  | { readonly op: "previous"; readonly x: Ref; readonly initial?: number }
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
  | GroupNode;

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

export const CURVES: Record<Curve, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // Goes about 10% past the end, then settles.
  backOut: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  // Rings past the end and back a few times, the first swing about 37%.
  elasticOut: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

// ---------------------------------------------------------------- presets

/**
 * `id`: 1 while `input` is above `threshold`, else 0. Also `id.on` and `id.off`:
 * 1 on the step the gate turns on or off.
 */
export function gate(id: string, input: Ref, threshold = 0): Record<string, Node> {
  return {
    [id]: { op: "compare", a: input, test: ">", b: threshold },
    [`${id}.previous`]: { op: "previous", x: id },
    [`${id}.on`]: { op: "compare", a: id, test: ">", b: `${id}.previous` },
    [`${id}.off`]: { op: "compare", a: id, test: "<", b: `${id}.previous` },
  };
}

/** `id`: `input` multiplied by `by`. */
export function scale(id: string, input: Ref, by: Ref): Record<string, Node> {
  return { [id]: { op: "multiply", a: input, b: by } };
}

/**
 * `id`: follows `input`. Each change starts one ramp from wherever the value
 * is to the new input, over `duration` along `curve`. A change that arrives
 * mid-ramp cuts it and starts again from there, so the value never jumps.
 * Under constant change it behaves like a follower.
 */
export function transition(id: string, input: Ref, duration: number, curve: Curve): Record<string, Node> {
  if (!(duration > 0)) return { [id]: { op: "multiply", a: input, b: 1 } };
  return {
    [`${id}.previousInput`]: { op: "previous", x: input },
    [`${id}.changed`]: { op: "compare", a: input, test: "!=", b: `${id}.previousInput` },
    [`${id}.previous`]: { op: "previous", x: id },
    [`${id}.from`]: { op: "latch", value: `${id}.previous`, when: `${id}.changed` },
    [`${id}.age`]: { op: "age", reset: `${id}.changed`, limit: duration },
    [`${id}.progress`]: { op: "divide", a: `${id}.age`, b: duration },
    [`${id}.shaped`]: { op: "curve", x: `${id}.progress`, curve },
    // "To" is the input itself: a latch of the input on each change always equals it.
    [id]: { op: "mix", a: `${id}.from`, b: input, t: `${id}.shaped` },
  };
}

/**
 * `id`: follows `x`, but moves at most `rate` units per second, so a jump in
 * `x` becomes a straight-line slide. It starts at `initial`.
 *
 * A loop through `previous`: each step moves from last step's value toward
 * `x` by at most `rate * dt`. `id.dt` is an age reset on every step, which
 * reads the step's length.
 */
export function limitRate(id: string, x: Ref, rate: number, initial = 0): Record<string, Node> {
  if (!(rate > 0)) throw new Error(`limitRate "${id}" needs a rate above 0, not ${rate}`);
  if (rate === Infinity) return { [id]: { op: "multiply", a: x, b: 1 } };
  return {
    [`${id}.last`]: { op: "previous", x: id, initial },
    [`${id}.dt`]: { op: "age", reset: 1 },
    [`${id}.most`]: { op: "multiply", a: rate, b: `${id}.dt` },
    [`${id}.fewest`]: { op: "multiply", a: `${id}.most`, b: -1 },
    [`${id}.back`]: { op: "multiply", a: `${id}.last`, b: -1 },
    [`${id}.gap`]: { op: "add", a: x, b: `${id}.back` },
    [`${id}.move`]: { op: "clamp", x: `${id}.gap`, min: `${id}.fewest`, max: `${id}.most` },
    [id]: { op: "add", a: `${id}.last`, b: `${id}.move` },
  };
}

/**
 * `id`: how many of the latest `size` events in the history node `from`
 * happened less than `seconds` ago. `size` should be the history's own size.
 */
export function countWithin(id: string, from: string, size: number, seconds: number): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  let sum: Ref = 0;
  for (let k = 0; k < size; k++) {
    nodes[`${id}.age ${k}`] = { op: "recall", from, index: k, limit: seconds };
    nodes[`${id}.within ${k}`] = { op: "compare", a: `${id}.age ${k}`, test: "<", b: seconds };
    const next = k === size - 1 ? id : `${id}.sum ${k}`;
    nodes[next] = { op: "add", a: sum, b: `${id}.within ${k}` };
    sum = next;
  }
  return nodes;
}

/**
 * `id`: moves between `low` and `high` once every `period` seconds, on its own
 * clock: the component's lifetime, so no input starts, stops or resets it.
 */
export function oscillator(
  id: string,
  options: { readonly low: Ref; readonly high: Ref; readonly period: number; readonly shape?: Shape },
): Record<string, Node> {
  return {
    // An age that is never reset counts the component's whole lifetime.
    [`${id}.clock`]: { op: "age", reset: 0 },
    [`${id}.cycles`]: { op: "divide", a: `${id}.clock`, b: options.period },
    [`${id}.wave`]: { op: "wave", x: `${id}.cycles`, shape: options.shape ?? "sine" },
    [id]: { op: "mix", a: options.low, b: options.high, t: `${id}.wave` },
  };
}

/**
 * `id`: a repeating level, 1 for the first `on` seconds of every `on + off`
 * seconds and 0 for the rest, starting at 1. Both lengths can be references,
 * such as inputs, so they can change while it runs. Every cycle is 1 for at
 * least one step even when a step is longer than `on`: `id.wrapped` is 1 on
 * the step a new cycle begins. `id.position` is how far through the cycle it
 * is, from 0 to 1.
 */
export function cycle(id: string, options: { readonly on: Ref; readonly off: Ref }): Record<string, Node> {
  return {
    // An age that is never reset counts the source's whole life.
    [`${id}.clock`]: { op: "age", reset: 0 },
    [`${id}.period`]: { op: "add", a: options.on, b: options.off },
    [`${id}.cycles`]: { op: "divide", a: `${id}.clock`, b: `${id}.period` },
    // The saw wave starts half way up, so start it half a cycle early.
    [`${id}.shifted`]: { op: "add", a: `${id}.cycles`, b: -0.5 },
    [`${id}.position`]: { op: "wave", x: `${id}.shifted`, shape: "saw" },
    [`${id}.share`]: { op: "divide", a: options.on, b: `${id}.period` },
    [`${id}.level`]: { op: "compare", a: `${id}.position`, test: "<", b: `${id}.share` },
    // Starts at the end of a cycle, so the first step counts as a new one.
    [`${id}.lastPosition`]: { op: "previous", x: `${id}.position`, initial: 1 },
    [`${id}.wrapped`]: { op: "compare", a: `${id}.position`, test: "<", b: `${id}.lastPosition` },
    // Either: 1 while in the on part, or on the step a cycle began.
    [`${id}.either`]: { op: "add", a: `${id}.level`, b: `${id}.wrapped` },
    [id]: { op: "clamp", x: `${id}.either`, min: 0, max: 1 },
  };
}

/**
 * A phase that holds near `value`, moving `depth` above and below it once
 * every `period` seconds. Its clock is the phase's own age, so it starts
 * afresh each time the phase is entered, from exactly `value`.
 */
export function wobble(value: Ref, depth: Ref, period: Ref, shape: Shape = "sine"): GroupPhase {
  return {
    nodes: {
      cycles: { op: "divide", a: "@age", b: period },
      wave: { op: "wave", x: "cycles", shape },
      // From 0..1 to -1..1, so the phase starts at its value.
      swing: { op: "add", a: "wave", b: -0.5 },
      offset: { op: "multiply", a: "swing", b: depth },
      both: { op: "multiply", a: "offset", b: 2 },
      value: { op: "add", a: value, b: "both" },
    },
    output: "value",
  };
}

/** A phase that holds `value` until a trigger leaves it. */
export function hold(value: Ref): GroupPhase {
  return { output: value };
}

/** A phase that moves from the value it was handed to `to` over `phase.duration`, then is done. */
export function ramp(to: Ref, phase: EnvelopePhase): GroupPhase {
  if (!(phase.duration > 0)) return { output: to, duration: 0 };
  return {
    duration: phase.duration,
    nodes: {
      progress: { op: "divide", a: "@age", b: phase.duration },
      clamped: { op: "clamp", x: "progress", min: 0, max: 1 },
      shaped: { op: "curve", x: "clamped", curve: phase.curve },
      value: { op: "mix", a: "@from", b: to, t: "shaped" },
    },
    output: "value",
  };
}

/**
 * `id`: an attack, decay, sustain, release envelope as a group, from 0 to 1.
 * `trigger` is either an input or node to gate (above `envelope.threshold`), or
 * the names of existing on and off triggers, such as a shared gate's.
 */
export function adsr(
  id: string,
  trigger: Ref | { readonly on: Ref; readonly off: Ref },
  envelope: Envelope,
  /** Replaces the plain hold at the sustain level, for a sustain that moves, such as a `wobble`. */
  options: { readonly sustain?: GroupPhase } = {},
): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  let edges: { readonly on: Ref; readonly off: Ref };
  if (typeof trigger === "object") {
    edges = trigger;
  } else {
    Object.assign(nodes, gate(`${id}.gate`, trigger, envelope.threshold ?? 0));
    edges = { on: `${id}.gate.on`, off: `${id}.gate.off` };
  }
  const phases: Record<string, GroupPhase> = {
    idle: hold(0),
    attack: ramp(1, envelope.attack),
    sustain: options.sustain ?? hold(envelope.sustain),
    release: ramp(0, envelope.release),
  };
  if (envelope.decay !== undefined) phases.decay = ramp(envelope.sustain, envelope.decay);
  const held = envelope.decay !== undefined ? ["attack", "decay", "sustain"] : ["attack", "sustain"];
  const switches: Switch[] = [
    { from: Object.keys(phases), when: edges.on, to: "attack" },
    { from: held, when: edges.off, to: "release" },
    { from: "attack", when: "done", to: envelope.decay !== undefined ? "decay" : "sustain" },
    { from: "release", when: "done", to: "idle" },
  ];
  if (envelope.decay !== undefined) switches.push({ from: "decay", when: "done", to: "sustain" });
  nodes[id] = { op: "group", start: "idle", phases, switches };
  return nodes;
}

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
  | { readonly kind: "phase"; readonly group: string; readonly phase: string };

type Memoryless = Extract<Node, { op: "constant" | "add" | "multiply" | "divide" | "clamp" | "compare" | "curve" | "mix" | "wave" }>;
const MEMORYLESS = new Set(["constant", "add", "multiply", "divide", "clamp", "compare", "curve", "mix", "wave"]);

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

export interface CompiledNode {
  readonly id: string;
  readonly node: Node;
  readonly sources: Readonly<Record<string, Source>>;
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
      return { x: node.x };
    case "mix":
      return { a: node.a, b: node.b, t: node.t };
    case "age":
      return { reset: node.reset };
    case "latch":
      return { value: node.value, when: node.when };
    case "history":
      return { when: node.when };
    case "recall":
      // Read for ordering only: a recall runs after the history it reads.
      return { from: node.from };
  }
}

/** A node's references resolved to sources, by field name. */
function sourcesOf(node: Node, resolve: (ref: Ref) => Source): Record<string, Source> {
  return Object.fromEntries(Object.entries(refsOf(node)).map(([field, ref]) => [field, resolve(ref)]));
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
  const cached = compiled.get(patch);
  if (cached !== undefined) return cached;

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
    add(scale(`link ${i} scale`, source, link.scale));
    source = `link ${i} scale`;
    if (link.transition !== undefined) {
      add(transition(`link ${i} transition`, source, link.transition.duration, link.transition.curve));
      source = `link ${i} transition`;
    }
    links.push({ to: link.to, from: link.from, output: source, ...(envelope && { envelope }) });
  });

  // Each property is a chain of nodes ending in a node with its own name:
  // rest plus each link's output, then its range, then its maximum rate.
  // `wanted` is rest or a node just added, so it resolves now as it would later.
  const properties: CompiledProperty[] = [];
  for (const [name, property] of Object.entries(patch.properties)) {
    let sum: Ref = property.rest;
    links.forEach((link, i) => {
      if (link.to !== name) return;
      nodes.set(`${name}.sum ${i}`, { op: "add", a: sum, b: link.output });
      sum = `${name}.sum ${i}`;
    });
    let wanted: Ref = sum;
    const range = property.range;
    let start = property.rest;
    if (range !== undefined) {
      nodes.set(`${name}.range`, { op: "clamp", x: sum, min: range.min, max: range.max });
      wanted = `${name}.range`;
      start = Math.min(range.max, Math.max(range.min, start));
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

  for (const [id, node] of nodes) {
    if (node.op === "history" && !(Number.isInteger(node.size) && node.size >= 1)) {
      throw new Error(`History "${id}" needs a size of 1 or more, not ${node.size}`);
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
    const sources = sourcesOf(node, resolveOuter);
    const entry: CompiledNode = node.op === "group" ? { id, node, sources, group: compileGroup(id, node) } : { id, node, sources };
    compiledNodes.set(id, entry);
    const deps: string[] = [];
    const reads = (source: Source) => {
      if (source.kind === "node") deps.push(source.id);
      if (source.kind === "phase") deps.push(source.group);
    };
    if (node.op !== "previous") Object.values(sources).forEach(reads);
    if (entry.group !== undefined) {
      for (const phase of entry.group.phases.values()) {
        for (const step of phase.steps) Object.values(step.sources).forEach(reads);
        reads(phase.output);
      }
      for (const trigger of entry.group.triggers) reads(trigger.when);
    }
    waitsFor.set(id, deps);
  }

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
    case "mix": {
      const t = read("t");
      // Exactly `a` at t = 0 and exactly `b` at t = 1.
      return read("a") * (1 - t) + read("b") * t;
    }
  }
}
