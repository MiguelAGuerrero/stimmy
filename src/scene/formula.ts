// What a formula is written as: arithmetic as text ("radius * cos(t * tau)"), parsed into
// plain data and worked out against named numbers (docs/components-plan.md). It may call the library's
// motions too, those with a memory of their own: "40 + 45 * swell(hold, build: 2)" (src/scene/motions.ts).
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

import { hash } from "../core/index.ts";

/** A formula, parsed: plain data. */
export type Expr =
  | { readonly num: number }
  | { readonly name: string }
  | { readonly neg: Expr }
  | { readonly not: Expr }
  | { readonly op: "+" | "-" | "*" | "/" | "%" | "^" | Comparison | "and" | "or"; readonly a: Expr; readonly b: Expr }
  | { readonly call: string; readonly args: readonly Expr[] }
  | MotionCall;

/**
 * A call to one of the library's motions, which remembers: what plays it, then its settings by name, and which of
 * its outputs is read if not the first ("drives(hold, drag: 1).speed").
 */
export interface MotionCall {
  readonly motion: string;
  readonly args: readonly Expr[];
  readonly named: Readonly<Record<string, Expr>>;
  readonly out?: string;
}

/** What a person does, by the words it is read by: `pulse` of one of these is the motion, of anything else the square wave. */
export const EVENTS = ["tap", "hold", "drag", "near"] as const;

/** A comparison: 1 when it holds, 0 when not. */
export type Comparison = "<" | "<=" | ">" | ">=" | "==" | "!=";

/** A formula as written: a number, or text to parse. */
export type Formula = number | string;

export { hash };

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
  tri: { arity: 1, fn: (x) => 1 - Math.abs(2 * fract(x) - 1), about: "a triangle over turns: 0 at 0, straight up to 1 at a half, straight back to 0 at 1" },
  saw: { arity: 1, fn: fract, about: "a saw over turns: from 0 up to 1, then at once back to 0" },
  pulse: { arity: 1, fn: (x) => (fract(x) < 0.5 ? 1 : 0), about: "on and off over turns: 1 for the first half of each, 0 for the second" },
  step: { arity: 2, fn: (edge, x) => (x < edge ? 0 : 1), about: "step(edge, x): 0 below the edge, 1 from it" },
  pick: { arity: 9, fn: (n, ...of) => of[Math.round(n) - 1] ?? 0, about: "pick(n, a, b, c, d, e, f, g, h): the first of eight at n = 1, the second at 2 ..." },
  hash: { arity: 1, fn: hash, about: "a scatter of its argument into 0 up to 1, always the same for the same argument" },
  thrown: { arity: 1, fn: (x) => x, about: "in an emitter: as it was when this copy was thrown, kept for its life" },
  deg: { arity: 1, fn: (x) => (x * 180) / Math.PI, about: "radians as degrees" },
  rad: { arity: 1, fn: (x) => (x * Math.PI) / 180, about: "degrees as radians" },
  // Nothing has been sent at rest: what they come to as the scene runs is src/scene/sent.ts's.
  sum: { arity: 1, fn: () => 0, about: "worked out for each thing sent, and added up: sum(sent.strength * arrives(220))" },
  most: { arity: 1, fn: () => 0, about: "worked out for each thing sent: the most it comes to, 0 where nothing was" },
  least: { arity: 1, fn: () => 0, about: "worked out for each thing sent: the least it comes to, 0 where nothing was" },
  arrives: { arity: 1, fn: () => 0, about: "inside sum, most or least: 1 on the one step in which what was sent gets here, going so many pixels a second" },
};

/** The functions worked out for each thing sent (src/scene/sent.ts), what is in their parentheses read once for each. */
export const OVER_SENT = ["sum", "most", "least"] as const;
export type OverSent = (typeof OVER_SENT)[number];
const isOver = (name: string): name is OverSent => (OVER_SENT as readonly string[]).includes(name);
/** What a formula reads of each, inside one of those: how long ago it was sent and how strongly, how far off and which way, and whether this very shape, or one of its group, sent it. */
export const SENT = { "sent.ago": 0, "sent.strength": 0, "sent.far": 0, "sent.dx": 0, "sent.dy": 0, "sent.mine": 0, "sent.kin": 0 } as const;
export type SentWord = keyof typeof SENT;
export const SENT_WORDS = Object.keys(SENT) as SentWord[];
/** Whether a formula reads what was sent. */
export const readsSent = (formula: Formula): boolean => {
  const reads = (e: Expr): boolean => ("call" in e && isOver(e.call)) || partsOf(e).some(reads);
  return typeof formula === "string" && reads(parseFormula(formula));
};

