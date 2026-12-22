// Formulas: arithmetic written as text ("radius * cos(t * tau)"), parsed into
// plain data and worked out against named numbers (docs/components-plan.md).
// An arrangement's steps are formulas over a copy's numbers and its knobs;
// everything named in the library is written in them.
//
// The language: numbers; names (letters, digits, "_", and "." inside a name,
// so "parent.t" and "fill.h" are names); + − * / % ^ and parentheses; and
// calls to the functions in FUNCTIONS; comparisons (< <= > >= == !=), each
// 1 when it holds and 0 when not, and "and", "or" and "not", for which 0 is
// false and anything else true (a selector, docs/stack-plan.md). ^ binds
// tightest and to the right; a leading minus binds looser than ^, so −x^2 is
// −(x^2); comparisons bind looser than arithmetic, then not, and, or. Parsing never runs
// the text as code: it is read into a tree (`Expr`), which `evaluate` walks.
// `hash` is the only source of scatter, and it is a pure function of its
// argument, so the same formula always gives the same numbers.

/** A formula, parsed: plain data. */
export type Expr =
  | { readonly num: number }
  | { readonly name: string }
  | { readonly neg: Expr }
  | { readonly not: Expr }
  | { readonly op: "+" | "-" | "*" | "/" | "%" | "^" | Comparison | "and" | "or"; readonly a: Expr; readonly b: Expr }
  | { readonly call: string; readonly args: readonly Expr[] };

/** A comparison: 1 when it holds, 0 when not. */
export type Comparison = "<" | "<=" | ">" | ">=" | "==" | "!=";

/** A formula as written: a number, or text to parse. */
export type Formula = number | string;

/** A deterministic scatter of `x` into 0 up to 1: the same `x` always gives the same number. */
export function hash(x: number): number {
  // Integer mixing (a 32-bit finaliser) of x at a thousandth's resolution.
  let h = Math.imul(Math.round(x * 1000) | 0, 0x9e3779b1) ^ 0x85ebca6b;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fract = (x: number) => x - Math.floor(x);

/** The functions a formula may call, by name, with how many arguments each takes. */
export const FUNCTIONS: Readonly<Record<string, { readonly arity: number; readonly fn: (...a: number[]) => number; readonly about: string }>> = {
  sin: { arity: 1, fn: Math.sin, about: "sine, of radians" },
  cos: { arity: 1, fn: Math.cos, about: "cosine, of radians" },
  tan: { arity: 1, fn: Math.tan, about: "tangent, of radians" },
  atan2: { arity: 2, fn: Math.atan2, about: "the angle of (x, y): atan2(y, x), in radians" },
  sqrt: { arity: 1, fn: (x) => Math.sqrt(Math.max(0, x)), about: "square root (of 0 or more)" },
  abs: { arity: 1, fn: Math.abs, about: "without its sign" },
  pow: { arity: 2, fn: Math.pow, about: "pow(a, b): a to the power b" },
  min: { arity: 2, fn: Math.min, about: "the smaller" },
  max: { arity: 2, fn: Math.max, about: "the larger" },
  floor: { arity: 1, fn: Math.floor, about: "rounded down" },
  ceil: { arity: 1, fn: Math.ceil, about: "rounded up" },
  round: { arity: 1, fn: Math.round, about: "rounded to the nearest whole number" },
  fract: { arity: 1, fn: fract, about: "what is left after the whole number" },
  clamp: { arity: 3, fn: (x, lo, hi) => Math.min(hi, Math.max(lo, x)), about: "clamp(x, low, high)" },
  mix: { arity: 3, fn: (a, b, t) => a + (b - a) * t, about: "mix(a, b, t): from a at t = 0 to b at t = 1" },
  wave: { arity: 1, fn: (x) => 0.5 - 0.5 * Math.cos(x * 2 * Math.PI), about: "a smooth wave over turns: 0 at 0, 1 at a half, 0 at 1" },
  step: { arity: 2, fn: (edge, x) => (x < edge ? 0 : 1), about: "step(edge, x): 0 below the edge, 1 from it" },
  hash: { arity: 1, fn: hash, about: "a scatter of its argument into 0 up to 1, always the same for the same argument" },
  deg: { arity: 1, fn: (x) => (x * 180) / Math.PI, about: "radians as degrees" },
  rad: { arity: 1, fn: (x) => (x * Math.PI) / 180, about: "degrees as radians" },
};

/** Names every formula may read. */
export const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
  // The golden angle, in degrees: seeds turned by it never line up.
  golden: 180 * (3 - Math.sqrt(5)),
};

