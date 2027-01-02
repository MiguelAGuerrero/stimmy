// Copies as lanes of one program (docs/performance-plan.md, step B).
//
// n copies of one patch, alike but for the values of their constant nodes,
// step together: each node's value is a column, one number a copy (a lane),
// and each node runs as one loop over the lanes. A node that reads nothing
// that differs between copies (no input, no constant that differs, no node
// that does) is **shared**: its column holds one number, worked out once for
// all of them. Memory is in typed arrays, not an object a node a copy.
//
// It does exactly what `referenceStep` does to each copy alone, with the same
// floating-point operations in the same order: test/lanes.test.ts holds it to
// that. A copy is read as a `State` through `laneView` (live, read-only) or
// `laneSnapshot` (a plain copy), so everything that reads a state by name
// still can.
//
// Inputs are given a lane each: the caller writes `lanes.inputs[name][i]`
// before a step (every input the patch reads has a column; unwritten, 0).

import { delayed } from "./delay.ts";
import { logged } from "./log.ts";
import { keepFinite } from "./finite.ts";
import { amongLoop } from "./among.ts";
import { CURVES, MATHS, SHAPES, NEVER, compile, type CompiledGroup, type CompiledNode, type Node, type Source } from "./graph.ts";
import type { Patch } from "./link.ts";
import { carryState, createState, type GroupState, type LinkState, type NodeState, type State } from "./step.ts";

/** A column read at lane i: `values[i * stride]`; a stride of 0 is one value for every lane. */
interface Column {
  readonly values: Float64Array;
  readonly stride: 0 | 1;
}

/** One node's memory over the lanes: one entry if shared, else one a lane. */
export interface LaneNode {
  readonly shared: boolean;
  readonly output: Float64Array;
  /** Age nodes: whether the reset fired (1), did not (0), or the node has not stepped (2). Previous and latch nodes: whether the value changed. */
  readonly flag?: Uint8Array;
  /** Recall nodes: the age, where `has` is 1. */
  readonly age?: Float64Array;
  readonly has?: Uint8Array;
  /** Delay nodes: what each lane's value has been (delay.ts). */
  readonly past?: readonly number[][];
  /** Log nodes: what each lane keeps (log.ts). */
  readonly kept?: readonly number[][];
  /** History nodes: `size` times a lane, newest first, and how many each holds. */
  readonly events?: Float64Array;
  readonly held?: Int32Array;
  /** Groups: the active phase (its index), its age, `from`, the level (the output) and whether it is holding. */
  readonly phase?: Int32Array;
  readonly phaseAge?: Float64Array;
  readonly from?: Float64Array;
  readonly holding?: Uint8Array;
}

/** All the memory of n copies: as `State`, a column where State has a number. */
export interface LaneState {
  /** Seconds each copy has stepped: the same for all unless some rest while others step (a pool). */
  readonly times: Float64Array;
  readonly count: number;
  readonly nodes: Readonly<Record<string, LaneNode>>;
  /** Each link's contribution, a lane each. */
  readonly links: readonly Float64Array[];
  /** Each property's wanted value, a lane each. */
  readonly wanted: Readonly<Record<string, Float64Array>>;
}

type Run = () => void;

/** What every bound loop reads at a step: its length, and which lanes step (all if null). */
interface Clock {
  dt: number;
  mask: Uint8Array | null;
}

/** n copies of a patch, stepping as one. */
export interface Lanes {
  /** Each copy's patch, alike but for constants. */
  readonly patches: readonly Patch[];
  readonly state: LaneState;
  /** One column a lane for each input the patch reads: write them before a step. */
  readonly inputs: Readonly<Record<string, Float64Array>>;
  /** The nodes that come out the same in every copy. */
  readonly shared: ReadonlySet<string>;
  /** @internal */ readonly clock: Clock;
  /** @internal */ readonly run: readonly Run[];
  /** @internal */ readonly finish: readonly Run[];
}

export interface LaneOptions {
  /**
   * Work out nodes that cannot differ between copies once (true by default).
   * Lanes that rest while others step (a pool's instances) must not share:
   * each one's memory moves only while it steps.
   */
  readonly share?: boolean;
}

