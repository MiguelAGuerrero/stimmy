// The inside of an `among` (graph.ts) as one loop over numbers. It runs once
// for each other thing, so for twenty that ask it of each other some four
// hundred times a step: as a function a node, as the rest of a patch is bound
// (bind.ts), most of the time went on calling them. Here its nodes are rows of
// a table and their values one array. What does not go by the other is worked
// out once. It comes to what `evaluate` does, to the last digit.

import { CURVES, folded, MATHS, SHAPES, type CompiledAmong, type Source } from "./graph.ts";

const ADD = 0, MULTIPLY = 1, DIVIDE = 2, CLAMP = 3, OVER = 4, LEAST = 5, UNDER = 6, MOST = 7, SAME = 8, OTHER = 9, MIX = 10, SQRT = 11, CONSTANT = 12, CALL = 13;
const TESTS = { ">": OVER, ">=": LEAST, "<": UNDER, "<=": MOST, "==": SAME, "!=": OTHER } as const;

export interface AmongLoop {
  /** What it reads from outside, in the order `run` finds it in: put at `at` on. */
  readonly outers: readonly Source[];
  /** Where each value is kept while it runs: what the other gives, first. */
  readonly values: Float64Array;
  /** Where the outers go in `values`. */
  readonly at: number;
  /** All of `count` others, each put at the start of `values` by `give`. */
  run(count: number, give: (k: number, values: Float64Array) => void): number;
}

export function amongLoop(among: CompiledAmong): AmongLoop {
  const { fields } = among;
  const at = fields + among.steps.length;
  const outers: Source[] = [];
  const kept = new Map<string, number>();
  const slot = (source: Source): number => {
    // One that none of the others gives, there being none.
    if (source.kind === "theirs") return Math.max(0, source.index);
    if (source.kind === "local") return fields + source.index;
    const key = JSON.stringify(source);
    if (!kept.has(key)) {
      kept.set(key, at + outers.length);
      outers.push(source);
    }
    return kept.get(key)!;
  };
  const calls: ((a: number, b: number) => number)[] = [];
  const varies = new Set<number>(Array.from({ length: fields }, (_, k) => k));
  const [once, first, each]: [number[], number[], number[]] = [[], [], []];
  // What says whether one counts, and all that goes into that, before the rest.
  const asked = new Set<number>(among.only === undefined ? [] : [slot(among.only)]);
  for (const { sources, slot: to } of [...among.steps].reverse()) if (asked.has(fields + to)) for (const source of Object.values(sources)) asked.add(slot(source));
  for (const { node, sources, slot: to } of among.steps) {
    const of = (field: string) => slot(sources[field]!);
    const call = (fn: (a: number, b: number) => number) => calls.push(fn) - 1;
    const row: number[] = (() => {
      switch (node.op) {
        case "constant": return [CONSTANT, call(() => node.value), 0, 0];
        case "add": return [ADD, of("a"), of("b"), 0];
        case "multiply": return [MULTIPLY, of("a"), of("b"), 0];
        case "divide": return [DIVIDE, of("a"), of("b"), 0];
        case "clamp": return [CLAMP, of("x"), of("min"), of("max")];
        case "compare": return [TESTS[node.test], of("a"), of("b"), 0];
        case "mix": return [MIX, of("a"), of("b"), of("t")];
        case "curve": return [CALL, of("x"), of("x"), call(CURVES[node.curve])];
        case "wave": return [CALL, of("x"), of("x"), call((x) => (Number.isFinite(x) ? SHAPES[node.shape](x - Math.floor(x)) : 0.5))];
        case "math": return node.fn === "sqrt" ? [SQRT, of("a"), 0, 0] : [CALL, of("a"), of("b"), call(MATHS[node.fn])];
      }
    })();
    const reads = Object.keys(sources).map(of);
    const goes = reads.some((k) => varies.has(k));
    if (goes) varies.add(fields + to);
    (!goes ? once : asked.has(fields + to) ? first : each).push(row[0]!, fields + to, row[1]!, row[2]!, row[3]!);
  }
  const output = slot(among.output);
  const only = among.only === undefined ? -1 : slot(among.only);
  const place = among.at === undefined ? -1 : slot(among.at);
  const values = new Float64Array(at + outers.length + 1);
  const work = (rows: Int32Array): void => {
    for (let k = 0; k < rows.length; k += 5) {
      const a = values[rows[k + 2]!]!;
      let is = 0;
      switch (rows[k]!) {
        case ADD: is = a + values[rows[k + 3]!]!; break;
        case MULTIPLY: is = a * values[rows[k + 3]!]!; break;
        case DIVIDE: {
          const by = values[rows[k + 3]!]!;
          is = by === 0 ? 0 : a / by;
          break;
        }
        case CLAMP: is = Math.min(values[rows[k + 4]!]!, Math.max(values[rows[k + 3]!]!, a)); break;
        case OVER: is = a > values[rows[k + 3]!]! ? 1 : 0; break;
        case LEAST: is = a >= values[rows[k + 3]!]! ? 1 : 0; break;
        case UNDER: is = a < values[rows[k + 3]!]! ? 1 : 0; break;
        case MOST: is = a <= values[rows[k + 3]!]! ? 1 : 0; break;
        case SAME: is = a === values[rows[k + 3]!]! ? 1 : 0; break;
        case OTHER: is = a !== values[rows[k + 3]!]! ? 1 : 0; break;
        case MIX: {
          const t = values[rows[k + 4]!]!;
          is = a * (1 - t) + values[rows[k + 3]!]! * t;
          break;
        }
        case SQRT: is = Math.sqrt(Math.max(0, a)); break;
        case CONSTANT: is = calls[rows[k + 2]!]!(0, 0); break;
        default: is = calls[rows[k + 4]!]!(a, values[rows[k + 3]!]!);
      }
      values[rows[k + 1]!] = is;
    }
  };
  const [before, asking, during] = [Int32Array.from(once), Int32Array.from(first), Int32Array.from(each)];
  return {
    outers, values, at,
    run(count, give) {
      if (count === 0) return 0;
      const one = place < 0 ? 0 : Math.floor(values[place]! + 0.5);
      if (!(one >= 0 && one < count)) return 0;
      work(before);
      let [so, many] = [0, 0];
      for (let k = one, end = place < 0 ? count : one + 1; k < end; k++) {
        give(k, values);
        if (only >= 0) {
          work(asking);
          if (values[only]! === 0) continue;
        }
        work(during);
        so = folded(among.fold, so, values[output]!, many++);
      }
      return so;
    },
  };
}
