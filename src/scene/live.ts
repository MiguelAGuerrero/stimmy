// Values that may move (docs/path-plan.md, stage 2). What an arrangement works
// out for a copy is a number, worked out once, unless something it reads is
// driven while the scene runs: a layout's radius a hum moves. Then it is a
// `Live`: a node of the patch, and the number it is at rest. The same formulas
// give either: `workOut` gives a number where everything read is still, and
// writes primitive nodes only for the part that moves, shared by every copy
// that works out the same thing.

import { MATHS, type Node, type Ref } from "../core/index.ts";
import { CONSTANTS, evaluate, FUNCTIONS, motionsIn, namesIn, parseFormula, readsSent, type Expr, type Formula, type OverSent, type Scope } from "./formula.ts";

/** A value that moves: the node (or property) that gives it, and what it is at rest. */
export interface Live {
  readonly ref: string;
  readonly at: number;
  /** Of a rule each of many has: theirs, first to last, read one at a time. */
  readonly each?: readonly string[];
}
export type Val = number | Live;
export type Vals = Readonly<Record<string, Val>>;

export const isLive = (v: Val | undefined): v is Live => typeof v === "object";
/** What a value is at rest. */
export const atRest = (v: Val): number => (typeof v === "number" ? v : v.at);
export const restsOf = (vals: Vals): Scope => {
  const out: Record<string, number> = {};
  for (const key in vals) out[key] = atRest(vals[key]!);
  return out;
};
const refOf = (v: Val): Ref => (typeof v === "number" ? v : v.ref);

/** Writes a node, once for each thing worked out, and gives its name; under `id` if given. */
export type Emit = (node: Node, id?: string) => string;

/** A call to one of the library's motions, what it is given worked out. */
export interface Called {
  readonly word: string;
  readonly args: readonly Val[];
  /** Its settings: a number, or a name where one is chosen by name (a curve). */
  readonly named: Readonly<Record<string, Val | string>>;
  readonly out?: string;
  /** Which copy calls it, if one of several. */
  readonly copy?: number;
}
export type Play = (called: Called) => Live;

const MOST = Number.MAX_VALUE;

