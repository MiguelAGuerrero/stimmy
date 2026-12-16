// The patch as a graph of nodes.
//
// A node reads one value, named by `from`: either an input supplied by the
// caller, or another node's output. Node names take precedence over input
// names. Links connect a value to a property; a link's optional transition or
// envelope is shorthand that expands into nodes here, when the patch is
// compiled.
//
// Two kinds of node:
//   - Plain functions of their input, with no memory: gate, scale.
//   - Functions over time with phase state: transition, envelope.
//
// An envelope is a group of phase nodes. One phase is active at a time. Each
// phase is a function of the time since it began and the value it started
// from; the group holds that state. Switches move between phases when the
// group's input turns on, turns off, or the active phase finishes, and hand
// the current value to the next phase so it never jumps.

import type { Curve, Envelope, Link, Patch } from "./link.ts";

/** 1 while its input is above `threshold` (default 0), otherwise 0. */
export interface GateNode {
  readonly kind: "gate";
  readonly from: string;
  readonly threshold?: number;
}

/** Its input multiplied by `by`. */
export interface ScaleNode {
  readonly kind: "scale";
  readonly from: string;
  readonly by: number;
}

/** Follows its input; each change arrives over `duration` along `curve`, and overlapping changes add. */
export interface TransitionNode {
  readonly kind: "transition";
  readonly from: string;
  readonly duration: number;
  readonly curve: Curve;
}

/** A phase that holds `value` until a switch leaves it. */
export interface HoldPhase {
  readonly kind: "hold";
  readonly value: number;
}

/** A phase that moves from the value it was handed to `to` over `duration`, then finishes. */
export interface RampPhase {
  readonly kind: "ramp";
  readonly to: number;
  readonly duration: number;
  readonly curve: Curve;
}

export type GroupPhase = HoldPhase | RampPhase;

/**
 * Leave phase `from` (one name or several) for phase `to` when the group's
 * input turns on, turns off, or the active phase is done. Where several
 * switches match, the first listed wins.
 */
export interface Switch {
  readonly from: string | readonly string[];
  readonly when: "on" | "off" | "done";
  readonly to: string;
}

/** A group of phases. Its input counts as on above `threshold` (default 0). */
export interface EnvelopeNode {
  readonly kind: "envelope";
  readonly from: string;
  readonly threshold?: number;
  /** The phase active before anything has happened. */
  readonly start: string;
  readonly phases: Readonly<Record<string, GroupPhase>>;
  readonly switches: readonly Switch[];
}

export type NodeSpec = GateNode | ScaleNode | TransitionNode | EnvelopeNode;

/**
 * The attack, decay, sustain, release preset as a group: idle, attack, decay
 * (if given), sustain and release phases, with the usual switches.
 */