/** Names every formula may read. */
export const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
  // The golden angle, in degrees: seeds turned by it never line up.
  golden: 180 * (3 - Math.sqrt(5)),
};

/** A function of one's own: what it takes by name, and a formula of those (and of whatever is known where it is called). */
export interface OwnFunction {
  readonly params: readonly string[];
  readonly body: string;
}
export type OwnFunctions = Readonly<Record<string, OwnFunction>>;

/** A function as it is written, `gap(r) = 2 * r * tan(pi / count)`, read into its name and what it is; throws, saying why, if it cannot be. */
export function readFunction(text: string): { readonly name: string; readonly fn: OwnFunction } {
  const [, name, params, body] = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*=\s*([\s\S]+)$/.exec(text) ?? [];
  if (name === undefined || body === undefined) throw new Error("a function is written name(x) = formula");
  if (Object.hasOwn(FUNCTIONS, name) || Object.hasOwn(CONSTANTS, name)) throw new Error(`"${name}" is already a name`);
  const taken = params!.split(",").map((one) => one.trim()).filter((one) => one !== "");
  for (const one of taken) if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(one)) throw new Error(`"${one}" cannot name what it takes`);
  if (new Set(taken).size !== taken.length) throw new Error("it takes the same name twice");
  return { name, fn: { params: taken, body: body.trim() } };
}
export const writtenFunction = (name: string, fn: OwnFunction): string => `${name}(${fn.params.join(", ")}) = ${fn.body}`;

/**
 * A formula with its calls to functions of one's own written out: each call
 * becomes the function's formula, in parentheses, with what it takes put in
 * place of the names it takes them by. So what reads the result needs to know
 * nothing of them, and a function may read whatever is known where it is
 * called (`count`, another value). One that calls itself, however far round,
 * is refused.
 */
