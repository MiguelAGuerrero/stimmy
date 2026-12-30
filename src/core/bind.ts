// The step, compiled (docs/performance-plan.md, step A).
//
// `step` once read every source by name and built a closure for every node on
// every step. Here a patch is compiled once more, for one State: each node
// becomes a small function bound to the objects it reads and writes, so a step
// is a run through an array of functions, with no lookup by name and nothing
// allocated.
//
// Every source becomes a cell, an object whose `output` is its value: a node's
// own NodeState; a constant's cell; one cell for each input, filled at the
// start of the step; a group's phase flag, read live through a getter; and
// inside a group, the phase's age, its `from` and its local nodes.
//
// It does exactly what the reference (`referenceStep` in step.ts) does, with
// the same floating-point operations in the same order, so the two give
// identical states; test/compiled.test.ts holds them to it. A State's node
// entries are updated in place and never replaced, as step.ts says, so the
// binding holds until the State's `nodes` object or the patch changes.

import { delayed } from "./delay.ts";
import { logged } from "./log.ts";
import { finiteInput, keepFinite } from "./finite.ts";
import { amongLoop } from "./among.ts";
import { CURVES, MATHS, NEVER, SHAPES, type Compiled, type CompiledGroup, type CompiledNode, type CompiledPhase, type Source } from "./graph.ts";
import type { GroupState, LinkState, NodeState, State } from "./step.ts";

/** Anything that has a value to read. */
interface Cell {
  output: number;
}

type Run = () => void;

/** What the bound functions share: this step's length and the time now. */
interface Clock {
  dt: number;
}

interface BoundPhase {
  readonly steps: readonly Run[];
  readonly output: Cell;
  readonly duration: number | undefined;
  readonly usesAge: boolean;
  /** The phase it moves to when done, if any. */
  readonly next: string | undefined;
}

export interface Runner {
  readonly program: Compiled;
  readonly nodes: State["nodes"];
  /** Fills the input cells, for the inputs the patch reads. */
  readonly inputs: readonly { readonly name: string; readonly cell: Cell }[];
  readonly clock: Clock;
  readonly run: readonly Run[];
  /** Previous nodes, which take their new values last. */
  readonly previous: readonly { readonly ns: NodeState; readonly x: Cell; /** Delay nodes: how long ago. */ readonly seconds?: number }[];
  /** Log nodes, which take in what happened before those. */
  readonly logs: readonly Run[];
  readonly links: readonly { readonly view: LinkState; readonly from: NodeState }[];
  readonly properties: readonly { readonly name: string; readonly wanted: Cell; readonly ns: NodeState }[];
}

const runners = new WeakMap<State, Runner>();

/** The runner for stepping `state` with `program`, bound once and kept while both stay the same. */
export function runnerFor(program: Compiled, state: State): Runner {
  const cached = runners.get(state);
  if (cached !== undefined && cached.program === program && cached.nodes === state.nodes) return cached;
  const runner = bind(program, state);
  runners.set(state, runner);
  return runner;
}