/** Arithmetic on values: numbers stay numbers; anything that reads a live one is a node. */
export class Sums {
  private readonly emit: Emit;
  /** Plays one of the library's motions where a formula calls it (src/scene/motions.ts); none where nothing moves. */
  play?: Play;
  /** Works something out for each thing sent (src/scene/sent.ts), the numbers it is in told; none where nothing moves. */
  forSent?: (how: OverSent, of: (scope: Vals, sums: Sums) => Val, scope: Vals) => Val;
  /** Inside one: whether what was sent gets here now, going this fast. */
  arrives?: (speed: Val) => Val;
  constructor(emit: Emit) {
    this.emit = emit;
  }
  private node(node: Node, at: number): Live {
    return { ref: this.emit(node), at };
  }
  add(a: Val, b: Val): Val {
    if (!isLive(a) && !isLive(b)) return a + b;
    if (a === 0) return b;
    if (b === 0) return a;
    return this.node({ op: "add", a: refOf(a), b: refOf(b) }, atRest(a) + atRest(b));
  }
  multiply(a: Val, b: Val): Val {
    if (!isLive(a) && !isLive(b)) return a * b;
    if (a === 0 || b === 0) return 0;
    if (a === 1) return b;
    if (b === 1) return a;
    return this.node({ op: "multiply", a: refOf(a), b: refOf(b) }, atRest(a) * atRest(b));
  }
  subtract(a: Val, b: Val): Val {
    return this.add(a, this.multiply(b, -1));
  }
  divide(a: Val, b: Val): Val {
    if (!isLive(b)) return isLive(a) ? this.multiply(a, 1 / b) : a / b;
    return this.node({ op: "divide", a: refOf(a), b: refOf(b) }, atRest(b) === 0 ? 0 : atRest(a) / atRest(b));
  }
  /** `a` at t = 0, `b` at t = 1. */
  mix(a: Val, b: Val, t: Val): Val {
    if (!isLive(a) && !isLive(b) && !isLive(t)) return a + (b - a) * t;
    if (t === 0) return a;
    if (t === 1) return b;
    return this.node({ op: "mix", a: refOf(a), b: refOf(b), t: refOf(t) }, atRest(a) + (atRest(b) - atRest(a)) * atRest(t));
  }
  clamp(x: Val, min: Val, max: Val): Val {
    const at = Math.min(atRest(max), Math.max(atRest(min), atRest(x)));
    if (!isLive(x) && !isLive(min) && !isLive(max)) return at;
    return this.node({ op: "clamp", x: refOf(x), min: refOf(min), max: refOf(max) }, at);
  }
  compare(a: Val, test: "<" | "<=" | ">" | ">=" | "==" | "!=", b: Val): Val {
    const [p, q] = [atRest(a), atRest(b)];
    const same = Math.abs(p - q) <= 1e-6 * Math.max(1, Math.abs(p), Math.abs(q));
    const at = (test === "<" ? p < q : test === "<=" ? p <= q : test === ">" ? p > q : test === ">=" ? p >= q : test === "==" ? same : !same) ? 1 : 0;
    if (!isLive(a) && !isLive(b)) return at;
    if (test === "==" || test === "!=") {
      // Equal to within a millionth, as a formula's is.
      const off = this.subtract(a, b);
      const near = this.maths("floor", this.multiply(this.max(off, this.multiply(off, -1)), 1e6));
      return isLive(near) ? this.node({ op: "compare", a: near.ref, test: test === "==" ? "<=" : ">", b: 0 }, at) : at;
    }
    return this.node({ op: "compare", a: refOf(a), test, b: refOf(b) }, at);
  }
  /** 1 where `a` is not 0. */
  truth(a: Val): Val {
    if (!isLive(a)) return a !== 0 ? 1 : 0;
    return this.node({ op: "compare", a: a.ref, test: "!=", b: 0 }, a.at !== 0 ? 1 : 0);
  }
  max(a: Val, b: Val): Val {
    return !isLive(a) && !isLive(b) ? Math.max(a, b) : this.clamp(a, b, MOST);
  }
  min(a: Val, b: Val): Val {
    return !isLive(a) && !isLive(b) ? Math.min(a, b) : this.clamp(a, -MOST, b);
  }
  maths(fn: keyof typeof MATHS, a: Val, b: Val = 0): Val {
    const at = MATHS[fn](atRest(a), atRest(b));
    if (!isLive(a) && !isLive(b)) return at;
    return this.node({ op: "math", fn, a: refOf(a), ...(b === 0 ? {} : { b: refOf(b) }) }, at);
  }
  /** `x` as it was the last time `when` was not 0. */
  keep(x: Live, when: Live): Live {
    return this.node({ op: "latch", value: x.ref, when: when.ref, initial: x.at }, x.at);
  }
  /** What is left of `a` after whole `b`s: 0 or more, below `b`. */
  remainder(a: Val, b: Val): Val {
    if (!isLive(a) && !isLive(b)) return ((a % b) + b) % b;
    return this.subtract(a, this.multiply(this.maths("floor", this.divide(a, b)), b));
  }
  /** What `rate` a second adds up to: each step, its value times the step's length more. */
  over(rate: Live): Live {
    const step = this.emit({ op: "age", reset: 1 });
    const by = this.emit({ op: "multiply", a: rate.ref, b: step });
    // A sum reads itself a step ago, so it is written under a name known beforehand.
    const sum = `${by}.sum`;
    return { ref: this.emit({ op: "add", a: by, b: this.emit({ op: "previous", x: sum }) }, sum), at: 0 };
  }
}