/** Thrown when copies cannot run as lanes: they differ in more than their constants. */
export class LanesDiffer extends Error {}

/** A node with its constant's value set aside, to compare copies by. */
const shapeOf = (node: Node) => JSON.stringify(node.op === "constant" ? { op: "constant" } : node);

/**
 * `patches`, one a copy, as lanes, starting from `states` (one a copy; fresh
 * ones if absent). Throws `LanesDiffer` if they differ in more than their
 * constants' values.
 */
export function createLanes(patches: readonly Patch[], states?: readonly State[], options: LaneOptions = {}): Lanes {
  const count = patches.length;
  if (count === 0) throw new LanesDiffer("no copies");
  const programs = patches.map(compile);
  const first = programs[0]!;
  const ids = first.order.map((entry) => entry.id);
  // Alike: the same nodes in the same order, the same links and properties.
  const outline = (p: (typeof programs)[number]) => JSON.stringify([p.links, p.properties]);
  for (let j = 1; j < count; j++) {
    const other = programs[j]!;
    if (other.order.length !== ids.length || outline(other) !== outline(first)) throw new LanesDiffer(`copy ${j} differs from the first`);
    for (let k = 0; k < ids.length; k++) {
      const a = first.order[k]!;
      const b = other.order[k]!;
      if (a.id !== b.id || shapeOf(a.node) !== shapeOf(b.node)) throw new LanesDiffer(`copy ${j} differs at "${a.id}"`);
    }
  }
  const starts = states ?? patches.map((patch) => createState(patch));

  // Which nodes differ between copies: constants whose values differ, inputs,
  // and every node that reads one, through previous nodes too.
  const varying = new Set<string>();
  const constants = new Map<string, Float64Array>();
  first.order.forEach((entry, k) => {
    if (entry.node.op !== "constant") return;
    const values = Float64Array.from(programs, (p) => (p.order[k]!.node as { value: number }).value);
    if (values.some((v) => v !== values[0])) {
      varying.add(entry.id);
      constants.set(entry.id, values);
    }
  });
  const differs = (source: Source) =>
    source.kind === "input" || (source.kind === "node" && varying.has(source.id)) || (source.kind === "phase" && varying.has(source.group));
  if (options.share === false) for (const entry of first.order) varying.add(entry.id);
  for (let changed = true; changed; ) {
    changed = false;
    for (const entry of first.order) {
      if (varying.has(entry.id)) continue;
      if (readsOf(entry).some(differs) || (entry.node.op === "recall" && varying.has(entry.node.from)) || (entry.among?.log !== undefined && varying.has(entry.among.log))) {
        varying.add(entry.id);
        changed = true;
      }
    }
  }

  // Memory, packed from each copy's state.
  const nodes: Record<string, LaneNode> = {};
  for (const entry of first.order) {
    const id = entry.id;
    const shared = !varying.has(id);
    const n = shared ? 1 : count;
    const of = (j: number): NodeState => starts[j]!.nodes[id]!;
    const column = (read: (ns: NodeState) => number) => Float64Array.from({ length: n }, (_, j) => read(of(j)));
    const flags = (read: (ns: NodeState) => number) => Uint8Array.from({ length: n }, (_, j) => read(of(j)));
    const node = entry.node;
    const lane: { -readonly [K in keyof LaneNode]: LaneNode[K] } = { shared, output: column((ns) => ns.output) };
    if (node.op === "age") lane.flag = flags((ns) => (ns.reset === undefined ? 2 : ns.reset ? 1 : 0));
    else if (node.op === "latch" || node.op === "previous" || node.op === "delay") lane.flag = flags((ns) => (ns.changed ? 1 : 0));
    else if (node.op === "recall") {
      lane.age = column((ns) => ns.age ?? 0);
      lane.has = flags((ns) => (ns.age === undefined ? 0 : 1));
    } else if (node.op === "history") {
      const size = node.size;
      lane.events = new Float64Array(n * size);
      lane.held = new Int32Array(n);
      for (let j = 0; j < n; j++) {
        const events = of(j).events!;
        lane.held[j] = events.length;
        lane.events.set(events, j * size);
      }
    } else if (node.op === "group") {
      const names = [...entry.group!.phases.keys()];
      lane.phase = Int32Array.from({ length: n }, (_, j) => names.indexOf(of(j).group!.phase));
      lane.phaseAge = column((ns) => ns.group!.age);
      lane.from = column((ns) => ns.group!.from);
      lane.holding = flags((ns) => (ns.group!.holding ? 1 : 0));
      // The level is the output.
      lane.output.set(Float64Array.from({ length: n }, (_, j) => of(j).group!.level));
    }
    if (node.op === "log") lane.kept = Array.from({ length: n }, (_, j) => [...of(j).kept!]);
    if (node.op === "delay") lane.past = Array.from({ length: n }, (_, j) => [...of(j).past!]);
    nodes[id] = lane;
  }
  const state: LaneState = {
    times: Float64Array.from(starts, (s) => s.time),
    count,
    nodes,
    links: first.links.map((_, l) => Float64Array.from(starts, (s) => s.links[l]!.contribution)),
    wanted: Object.fromEntries(first.properties.map(({ name }) => [name, Float64Array.from(starts, (s) => s.wanted[name]!)])),
  };
  return bindLanes(patches, state, varying, constants);
}