const parsed = new Map<string, Expr>();

/** A formula's text as a tree. Kept by text, so a formula used by every copy is read once. Throws, naming the formula, if it cannot be read. */
export function parseFormula(text: string): Expr {
  let tree = parsed.get(text);
  if (tree === undefined) {
    tree = new Parser(text).whole();
    parsed.set(text, tree);
  }
  return tree;
}

class Parser {
  private at = 0;
  private readonly text: string;
  constructor(text: string) {
    this.text = text;
  }

  whole(): Expr {
    const tree = this.either();
    this.space();
    if (this.at < this.text.length) this.fail(`"${this.text[this.at]}" where the formula should have ended`);
    return tree;
  }

  private fail(why: string): never {
    throw new Error(`the formula "${this.text}" cannot be read: ${why}`);
  }

  private space(): void {
    while (this.at < this.text.length && /\s/.test(this.text[this.at]!)) this.at++;
  }

  private eat(ch: string): boolean {
    this.space();
    if (this.text[this.at] === ch) {
      this.at++;
      return true;
    }
    return false;
  }

  /** A word ("and", "or", "not") as a whole word, not the start of a name. */
  private word(w: string): boolean {
    this.space();
    if (this.text.startsWith(w, this.at) && !/[A-Za-z0-9_.]/.test(this.text[this.at + w.length] ?? "")) {
      this.at += w.length;
      return true;
    }
    return false;
  }

  private either(): Expr {
    let a = this.both();
    while (this.word("or")) a = { op: "or", a, b: this.both() };
    return a;
  }

  private both(): Expr {
    let a = this.negation();
    while (this.word("and")) a = { op: "and", a, b: this.negation() };
    return a;
  }

  private negation(): Expr {
    if (this.word("not")) return { not: this.negation() };
    return this.comparison();
  }

  private comparison(): Expr {
    const a = this.sum();
    this.space();
    const op = (["<=", ">=", "==", "!=", "<", ">"] as const).find((o) => this.text.startsWith(o, this.at));
    if (op === undefined) return a;
    this.at += op.length;
    return { op, a, b: this.sum() };
  }

  private sum(): Expr {
    let a = this.product();
    for (;;) {
      if (this.eat("+")) a = { op: "+", a, b: this.product() };
      else if (this.eat("-")) a = { op: "-", a, b: this.product() };
      else return a;
    }
  }

  private product(): Expr {
    let a = this.unary();
    for (;;) {
      if (this.eat("*")) a = { op: "*", a, b: this.unary() };
      else if (this.eat("/")) a = { op: "/", a, b: this.unary() };
      else if (this.eat("%")) a = { op: "%", a, b: this.unary() };
      else return a;
    }
  }

  private unary(): Expr {
    if (this.eat("-")) return { neg: this.unary() };
    if (this.eat("+")) return this.unary();
    return this.power();
  }

  private power(): Expr {
    const a = this.atom();
    // Right to left: 2^3^2 is 2^(3^2); the exponent may carry its own sign.
    if (this.eat("^")) return { op: "^", a, b: this.unary() };
    return a;
  }