function bind(program: Compiled, state: State): Runner {
  const clock: Clock = { dt: 0 };
  const inputCells = new Map<string, Cell>();
  const nodeOf = (id: string): NodeState => {
    const ns = state.nodes[id];
    if (ns === undefined) throw new Error(`The state has no node "${id}": it was made for another patch`);
    return ns;
  };

  /** The cell a source outside a group reads. */
  const outer = (source: Source): Cell => {
    switch (source.kind) {
      case "constant":
        return { output: source.value };
      case "node":
        return nodeOf(source.id);
      case "input": {
        let cell = inputCells.get(source.name);
        if (cell === undefined) inputCells.set(source.name, (cell = { output: 0 }));
        return cell;
      }
      case "phase": {
        const ns = nodeOf(source.group);
        const phase = source.phase;
        return {
          get output() {
            return ns.group!.phase === phase ? 1 : 0;
          },
        };
      }
      default:
        throw new Error(`"${source.kind}" can only be read inside a group's phase`);
    }
  };

  const run: Run[] = [];
  const previous: Runner["previous"][number][] = [];
  const logs: Run[] = [];
  for (const entry of program.order) {
    const node = entry.node;
    const ns = nodeOf(entry.id);
    const cell = (field: string) => outer(entry.sources[field]!);
    switch (node.op) {
      case "age": {
        const reset = cell("reset");
        const limit = node.limit;
        run.push(
          limit === undefined
            ? () => {
                ns.reset = reset.output !== 0;
                ns.age = ns.reset ? clock.dt : ns.age! + clock.dt;
                ns.output = ns.age;
              }
            : () => {
                ns.reset = reset.output !== 0;
                ns.age = Math.min(ns.reset ? clock.dt : ns.age! + clock.dt, limit);
                ns.output = ns.age;
              },
        );
        break;
      }
      case "latch": {
        const when = cell("when");
        const value = cell("value");
        run.push(() => {
          if (when.output !== 0) ns.output = keepFinite(value.output, ns.output);
        });
        break;
      }
      case "previous":
        previous.push({ ns, x: cell("x") });
        break;
      case "delay":
        previous.push({ ns, x: cell("x"), seconds: node.seconds });
        break;
      case "group":
        run.push(bindGroup(entry, ns, outer, clock));
        break;
      case "history": {
        const when = cell("when");
        const size = node.size;
        run.push(() => {
          if (when.output !== 0) {
            // At the start of the step, as `age` counts, so its age now is dt.
            ns.events!.unshift(state.time - clock.dt);
            if (ns.events!.length > size) ns.events!.pop();
          }
          ns.output = ns.events!.length;
        });
        break;
      }
      case "recall": {
        const from = nodeOf(node.from);
        const { index, limit } = node;
        run.push(() => {
          const time = from.events![index];
          const age = time === undefined ? NaN : state.time - time;
          if (Number.isFinite(age)) {
            ns.age = limit === undefined ? age : Math.min(age, limit);
            ns.output = ns.age;
          } else {
            delete ns.age;
            ns.output = limit ?? NEVER;
          }
        });
        break;
      }
      case "log": {
        const cells = node.from.map((_, k) => [cell(`${k} when`), ...node.keeps.map((name) => cell(`${k} is ${name}`))]);
        const read = (k: number, f: number) => cells[k]![f]!.output;
        logs.push(() => {
          ns.output = logged(ns.kept!, node, state.time, clock.dt, read);
          ns.changed = ns.output > 0;
        });
        break;
      }
      case "among":
        run.push(entry.among!.log === undefined ? bindAmong(entry, ns, outer) : bindRecalled(entry, ns, outer, nodeOf(entry.among!.log), state));
        break;
      default:
        run.push(memoryless(entry, cell, ns));
    }
  }

  return {
    program,
    nodes: state.nodes,
    inputs: [...inputCells].map(([name, cell]) => ({ name, cell })),
    clock,
    run,
    previous,
    logs,
    links: program.links.map((link, i) => ({ view: state.links[i]!, from: nodeOf(link.output) })),
    properties: program.properties.map((property) => ({ name: property.name, wanted: outer(property.wanted), ns: nodeOf(property.name) })),
  };
}

/** A memoryless node as a function writing `out`, reading its fields' cells. Each does what `evaluate` does. */
function memoryless(entry: { readonly node: CompiledNode["node"] }, cell: (field: string) => Cell, out: Cell): Run {
  const node = entry.node;
  switch (node.op) {
    case "constant": {
      const value = node.value;
      return () => {
        out.output = value;
      };
    }
    case "add": {
      const a = cell("a");
      const b = cell("b");
      return () => {
        out.output = a.output + b.output;
      };
    }
    case "multiply": {
      const a = cell("a");
      const b = cell("b");
      return () => {
        out.output = a.output * b.output;
      };
    }
    case "divide": {
      const a = cell("a");
      const b = cell("b");
      return () => {
        const by = b.output;
        out.output = by === 0 ? 0 : a.output / by;
      };
    }
    case "clamp": {
      const x = cell("x");
      const min = cell("min");
      const max = cell("max");
      return () => {
        out.output = Math.min(max.output, Math.max(min.output, x.output));
      };
    }
    case "compare": {
      const a = cell("a");
      const b = cell("b");
      switch (node.test) {
        case ">": return () => { out.output = a.output > b.output ? 1 : 0; };
        case ">=": return () => { out.output = a.output >= b.output ? 1 : 0; };
        case "<": return () => { out.output = a.output < b.output ? 1 : 0; };
        case "<=": return () => { out.output = a.output <= b.output ? 1 : 0; };
        case "==": return () => { out.output = a.output === b.output ? 1 : 0; };
        case "!=": return () => { out.output = a.output !== b.output ? 1 : 0; };
      }
      throw new Error(`Unknown test "${String(node.test)}"`);
    }
    case "curve": {
      const x = cell("x");
      const curve = CURVES[node.curve];
      return () => {
        out.output = curve(x.output);
      };
    }
    case "wave": {
      const x = cell("x");
      const shape = SHAPES[node.shape];
      return () => {
        const at = x.output;
        out.output = Number.isFinite(at) ? shape(at - Math.floor(at)) : 0.5;
      };
    }
    case "math": {
      const a = cell("a");
      const b = cell("b");
      const fn = MATHS[node.fn];
      return () => {
        out.output = fn(a.output, b.output);
      };
    }
    case "mix": {
      const a = cell("a");
      const b = cell("b");
      const t = cell("t");
      return () => {
        const by = t.output;
        out.output = a.output * (1 - by) + b.output * by;
      };
    }
    default:
      throw new Error(`"${node.op}" is not memoryless`);
  }
}

/** An among as a function: what it reads put where its loop finds it, then the loop (among.ts). */
function bindAmong(entry: CompiledNode, out: Cell, outer: (source: Source) => Cell): Run {
  const loop = amongLoop(entry.among!);
  const others = entry.among!.others.map((other) => other.map(outer));
  const reads = loop.outers.map(outer);
  const { values, at } = loop;
  const give = (k: number) => {
    const other = others[k]!;
    for (let f = 0; f < other.length; f++) values[f] = other[f]!.output;
  };
  return () => {
    for (let k = 0; k < reads.length; k++) values[at + k] = reads[k]!.output;
    out.output = loop.run(others.length, give);
  };
}