/** Every source a node reads, its group's included (but a phase's own age, `from` and locals). */
function readsOf(entry: CompiledNode): Source[] {
  const all = Object.values(entry.sources);
  const group = entry.group;
  if (group === undefined) return all;
  for (const phase of group.phases.values()) {
    for (const s of phase.steps) all.push(...Object.values(s.sources));
    all.push(phase.output);
  }
  for (const trigger of group.triggers) all.push(trigger.when);
  return all.filter((s) => s.kind !== "age" && s.kind !== "from" && s.kind !== "local");
}

function bindLanes(patches: readonly Patch[], state: LaneState, varying: ReadonlySet<string>, constants: ReadonlyMap<string, Float64Array>): Lanes {
  const program = compile(patches[0]!);
  const count = state.count;
  const clock: Clock = { dt: 0, mask: null };
  const inputs: Record<string, Float64Array> = {};
  // A group's phase flags: a column a (group, phase) read somewhere, kept up to date by the group.
  const flagColumns = new Map<string, Map<number, Float64Array>>();
  const nodeColumn = (id: string): Column => {
    const lane = state.nodes[id]!;
    return { values: lane.output, stride: lane.shared ? 0 : 1 };
  };
  const outer = (source: Source): Column => {
    switch (source.kind) {
      case "constant":
        return { values: Float64Array.of(source.value), stride: 0 };
      case "node":
        return nodeColumn(source.id);
      case "input":
        return { values: (inputs[source.name] ??= new Float64Array(count)), stride: 1 };
      case "phase": {
        const lane = state.nodes[source.group]!;
        const entry = program.order.find((e) => e.id === source.group)!;
        const index = [...entry.group!.phases.keys()].indexOf(source.phase);
        const flags = flagColumns.get(source.group) ?? new Map<number, Float64Array>();
        flagColumns.set(source.group, flags);
        let values = flags.get(index);
        if (values === undefined) {
          values = Float64Array.from(lane.phase!, (p) => (p === index ? 1 : 0));
          flags.set(index, values);
        }
        return { values, stride: lane.shared ? 0 : 1 };
      }
      default:
        throw new Error(`"${source.kind}" can only be read inside a group's phase`);
    }
  };

  const run: Run[] = [];
  const logs: Run[] = [];
  const finish: Run[] = [];
  // Groups are bound after every flag column is known, so each updates its own.
  const groups: (() => Run)[] = [];
  for (const entry of program.order) {
    const lane = state.nodes[entry.id]!;
    const n = lane.shared ? 1 : count;
    const col = (field: string) => outer(entry.sources[field]!);
    const out = lane.output;
    const node = entry.node;
    switch (node.op) {
      case "age": {
        const { values: R, stride: sr } = col("reset");
        const flag = lane.flag!;
        const limit = node.limit ?? Infinity;
        const limited = node.limit !== undefined;
        run.push(() => {
          const mask = clock.mask;
          const dt = clock.dt;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            const reset = R[i * sr]! !== 0;
            flag[i] = reset ? 1 : 0;
            const age = reset ? dt : out[i]! + dt;
            out[i] = limited ? Math.min(age, limit) : age;
          }
        });
        break;
      }
      case "latch": {
        const { values: W, stride: sw } = col("when");
        const { values: V, stride: sv } = col("value");
        run.push(() => {
          const mask = clock.mask;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) if (W[i * sw]! !== 0) out[i] = keepFinite(V[i * sv]!, out[i]!);
        });
        break;
      }
      case "previous": {
        const { values: X, stride: sx } = col("x");
        const flag = lane.flag!;
        finish.push(() => {
          const mask = clock.mask;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            const value = keepFinite(X[i * sx]!, out[i]!);
            flag[i] = value !== out[i] ? 1 : 0;
            out[i] = value;
          }
        });
        break;
      }
      case "delay": {
        const { values: X, stride: sx } = col("x");
        const flag = lane.flag!;
        const past = lane.past!;
        const { seconds } = node;
        finish.push(() => {
          const mask = clock.mask;
          const times = state.times;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            const value = delayed(past[i]!, times[i]!, clock.dt, seconds, keepFinite(X[i * sx]!, out[i]!));
            flag[i] = value !== out[i] || past[i]!.length > 2 ? 1 : 0;
            out[i] = value;
          }
        });
        break;
      }
      case "history": {
        const { values: W, stride: sw } = col("when");
        const size = node.size;
        const events = lane.events!;
        const held = lane.held!;
        run.push(() => {
          const mask = clock.mask;
          const times = state.times;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            if (W[i * sw]! !== 0) {
              const base = i * size;
              events.copyWithin(base + 1, base, base + size - 1);
              events[base] = times[i]! - clock.dt;
              if (held[i]! < size) held[i]!++;
            }
            out[i] = held[i]!;
          }
        });
        break;
      }
      case "recall": {
        const from = state.nodes[node.from]!;
        const size = (program.order.find((e) => e.id === node.from)!.node as { size: number }).size;
        const events = from.events!;
        const held = from.held!;
        const hs = from.shared ? 0 : 1;
        const age = lane.age!;
        const has = lane.has!;
        const { index, limit } = node;
        const never = limit ?? NEVER;
        run.push(() => {
          const mask = clock.mask;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            const time = index < held[i * hs]! ? events[i * hs * size + index]! : undefined;
            const value = time === undefined ? NaN : state.times[i]! - time;
            if (Number.isFinite(value)) {
              age[i] = limit === undefined ? value : Math.min(value, limit);
              has[i] = 1;
              out[i] = age[i]!;
            } else {
              has[i] = 0;
              out[i] = never;
            }
          }
        });
        break;
      }
      case "group": {
        const at = run.length;
        // Its place among the steps: it is bound once every node it reads is.
        run.push(() => {});
        groups.push(() => (run[at] = bindGroup(entry, lane, n, outer, clock, flagColumns.get(entry.id))));
        break;
      }
      case "log": {
        const columns = node.from.map((_, k) => [col(`${k} when`), ...node.keeps.map((name) => col(`${k} is ${name}`))]);
        const kept = lane.kept!;
        logs.push(() => {
          const mask = clock.mask;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            out[i] = logged(kept[i]!, node, state.times[i]!, clock.dt, (k, f) => columns[k]![f]!.values[i * columns[k]![f]!.stride]!);
          }
        });
        break;
      }
      case "among": {
        const loop = amongLoop(entry.among!);
        const { fields } = entry.among!;
        const log = entry.among!.log === undefined ? undefined : state.nodes[entry.among!.log]!;
        const others = entry.among!.others.map((other) => other.map(outer));
        const reads = loop.outers.map(outer);
        const { values, at } = loop;
        run.push(() => {
          const mask = clock.mask;
          for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
            for (let k = 0; k < reads.length; k++) values[at + k] = reads[k]!.values[i * reads[k]!.stride]!;
            if (log !== undefined) {
              const kept = log.kept![log.shared ? 0 : i]!;
              out[i] = loop.run(kept.length / fields, (k) => {
                values[0] = state.times[i]! - kept[k * fields]!;
                for (let f = 1; f < fields; f++) values[f] = kept[k * fields + f]!;
              });
              continue;
            }
            out[i] = loop.run(others.length, (k) => {
              const other = others[k]!;
              for (let f = 0; f < other.length; f++) values[f] = other[f]!.values[i * other[f]!.stride]!;
            });
          }
        });
        break;
      }
      case "constant": {
        // A constant that differs between copies: each lane its own value.
        const values = constants.get(entry.id);
        run.push(values === undefined ? memorylessLoop(node, col, out, n, clock) : () => out.set(values));
        break;
      }
      default:
        run.push(memorylessLoop(node, col, out, n, clock));
    }
  }
  for (const group of groups) group();
  program.links.forEach((link, l) => {
    const contribution = state.links[l]!;
    const { values, stride } = nodeColumn(link.output);
    finish.push(() => {
      const mask = clock.mask;
      for (let i = 0; i < count; i++) if (mask === null || mask[i] !== 0) contribution[i] = values[i * stride]!;
    });
  });
  for (const property of program.properties) {
    const wanted = state.wanted[property.name]!;
    const { values, stride } = outer(property.wanted);
    finish.push(() => {
      const mask = clock.mask;
      for (let i = 0; i < count; i++) if (mask === null || mask[i] !== 0) wanted[i] = values[i * stride]!;
    });
  }
  return { patches, state, inputs, shared: new Set(program.order.map((e) => e.id).filter((id) => !varying.has(id))), clock, run, finish: [...logs, ...finish] };
}