export function adsr(from: string, envelope: Envelope): EnvelopeNode {
  const phases: Record<string, GroupPhase> = {
    idle: { kind: "hold", value: 0 },
    attack: { kind: "ramp", to: 1, duration: envelope.attack.duration, curve: envelope.attack.curve },
    sustain: { kind: "hold", value: envelope.sustain },
    release: { kind: "ramp", to: 0, duration: envelope.release.duration, curve: envelope.release.curve },
  };
  if (envelope.decay !== undefined) {
    phases.decay = { kind: "ramp", to: envelope.sustain, duration: envelope.decay.duration, curve: envelope.decay.curve };
  }
  const held = envelope.decay !== undefined ? ["attack", "decay", "sustain"] : ["attack", "sustain"];
  const switches: Switch[] = [
    { from: Object.keys(phases), when: "on", to: "attack" },
    { from: held, when: "off", to: "release" },
    { from: "attack", when: "done", to: envelope.decay !== undefined ? "decay" : "sustain" },
    { from: "release", when: "done", to: "idle" },
  ];
  if (envelope.decay !== undefined) switches.push({ from: "decay", when: "done", to: "sustain" });
  const node: EnvelopeNode = { kind: "envelope", from, start: "idle", phases, switches };
  return envelope.threshold === undefined ? node : { ...node, threshold: envelope.threshold };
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

/** The first switch out of `phase` for `when`, if any. */
export function findSwitch(node: EnvelopeNode, phase: string, when: Switch["when"]): Switch | undefined {
  for (const s of node.switches) {
    if (s.when === when && (s.from === phase || (typeof s.from !== "string" && s.from.includes(phase)))) return s;
  }
  return undefined;
}

/** Where an envelope comes to rest with its input held on or off from the start: hold phases give their value, ramps their end. */
export function settleEnvelope(node: EnvelopeNode, on: boolean): number {
  let name = findSwitch(node, node.start, on ? "on" : "off")?.to ?? node.start;
  // Follow "done" switches until a phase that holds; a ring of ramps ends where it started.
  for (let i = 0; i <= Object.keys(node.phases).length; i++) {
    const phase = node.phases[name]!;
    if (phase.kind === "hold") return phase.value;
    const done = findSwitch(node, name, "done");
    if (done === undefined) return phase.to;
    name = done.to;
  }
  const phase = node.phases[name]!;
  return phase.kind === "hold" ? phase.value : phase.to;
}

/** One node, ready to evaluate. */
export interface CompiledNode {
  readonly id: string;
  readonly spec: NodeSpec;
  /** True when `spec.from` names another node, false when it names an input. */
  readonly fromNode: boolean;
  /** True for nodes written in the patch, false for nodes a link expanded into. */
  readonly explicit: boolean;
}

export interface CompiledLink {
  readonly link: Link;
  /** The node whose output is the link's contribution. */
  readonly output: string;
  /** The nodes the link's shorthand expanded into, if any. */
  readonly transition?: string;
  readonly envelope?: string;
}

export interface Compiled {
  /** Every node, each after the node it reads from. */
  readonly order: readonly CompiledNode[];
  readonly links: readonly CompiledLink[];
}

const compiled = new WeakMap<Patch, Compiled>();

function checkEnvelope(id: string, node: EnvelopeNode): void {
  const known = (name: string) => {
    if (!(name in node.phases)) throw new Error(`Envelope "${id}" refers to unknown phase "${name}"`);
  };
  known(node.start);
  for (const s of node.switches) {
    for (const name of typeof s.from === "string" ? [s.from] : s.from) known(name);
    known(s.to);
  }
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
  }

  const specs = new Map<string, { spec: NodeSpec; explicit: boolean }>();
  for (const [id, spec] of Object.entries(patch.nodes ?? {})) {
    if (spec.kind === "envelope") checkEnvelope(id, spec);
    specs.set(id, { spec, explicit: true });
  }

  const links: CompiledLink[] = [];
  patch.links.forEach((link, i) => {
    if (!(link.to in patch.properties)) {
      throw new Error(`Link from "${link.from}" targets unknown property "${link.to}"`);
    }
    if (link.envelope !== undefined && link.transition !== undefined) {
      throw new Error(`Link from "${link.from}" to "${link.to}" has both a transition and an envelope`);
    }
    // The link's nodes, in order: envelope, then scale, then transition. This
    // keeps every value exactly as it was before links became nodes.
    let source = link.from;
    let envelope: string | undefined;
    let transition: string | undefined;
    if (link.envelope !== undefined) {
      envelope = `link ${i} envelope`;
      specs.set(envelope, { spec: adsr(source, link.envelope), explicit: false });
      source = envelope;
    }
    const scale = `link ${i} scale`;
    specs.set(scale, { spec: { kind: "scale", from: source, by: link.scale }, explicit: false });
    source = scale;
    if (link.transition !== undefined) {
      transition = `link ${i} transition`;
      specs.set(transition, { spec: { kind: "transition", from: source, ...link.transition }, explicit: false });
      source = transition;
    }
    links.push({ link, output: source, ...(envelope && { envelope }), ...(transition && { transition }) });
  });

  const order: CompiledNode[] = [];
  const marks = new Map<string, "visiting" | "done">();
  const visit = (id: string): void => {
    const mark = marks.get(id);
    if (mark === "done") return;
    if (mark === "visiting") throw new Error(`Node "${id}" is part of a loop`);
    marks.set(id, "visiting");
    const { spec, explicit } = specs.get(id)!;
    const fromNode = specs.has(spec.from);
    if (fromNode) visit(spec.from);
    marks.set(id, "done");
    order.push({ id, spec, fromNode, explicit });
  };
  for (const id of specs.keys()) visit(id);

  const result: Compiled = { order, links };
  compiled.set(patch, result);
  return result;
}