/** A formula's value in `scope`: a number when all it reads is still, else live. */
export function workOut(formula: Formula, scope: Vals, sums: Sums, functions: Readonly<Record<string, { readonly fn: (...a: number[]) => number }>> = FUNCTIONS): Val {
  if (typeof formula === "number") return formula;
  const moves = (sums.play !== undefined && playedIn(formula)) || (sums.forSent !== undefined && overIn(formula));
  if (!moves && !readsOf(formula).some((name) => isLive(Object.hasOwn(scope, name) ? scope[name] : undefined))) return evaluate(formula, scope as Scope, functions);
  // At rest it must be a number, as any formula must.
  const at = evaluate(formula, readAtRest(formula, scope), functions);
  const value = walk(parseFormula(formula), scope, sums);
  return isLive(value) ? { ref: value.ref, at } : at;
}

/** What `formula` reads, at rest: no more of `scope` than that, which for every formula of every copy is most of the work. All of it where something is missing, so the refusal says what there is. */
function readAtRest(formula: string, scope: Vals): Scope {
  if (overIn(formula)) return restsOf(scope);
  const out: Record<string, number> = {};
  for (const name of readsOf(formula)) {
    if (!Object.hasOwn(scope, name)) return restsOf(scope);
    out[name] = atRest(scope[name]!);
  }
  // One named as a constant is hides it.
  for (const name in CONSTANTS) if (Object.hasOwn(scope, name)) out[name] = atRest(scope[name]!);
  return out;
}

const reads = new Map<string, readonly string[]>();
function readsOf(formula: string): readonly string[] {
  let names = reads.get(formula);
  if (names === undefined) reads.set(formula, (names = namesIn(formula)));
  return names;
}

const plays = new Map<string, boolean>();
function playedIn(formula: string): boolean {
  let is = plays.get(formula);
  if (is === undefined) plays.set(formula, (is = motionsIn(formula).length > 0));
  return is;
}

const overs = new Map<string, boolean>();
function overIn(formula: string): boolean {
  let is = overs.get(formula);
  if (is === undefined) overs.set(formula, (is = readsSent(formula)));
  return is;
}