/** A memoryless node over n lanes, as `evaluate`. */
function memorylessLoop(node: Node, col: (field: string) => Column, out: Float64Array, n: number, clock: Clock): Run {
  switch (node.op) {
    case "constant": {
      const value = node.value;
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = value;
      };
    }
    case "add": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = A[i * sa]! + B[i * sb]!;
      };
    }
    case "multiply": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = A[i * sa]! * B[i * sb]!;
      };
    }
    case "divide": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
          const b = B[i * sb]!;
          out[i] = b === 0 ? 0 : A[i * sa]! / b;
        }
      };
    }
    case "clamp": {
      const { values: X, stride: sx } = col("x");
      const { values: L, stride: sl } = col("min");
      const { values: H, stride: sh } = col("max");
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = Math.min(H[i * sh]!, Math.max(L[i * sl]!, X[i * sx]!));
      };
    }
    case "compare": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const test = node.test;
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = compare(A[i * sa]!, test, B[i * sb]!);
      };
    }
    case "curve": {
      const { values: X, stride: sx } = col("x");
      const curve = CURVES[node.curve];
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = curve(X[i * sx]!);
      };
    }
    case "wave": {
      const { values: X, stride: sx } = col("x");
      const shape = SHAPES[node.shape];
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
          const x = X[i * sx]!;
          out[i] = Number.isFinite(x) ? shape(x - Math.floor(x)) : 0.5;
        }
      };
    }
    case "math": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const fn = MATHS[node.fn];
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) out[i] = fn(A[i * sa]!, B[i * sb]!);
      };
    }
    case "mix": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const { values: T, stride: st } = col("t");
      return () => {
        const mask = clock.mask;
        for (let i = 0; i < n; i++) if (mask === null || mask[i] !== 0) {
          const t = T[i * st]!;
          out[i] = A[i * sa]! * (1 - t) + B[i * sb]! * t;
        }
      };
    }
    default:
      throw new Error(`"${node.op}" is not memoryless`);
  }
}