  private atom(): Expr {
    this.space();
    const rest = this.text.slice(this.at);
    const number = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(rest);
    if (number !== null) {
      this.at += number[0].length;
      return { num: Number(number[0]) };
    }
    const name = /^[A-Za-z_@][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(rest);
    if (name !== null) {
      this.at += name[0].length;
      if (this.eat("(")) {
        const fn = FUNCTIONS[name[0]];
        if (fn === undefined || !Object.hasOwn(FUNCTIONS, name[0])) this.fail(`there is no function "${name[0]}"`);
        const args: Expr[] = [];
        if (!this.eat(")")) {
          do args.push(this.either());
          while (this.eat(","));
          if (!this.eat(")")) this.fail(`a call to "${name[0]}" is not closed`);
        }
        if (args.length !== fn.arity) this.fail(`"${name[0]}" takes ${fn.arity} argument${fn.arity === 1 ? "" : "s"}, not ${args.length}`);
        return { call: name[0], args };
      }
      return { name: name[0] };
    }
    if (this.eat("(")) {
      const inner = this.either();
      if (!this.eat(")")) this.fail("a parenthesis is not closed");
      return inner;
    }
    this.fail(this.at >= this.text.length ? "it ends too soon" : `"${this.text[this.at]}" is not expected here`);
  }
}

/** Every name a formula reads, besides the constants. */
export function namesIn(formula: Formula): string[] {
  if (typeof formula === "number") return [];
  const out = new Set<string>();
  const walk = (e: Expr): void => {
    if ("name" in e) {
      if (!Object.hasOwn(CONSTANTS, e.name)) out.add(e.name);
    } else if ("neg" in e) walk(e.neg);
    else if ("not" in e) walk(e.not);
    else if ("op" in e) {
      walk(e.a);
      walk(e.b);
    } else if ("call" in e) e.args.forEach(walk);
  };
  walk(parseFormula(formula));
  return [...out];
}

/** Named numbers a formula reads: its own (`values`), else the constants. */
export type Scope = Readonly<Record<string, number>>;

/**
 * A formula's value, its names read from `scope` (then the constants). A
 * name that is in neither is refused, naming the formula and the names that
 * could have been meant. A result that is not a finite number is refused.
 */
export function evaluate(formula: Formula, scope: Scope, functions: Readonly<Record<string, { readonly fn: (...a: number[]) => number }>> = FUNCTIONS): number {
  if (typeof formula === "number") return formula;
  const value = walk(parseFormula(formula), scope, formula, functions);
  if (!Number.isFinite(value)) throw new Error(`the formula "${formula}" gives ${value}, not a number`);
  return value;
}

function walk(e: Expr, scope: Scope, text: string, functions: Readonly<Record<string, { readonly fn: (...a: number[]) => number }>>): number {
  if ("num" in e) return e.num;
  if ("name" in e) {
    if (Object.hasOwn(scope, e.name)) return scope[e.name]!;
    if (Object.hasOwn(CONSTANTS, e.name)) return CONSTANTS[e.name]!;
    throw new Error(`the formula "${text}" reads "${e.name}", which is not known here (it may read ${Object.keys(scope).join(", ")})`);
  }
  if ("neg" in e) return -walk(e.neg, scope, text, functions);
  if ("not" in e) return walk(e.not, scope, text, functions) === 0 ? 1 : 0;
  if ("op" in e) {
    const a = walk(e.a, scope, text, functions);
    const b = walk(e.b, scope, text, functions);
    switch (e.op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return a / b;
      // Always 0 or more, below b: a whole turn wraps the same way both directions.
      case "%":
        return ((a % b) + b) % b;
      case "^":
        return Math.pow(a, b);
      case "<":
        return a < b ? 1 : 0;
      case "<=":
        return a <= b ? 1 : 0;
      case ">":
        return a > b ? 1 : 0;
      case ">=":
        return a >= b ? 1 : 0;
      // Equal to within a millionth: i / 3 == 2 holds though division rounds.
      case "==":
        return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)) ? 1 : 0;
      case "!=":
        return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)) ? 0 : 1;
      case "and":
        return a !== 0 && b !== 0 ? 1 : 0;
      case "or":
        return a !== 0 || b !== 0 ? 1 : 0;
    }
  }
  return functions[e.call]!.fn(...e.args.map((arg) => walk(arg, scope, text, functions)));
}

/** A formula compiled (`compileFormula`): its value from the numbers in its slots, in the order the slots were named. */
export type Compiled = (slots: ArrayLike<number>) => number;