function walk(e: Expr, scope: Vals, sums: Sums): Val {
  if ("num" in e) return e.num;
  if ("name" in e) {
    const its = scope[e.name];
    if (its !== undefined && isLive(its) && its.each !== undefined) throw new Error(`each has its own ${e.name}: one(${e.name}, i)`);
  }
  if ("name" in e) return Object.hasOwn(scope, e.name) ? scope[e.name]! : CONSTANTS[e.name]!;
  if ("neg" in e) return sums.multiply(walk(e.neg, scope, sums), -1);
  if ("not" in e) return sums.subtract(1, sums.truth(walk(e.not, scope, sums)));
  if ("op" in e) {
    const a = walk(e.a, scope, sums);
    const b = walk(e.b, scope, sums);
    switch (e.op) {
      case "+": return sums.add(a, b);
      case "-": return sums.subtract(a, b);
      case "*": return sums.multiply(a, b);
      case "/": return sums.divide(a, b);
      case "%": return sums.remainder(a, b);
      case "^": return sums.maths("pow", a, b);
      case "and": return sums.multiply(sums.truth(a), sums.truth(b));
      case "or": return sums.truth(sums.add(sums.truth(a), sums.truth(b)));
      default: return sums.compare(a, e.op, b);
    }
  }
  if ("motion" in e && e.motion === "one") {
    const [what, which] = e.args;
    if (what === undefined || which === undefined || !("name" in what)) throw new Error("one takes a rule each of many has, and which of them");
    const [all, k] = [scope[what.name], walk(which, scope, sums)];
    if (all === undefined || !isLive(all) || all.each === undefined) return 0;
    const at = (n: number): Val => (all.each![n] === undefined ? 0 : { ref: all.each![n]!, at: 0 });
    const near = isLive(k) ? sums.maths("floor", sums.add(k, 0.5)) : k;
    return isLive(k) ? all.each.reduce<Val>((sum, _, n) => sums.add(sum, sums.multiply(sums.compare(near, "==", n), at(n))), 0) : at(Math.round(k));
  }
  if ("motion" in e) {
    const copy = scope.index;
    // A hold it is given is the hold itself, not eased as one read by itself is.
    if (scope["hold.played"] !== undefined) scope = { ...scope, hold: scope["hold.played"] };
    const named = Object.fromEntries(Object.entries(e.named).map(([key, value]) => [key, "name" in value && !Object.hasOwn(scope, value.name) && !Object.hasOwn(CONSTANTS, value.name) ? value.name : walk(value, scope, sums)]));
    if (sums.play === undefined) throw new Error(`"${e.motion}" remembers, so it cannot be worked out for each thing sent: it may be given the sum`);
    return sums.play({ word: e.motion, args: e.args.map((arg) => walk(arg, scope, sums)), named, ...(e.out === undefined ? {} : { out: e.out }), ...(typeof copy === "number" ? { copy } : {}) });
  }
  if (e.call === "pick") {
    const n = sums.maths("floor", sums.add(walk(e.args[0]!, scope, sums), 0.5));
    // Which it is held still, that one alone; else each by whether it is the one.
    if (!isLive(n)) return e.args[n] === undefined || n < 1 ? 0 : walk(e.args[n]!, scope, sums);
    return e.args.slice(1).reduce<Val>((sum, arg, k) => sums.add(sum, sums.multiply(sums.compare(n, "==", k + 1), walk(arg, scope, sums))), 0);
  }
  if (e.call === "sum" || e.call === "most" || e.call === "least") return sums.forSent === undefined ? 0 : sums.forSent(e.call, (inside, its) => walk(e.args[0]!, inside, its), scope);
  const [a, b, c] = e.args.map((arg) => walk(arg, scope, sums)) as [Val, Val, Val];
  switch (e.call) {
    case "sin": case "cos": case "sqrt": case "floor": case "hash": return sums.maths(e.call, a);
    case "atan2": case "pow": return sums.maths(e.call, a, b);
    case "tan": return sums.divide(sums.maths("sin", a), sums.maths("cos", a));
    case "abs": return sums.max(a, sums.multiply(a, -1));
    case "min": return sums.min(a, b);
    case "max": return sums.max(a, b);
    case "ceil": return sums.multiply(sums.maths("floor", sums.multiply(a, -1)), -1);
    case "round": return sums.maths("floor", sums.add(a, 0.5));
    case "fract": return sums.subtract(a, sums.maths("floor", a));
    // clamp(x, low, high)
    case "clamp": return sums.clamp(a, b, c);
    case "mix": return sums.mix(a, b, c);
    // 0 at 0, 1 at a half: a cosine, upside down.
    case "wave": return sums.subtract(0.5, sums.multiply(sums.maths("cos", sums.multiply(a, 2 * Math.PI)), 0.5));
    case "step": return sums.compare(b, ">=", a);
    case "saw": return sums.subtract(a, sums.maths("floor", a));
    // 1 − |2 · fract(x) − 1|
    case "tri": {
      const within = sums.subtract(sums.multiply(sums.subtract(a, sums.maths("floor", a)), 2), 1);
      return sums.subtract(1, sums.max(within, sums.multiply(within, -1)));
    }
    case "pulse": return sums.compare(sums.subtract(a, sums.maths("floor", a)), "<", 0.5);
    // Kept from the step its copy was thrown on; where nothing is thrown, as it is.
    case "thrown": {
      const now = scope["throw.now"];
      if (sums.arrives !== undefined) throw new Error('"thrown" remembers, so it cannot be worked out for each thing sent');
      return isLive(a) && isLive(now) ? sums.keep(a, now) : a;
    }
    case "arrives": return sums.arrives!(a);
    case "deg": return sums.multiply(a, 180 / Math.PI);
    case "rad": return sums.multiply(a, Math.PI / 180);
    default: throw new Error(`"${e.call}" cannot be worked out as the scene runs`);
  }
}