function compare(a: number, test: string, b: number): number {
  switch (test) {
    case ">": return a > b ? 1 : 0;
    case ">=": return a >= b ? 1 : 0;
    case "<": return a < b ? 1 : 0;
    case "<=": return a <= b ? 1 : 0;
    case "==": return a === b ? 1 : 0;
    default: return a !== b ? 1 : 0;
  }
}

/** A memoryless node inside a phase, for one lane at a time: `out[0]` from its sources at lane i. */
function memorylessOne(node: Node, col: (field: string) => Column, out: Float64Array): (i: number) => void {
  switch (node.op) {
    case "constant": {
      const value = node.value;
      return () => {
        out[0] = value;
      };
    }
    case "add": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return (i) => {
        out[0] = A[i * sa]! + B[i * sb]!;
      };
    }
    case "multiply": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return (i) => {
        out[0] = A[i * sa]! * B[i * sb]!;
      };
    }
    case "divide": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      return (i) => {
        const b = B[i * sb]!;
        out[0] = b === 0 ? 0 : A[i * sa]! / b;
      };
    }
    case "clamp": {
      const { values: X, stride: sx } = col("x");
      const { values: L, stride: sl } = col("min");
      const { values: H, stride: sh } = col("max");
      return (i) => {
        out[0] = Math.min(H[i * sh]!, Math.max(L[i * sl]!, X[i * sx]!));
      };
    }
    case "compare": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const test = node.test;
      return (i) => {
        out[0] = compare(A[i * sa]!, test, B[i * sb]!);
      };
    }
    case "curve": {
      const { values: X, stride: sx } = col("x");
      const curve = CURVES[node.curve];
      return (i) => {
        out[0] = curve(X[i * sx]!);
      };
    }
    case "wave": {
      const { values: X, stride: sx } = col("x");
      const shape = SHAPES[node.shape];
      return (i) => {
        const x = X[i * sx]!;
        out[0] = Number.isFinite(x) ? shape(x - Math.floor(x)) : 0.5;
      };
    }
    case "math": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const fn = MATHS[node.fn];
      return (i) => {
        out[0] = fn(A[i * sa]!, B[i * sb]!);
      };
    }
    case "mix": {
      const { values: A, stride: sa } = col("a");
      const { values: B, stride: sb } = col("b");
      const { values: T, stride: st } = col("t");
      return (i) => {
        const t = T[i * st]!;
        out[0] = A[i * sa]! * (1 - t) + B[i * sb]! * t;
      };
    }
    default:
      throw new Error(`"${node.op}" is not memoryless`);
  }
}