/**
 * `formula` compiled once into a function of numbered slots, for working it
 * out for many copies (docs/copies-plan.md): each name it reads is looked up
 * once, here, as an index into `slots` (a slot's name wins over a constant's,
 * as in `evaluate`), not by name at every copy. The text is never run as
 * code: the tree becomes nested functions, each doing what `walk` does with
 * that node, in the same order, so the compiled formula gives what
 * `evaluate` gives, to the bit, and refuses what it refuses: a name in
 * neither the slots nor the constants (here, when compiled), and a result
 * that is not a finite number (when run), unless `checked` is false.
 */
export function compileFormula(formula: Formula, slots: readonly string[], functions: Readonly<Record<string, { readonly fn: (...a: number[]) => number }>> = FUNCTIONS, checked = true): Compiled {
  if (typeof formula === "number") return () => formula;
  const index = new Map<string, number>();
  slots.forEach((name, i) => {
    if (!index.has(name)) index.set(name, i);
  });
  const body = build(parseFormula(formula), index, formula, slots, functions);
  // Unchecked, a result that is not a number is given back, for a caller that holds its last good value instead (a table's live cells).
  if (!checked) return body;
  return (v) => {
    const value = body(v);
    if (!Number.isFinite(value)) throw new Error(`the formula "${formula}" gives ${value}, not a number`);
    return value;
  };
}

function build(e: Expr, index: ReadonlyMap<string, number>, text: string, slots: readonly string[], functions: Readonly<Record<string, { readonly fn: (...a: number[]) => number }>>): Compiled {
  const sub = (x: Expr) => build(x, index, text, slots, functions);
  if ("num" in e) {
    const n = e.num;
    return () => n;
  }
  if ("name" in e) {
    const at = index.get(e.name);
    if (at !== undefined) return (v) => v[at]!;
    if (Object.hasOwn(CONSTANTS, e.name)) {
      const n = CONSTANTS[e.name]!;
      return () => n;
    }
    throw new Error(`the formula "${text}" reads "${e.name}", which is not known here (it may read ${slots.join(", ")})`);
  }
  if ("neg" in e) {
    const a = sub(e.neg);
    return (v) => -a(v);
  }
  if ("not" in e) {
    const a = sub(e.not);
    return (v) => (a(v) === 0 ? 1 : 0);
  }
  if ("op" in e) {
    const a = sub(e.a);
    const b = sub(e.b);
    // Both sides are worked out, the left first, as `walk` does (and and or included).
    const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y));
    switch (e.op) {
      case "+":
        return (v) => a(v) + b(v);
      case "-":
        return (v) => a(v) - b(v);
      case "*":
        return (v) => a(v) * b(v);
      case "/":
        return (v) => a(v) / b(v);
      case "%":
        return (v) => {
          const x = a(v);
          const y = b(v);
          return ((x % y) + y) % y;
        };
      case "^":
        return (v) => Math.pow(a(v), b(v));
      case "<":
        return (v) => (a(v) < b(v) ? 1 : 0);
      case "<=":
        return (v) => (a(v) <= b(v) ? 1 : 0);
      case ">":
        return (v) => (a(v) > b(v) ? 1 : 0);
      case ">=":
        return (v) => (a(v) >= b(v) ? 1 : 0);
      case "==":
        return (v) => (near(a(v), b(v)) ? 1 : 0);
      case "!=":
        return (v) => (near(a(v), b(v)) ? 0 : 1);
      case "and":
        return (v) => {
          const x = a(v);
          const y = b(v);
          return x !== 0 && y !== 0 ? 1 : 0;
        };
      case "or":
        return (v) => {
          const x = a(v);
          const y = b(v);
          return x !== 0 || y !== 0 ? 1 : 0;
        };
    }
  }
  const fn = functions[e.call]!.fn;
  const args = e.args.map(sub);
  // The usual arities without spreading an array at every copy.
  if (args.length === 1) {
    const [a] = args as [Compiled];
    return (v) => fn(a(v));
  }
  if (args.length === 2) {
    const [a, b] = args as [Compiled, Compiled];
    return (v) => {
      const x = a(v);
      return fn(x, b(v));
    };
  }
  if (args.length === 3) {
    const [a, b, c] = args as [Compiled, Compiled, Compiled];
    return (v) => {
      const x = a(v);
      const y = b(v);
      return fn(x, y, c(v));
    };
  }
  return (v) => fn(...args.map((arg) => arg(v)));
}