/** The same of what a log keeps (log.ts): each happening an other, how long ago it was worked out as it is given. */
function bindRecalled(entry: CompiledNode, out: Cell, outer: (source: Source) => Cell, log: NodeState, state: State): Run {
  const loop = amongLoop(entry.among!);
  const { fields } = entry.among!;
  const reads = loop.outers.map(outer);
  const { values, at } = loop;
  const give = (k: number) => {
    const kept = log.kept!;
    values[0] = state.time - kept[k * fields]!;
    for (let f = 1; f < fields; f++) values[f] = kept[k * fields + f]!;
  };
  return () => {
    for (let k = 0; k < reads.length; k++) values[at + k] = reads[k]!.output;
    out.output = loop.run(log.kept!.length / fields, give);
  };
}

/** A group as a function: its triggers, its phases' nodes and its state, all bound. Does what `stepGroup` does. */
function bindGroup(entry: CompiledNode, ns: NodeState, outer: (source: Source) => Cell, clock: Clock): Run {
  const group: CompiledGroup = entry.group!;
  const age: Cell = { output: 0 };
  const from: Cell = { output: 0 };
  const scratch: Cell[] = Array.from({ length: group.scratch.length }, () => ({ output: 0 }));
  const inside = (source: Source): Cell =>
    source.kind === "age" ? age
    : source.kind === "from" ? from
    : source.kind === "local" ? scratch[source.index]!
    : outer(source);
  const phases = new Map<string, BoundPhase>();
  for (const [name, phase] of group.phases as ReadonlyMap<string, CompiledPhase>) {
    phases.set(name, {
      steps: phase.steps.map((s) => memoryless(s, (field) => inside(s.sources[field]!), scratch[s.slot]!)),
      output: inside(phase.output),
      duration: phase.duration,
      usesAge: phase.usesAge,
      next: group.done.get(name),
    });
  }
  const triggers = group.triggers.map((t) => ({ from: t.from, when: outer(t.when), to: t.to }));
  /** A phase's value at `at`, starting from `start`, as `phaseValue` gives it. */
  const value = (phase: BoundPhase, at: number, start: number): number => {
    age.output = at;
    from.output = start;
    const steps = phase.steps;
    for (let i = 0; i < steps.length; i++) steps[i]!();
    return phase.output.output;
  };
  return () => {
    const gs: GroupState = ns.group!;
    for (let i = 0; i < triggers.length; i++) {
      const trigger = triggers[i]!;
      if (trigger.from.has(gs.phase) && trigger.when.output !== 0) {
        gs.phase = trigger.to;
        gs.age = 0;
        gs.from = gs.level;
        break;
      }
    }
    gs.age += clock.dt;
    let phase = phases.get(gs.phase)!;
    for (let guard = 0; guard < 64; guard++) {
      const next = phase.next;
      if (phase.duration === undefined || gs.age < phase.duration || next === undefined) break;
      gs.from = value(phase, phase.duration, gs.from);
      gs.age -= phase.duration;
      gs.phase = next;
      phase = phases.get(next)!;
    }
    gs.level = value(phase, gs.age, gs.from);
    // As `isHolding`: a finished phase with no way out stays at its end.
    gs.holding = phase.duration === undefined ? !phase.usesAge : gs.age >= phase.duration && phase.next === undefined;
    ns.output = gs.level;
  };
}

/** Step `state` by `dt` with `runner`, as `referenceStep` does. */
export function runStep(runner: Runner, state: State, inputs: Readonly<Record<string, number>>, dt: number): Record<string, number> {
  state.time += dt;
  runner.clock.dt = dt;
  const cells = runner.inputs;
  for (let i = 0; i < cells.length; i++) cells[i]!.cell.output = finiteInput(inputs[cells[i]!.name]);
  const run = runner.run;
  for (let i = 0; i < run.length; i++) run[i]!();
  const { logs, previous } = runner;
  for (let i = 0; i < logs.length; i++) logs[i]!();
  for (let i = 0; i < previous.length; i++) {
    const { ns, x, seconds } = previous[i]!;
    const now = keepFinite(x.output, ns.output);
    const value = seconds === undefined ? now : delayed(ns.past!, state.time, dt, seconds, now);
    ns.changed = value !== ns.output || (seconds !== undefined && ns.past!.length > 2);
    ns.output = value;
  }
  const links = runner.links;
  for (let i = 0; i < links.length; i++) links[i]!.view.contribution = links[i]!.from.output;
  const properties = runner.properties;
  const { wanted, values } = state;
  for (let i = 0; i < properties.length; i++) {
    const property = properties[i]!;
    wanted[property.name] = property.wanted.output;
    values[property.name] = property.ns.output;
  }
  return values;
}