/** A group over n lanes, each lane as `stepGroup`; it keeps its phase flags up to date. */
function bindGroup(
  entry: CompiledNode,
  lane: LaneNode,
  n: number,
  outer: (source: Source) => Column,
  clock: Clock,
  flags: ReadonlyMap<number, Float64Array> | undefined,
): Run {
  const group: CompiledGroup = entry.group!;
  const names = [...group.phases.keys()];
  const age = new Float64Array(1);
  const from = new Float64Array(1);
  const scratch = Array.from({ length: group.scratch.length }, () => new Float64Array(1));
  const inside = (source: Source): Column =>
    source.kind === "age" ? { values: age, stride: 0 }
    : source.kind === "from" ? { values: from, stride: 0 }
    : source.kind === "local" ? { values: scratch[source.index]!, stride: 0 }
    : outer(source);
  const phases = names.map((name) => {
    const phase = group.phases.get(name)!;
    const next = group.done.get(name);
    return {
      steps: phase.steps.map((s) => memorylessOne(s.node, (field) => inside(s.sources[field]!), scratch[s.slot]!)),
      output: inside(phase.output),
      duration: phase.duration,
      usesAge: phase.usesAge,
      next: next === undefined ? -1 : names.indexOf(next),
    };
  });
  const triggers = group.triggers.map((t) => ({
    from: names.map((name) => t.from.has(name)),
    when: outer(t.when),
    to: names.indexOf(t.to),
  }));
  const value = (p: (typeof phases)[number], i: number, at: number, start: number): number => {
    age[0] = at;
    from[0] = start;
    const steps = p.steps;
    for (let k = 0; k < steps.length; k++) steps[k]!(i);
    return p.output.values[i * p.output.stride]!;
  };
  const flagList = [...(flags ?? new Map<number, Float64Array>())];
  const phaseOf = lane.phase!;
  const ages = lane.phaseAge!;
  const froms = lane.from!;
  const levels = lane.output;
  const holding = lane.holding!;
  return () => {
    const dt = clock.dt;
    const mask = clock.mask;
    for (let i = 0; i < n; i++) {
      if (mask !== null && mask[i] === 0) continue;
      let phase = phaseOf[i]!;
      let gsAge = ages[i]!;
      let gsFrom = froms[i]!;
      for (let k = 0; k < triggers.length; k++) {
        const trigger = triggers[k]!;
        if (trigger.from[phase] && trigger.when.values[i * trigger.when.stride]! !== 0) {
          phase = trigger.to;
          gsAge = 0;
          gsFrom = levels[i]!;
          break;
        }
      }
      gsAge += dt;
      let p = phases[phase]!;
      for (let guard = 0; guard < 64; guard++) {
        if (p.duration === undefined || gsAge < p.duration || p.next < 0) break;
        gsFrom = value(p, i, p.duration, gsFrom);
        gsAge -= p.duration;
        phase = p.next;
        p = phases[phase]!;
      }
      const level = value(p, i, gsAge, gsFrom);
      phaseOf[i] = phase;
      ages[i] = gsAge;
      froms[i] = gsFrom;
      levels[i] = level;
      holding[i] = (p.duration === undefined ? !p.usesAge : gsAge >= p.duration && p.next < 0) ? 1 : 0;
      for (let k = 0; k < flagList.length; k++) flagList[k]![1][i] = phase === flagList[k]![0] ? 1 : 0;
    }
  };
}