export function withOwn(text: string, own: OwnFunctions | undefined, calling: readonly string[] = []): string {
  if (own === undefined || Object.keys(own).length === 0) return text;
  let out = "";
  let at = 0;
  const name = /[A-Za-z_@][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g;
  for (let found = name.exec(text); found !== null; found = name.exec(text)) {
    const open = /^\s*\(/.exec(text.slice(found.index + found[0].length));
    if (open === null || !Object.hasOwn(own, found[0])) continue;
    const fn = own[found[0]]!;
    if (calling.includes(found[0])) throw new Error(`the function "${found[0]}" calls itself`);
    // What it is given, split where its own commas are.
    const from = found.index + found[0].length + open[0].length;
    const args: string[] = [];
    let [depth, start, k] = [1, from, from];
    for (; k < text.length && depth > 0; k++) {
      const ch = text[k]!;
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 1) {
        args.push(text.slice(start, k));
        start = k + 1;
      }
    }
    if (depth > 0) throw new Error(`the formula "${text}" cannot be read: a call to "${found[0]}" is not closed`);
    const last = text.slice(start, k - 1);
    if (args.length > 0 || last.trim() !== "") args.push(last);
    if (args.length !== fn.params.length) throw new Error(`"${found[0]}" takes ${fn.params.length} argument${fn.params.length === 1 ? "" : "s"}, not ${args.length}`);
    const given = args.map((arg) => withOwn(arg, own, calling));
    const body = withOwn(fn.body, own, [...calling, found[0]]).replace(/[A-Za-z_@][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*(?!\s*:)\b/g, (word) => {
      const which = fn.params.indexOf(word);
      return which < 0 ? word : `(${given[which]})`;
    });
    out += `${text.slice(at, found.index)}(${body})`;
    at = name.lastIndex = k;
  }
  return out + text.slice(at);
}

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
  /** Inside a sum, a most or a least of what was sent. */
  private over = false;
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
        const args: Expr[] = [];
        const named: Record<string, Expr> = {};
        const within = this.over;
        if (isOver(name[0])) {
          if (within) this.fail(`"${name[0]}" cannot be inside another`);
          this.over = true;
        } else if (name[0] === "arrives" && !within) this.fail('"arrives" is asked of each thing sent: inside sum, most or least');
        if (!this.eat(")")) {
          do {
            this.space();
            const key = /^([A-Za-z_][A-Za-z0-9_]*)\s*:/.exec(this.text.slice(this.at));
            if (key !== null) this.at += key[0].length;
            const value = this.either();
            if (key !== null) named[key[1]!] = value;
            else args.push(value);
          } while (this.eat(","));
          if (!this.eat(")")) this.fail(`a call to "${name[0]}" is not closed`);
        }
        this.over = within;
        const out = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(this.text.slice(this.at));
        const fn = Object.hasOwn(FUNCTIONS, name[0]) ? FUNCTIONS[name[0]] : undefined;
        // Whether the library has it is known where it is worked out.
        if (fn === undefined || out !== null || Object.keys(named).length > 0 || (name[0] === "pulse" && args.some(playsIt))) {
          if (out !== null) this.at += out[0].length;
          return { motion: name[0], args, named, ...(out === null ? {} : { out: out[1]! }) };
        }
        if (args.length !== fn.arity) this.fail(`"${name[0]}" takes ${fn.arity} argument${fn.arity === 1 ? "" : "s"}, not ${args.length}`);
        return { call: name[0], args };
      }
      if (Object.hasOwn(SENT, name[0]) && !this.over) this.fail(`"${name[0]}" is of each thing sent: inside sum, most or least`);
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

/** The parts a part of a formula is made of. */
export const partsOf = (e: Expr): readonly Expr[] => ("neg" in e ? [e.neg] : "not" in e ? [e.not] : "op" in e ? [e.a, e.b] : "call" in e ? e.args : "motion" in e ? [...e.args, ...Object.values(e.named)] : []);
/** Whether what is given reads something a person does. */
const playsIt = (e: Expr): boolean => ("name" in e ? (EVENTS as readonly string[]).includes(e.name) : partsOf(e).some(playsIt));

/** Every name a formula reads, besides the constants. */
export function namesIn(formula: Formula): string[] {
  if (typeof formula === "number") return [];
  const out = new Set<string>();
  const walk = (e: Expr): void => {
    if ("name" in e) {
      if (!Object.hasOwn(CONSTANTS, e.name) && !Object.hasOwn(SENT, e.name)) out.add(e.name);
    } else partsOf(e).forEach(walk);
  };
  walk(parseFormula(formula));
  return [...out];
}

/** A formula with some of the names it reads written as their numbers, or as the formulas they are, the rest as they were. */
export function withNumbers(text: string, numbers: Readonly<Record<string, Formula>>): string {
  return text.replace(/(?<![\w.@])[A-Za-z_]\w*(?![\w.]|\s*[(:])/g, (name) => {
    if (!Object.hasOwn(numbers, name)) return name;
    const given = numbers[name]!;
    if (typeof given === "string") return `(${given})`;
    const value = +given.toFixed(4);
    return value < 0 ? `(${value})` : String(value);
  });
}

/** The library's motions a formula calls, by the words it calls them by. */
export function motionsIn(formula: Formula): string[] {
  if (typeof formula === "number") return [];
  const out = new Set<string>();
  const walk = (e: Expr): void => {
    if ("motion" in e) out.add(e.motion);
    partsOf(e).forEach(walk);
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
  if ("motion" in e) {
    // At rest a motion adds nothing; what it is given must still be known. Whether there is one of the name is asked where it is played.
    for (const arg of e.args) walk(arg, scope, text, functions);
    return 0;
  }
  // Nothing sent yet: what it would read must still be known.
  if (isOver(e.call)) scope = { ...scope, ...SENT };
  return functions[e.call]!.fn(...e.args.map((arg) => walk(arg, scope, text, functions)));
}