/** Step every copy by `dt`, each with its lane of `lanes.inputs`, as `referenceStep` steps one. */
export function stepLanes(lanes: Lanes, dt: number, live?: Uint8Array): void {
  // A lane at rest keeps everything, its time too; a shared node cannot tell lanes apart.
  if (live !== undefined && lanes.shared.size > 0) throw new Error("lanes that share nodes step all together: make them with share: false");
  const times = lanes.state.times;
  for (let i = 0; i < times.length; i++) if (live === undefined || live[i] !== 0) times[i]! += dt;
  lanes.clock.dt = dt;
  lanes.clock.mask = live ?? null;
  const run = lanes.run;
  for (let k = 0; k < run.length; k++) run[k]!();
  const finish = lanes.finish;
  for (let k = 0; k < finish.length; k++) finish[k]!();
}

/** Node `id`'s value in copy `lane`. */
export function laneOutput(lanes: Lanes, id: string, lane: number): number {
  const node = lanes.state.nodes[id]!;
  return node.output[node.shared ? 0 : lane]!;
}

/** True when no copy would change if stepped again with the same inputs: `isSettled` for every lane. */
export function lanesSettled(lanes: Lanes): boolean {
  const program = compile(lanes.patches[0]!);
  const { state } = lanes;
  for (const entry of program.order) {
    const lane = state.nodes[entry.id]!;
    const n = lane.shared ? 1 : state.count;
    const node = entry.node;
    for (let i = 0; i < n; i++) {
      if ((node.op === "previous" || node.op === "delay") && lane.flag![i] === 1) return false;
      if (node.op === "log" && lane.output[i]! > 0) return false;
      if (node.op === "group" && lane.holding![i] === 0) return false;
      if (node.op === "age" && lane.flag![i] !== 1 && lane.output[i]! < (node.limit ?? Infinity)) return false;
      if (node.op === "recall" && lane.has![i] === 1 && lane.age![i]! < (node.limit ?? Infinity)) return false;
    }
  }
  for (const property of program.properties) {
    const values = state.nodes[property.name]!;
    const wanted = state.wanted[property.name]!;
    for (let i = 0; i < state.count; i++) if (values.output[values.shared ? 0 : i] !== wanted[i]) return false;
  }
  return true;
}

/** Node `id` of copy `lane`, as `State` holds it: a plain object, made on each call. */
function nodeAt(lanes: Lanes, entry: CompiledNode, lane: number): NodeState {
  const ln = lanes.state.nodes[entry.id]!;
  const i = ln.shared ? 0 : lane;
  const node = entry.node;
  const ns: NodeState = { output: ln.output[i]! };
  switch (node.op) {
    case "age":
      if (node.limit !== undefined) ns.limit = node.limit;
      ns.age = ns.output;
      if (ln.flag![i] !== 2) ns.reset = ln.flag![i] === 1;
      break;
    case "latch":
    case "previous":
      ns.changed = ln.flag![i] === 1;
      break;
    case "delay":
      ns.changed = ln.flag![i] === 1;
      ns.past = [...ln.past![i]!];
      break;
    case "log":
      ns.changed = ln.output[i]! > 0;
      ns.kept = [...ln.kept![i]!];
      break;
    case "group":
      ns.group = groupAt(entry, ln, i);
      break;
    case "history":
      ns.events = Array.from(ln.events!.subarray(i * node.size, i * node.size + ln.held![i]!));
      break;
    case "recall":
      if (node.limit !== undefined) ns.limit = node.limit;
      if (ln.has![i] === 1) ns.age = ln.age![i]!;
      break;
  }
  return ns;
}

function groupAt(entry: CompiledNode, ln: LaneNode, i: number): GroupState {
  return {
    phase: [...entry.group!.phases.keys()][ln.phase![i]!]!,
    age: ln.phaseAge![i]!,
    from: ln.from![i]!,
    level: ln.output[i]!,
    holding: ln.holding![i] === 1,
  };
}

/** Copy `lane` as a plain `State`, as stepping it alone would have left it. */
export function laneSnapshot(lanes: Lanes, lane: number): State {
  const program = compile(lanes.patches[0]!);
  const { state } = lanes;
  const nodes: Record<string, NodeState> = {};
  for (const entry of program.order) nodes[entry.id] = nodeAt(lanes, entry, lane);
  const links: LinkState[] = program.links.map((link, l) => {
    const view: LinkState = { contribution: state.links[l]![lane]! };
    if (link.envelope !== undefined) view.envelope = nodes[link.envelope]!.group!;
    return view;
  });
  const wanted: Record<string, number> = {};
  const values: Record<string, number> = {};
  for (const { name } of program.properties) {
    wanted[name] = state.wanted[name]![lane]!;
    values[name] = nodes[name]!.output;
  }
  return { time: state.times[lane]!, nodes, links, wanted, values };
}

/**
 * Copy `lane` as a `State` that reads the lanes live: for code that reads a
 * state by name (the editor's panels, the renderer). Read-only; each node it
 * gives is a fresh copy of that node as it is now.
 */
export function laneView(lanes: Lanes, lane: number): State {
  const program = compile(lanes.patches[0]!);
  const entries = new Map(program.order.map((entry) => [entry.id, entry]));
  const ids = [...entries.keys()];
  const names = program.properties.map((p) => p.name);
  const { state } = lanes;
  const readOnly = (what: string) => () => {
    throw new Error(`a copy's ${what} is read-only: it runs as a lane`);
  };
  const record = <T>(keys: readonly string[], has: (key: string) => boolean, get: (key: string) => T): Record<string, T> =>
    new Proxy({} as Record<string, T>, {
      get: (_, key) => (typeof key === "string" && has(key) ? get(key) : undefined),
      has: (_, key) => typeof key === "string" && has(key),
      ownKeys: () => [...keys],
      getOwnPropertyDescriptor: (_, key) => (typeof key === "string" && has(key) ? { value: get(key), enumerable: true, configurable: true, writable: false } : undefined),
      set: readOnly("memory"),
      deleteProperty: readOnly("memory"),
    });
  const isProperty = new Set(names);
  const nodes = record(ids, (id) => entries.has(id), (id) => nodeAt(lanes, entries.get(id)!, lane));
  const values = record(names, (name) => isProperty.has(name), (name) => laneOutput(lanes, name, lane));
  const wanted = record(names, (name) => isProperty.has(name), (name) => state.wanted[name]![lane]!);
  return {
    get time() {
      return state.times[lane]!;
    },
    set time(_) {
      readOnly("time")();
    },
    nodes,
    get links() {
      return program.links.map((link, l) => {
        const view: LinkState = { contribution: state.links[l]![lane]! };
        if (link.envelope !== undefined) view.envelope = groupAt(entries.get(link.envelope)!, state.nodes[link.envelope]!, state.nodes[link.envelope]!.shared ? 0 : lane);
        return view;
      });
    },
    wanted,
    values,
  };
}

/**
 * The lanes for new patches (one a copy), continuing from `lanes`: each copy
 * carries its memory over as `carryState` does for one.
 */
export function carryLanes(lanes: Lanes, patches: readonly Patch[], options: LaneOptions = {}): Lanes {
  if (patches.length !== lanes.patches.length) throw new LanesDiffer("a different number of copies");
  return createLanes(patches, patches.map((patch, i) => carryState(lanes.patches[i]!, laneSnapshot(lanes, i), patch)), options);
}
