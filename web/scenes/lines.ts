// A scene's own arithmetic, written as lines of formulas rather than node by
// node: "petals": "clamp(was(petals) + gain - loss, 0, 32)". Each line becomes
// a node of its name, and what it is worked out from nodes of names of their
// own, all of them primitives the core has already: a stand-in, as the rest of
// build.ts is, for formulas an entity's nodes cannot be written in yet
// (docs/rhythm-game.md).
//
// Besides a formula's own words, a line may call what remembers:
//
//   was(x, first)          x, a name, as it was a step ago
//   keep(x, when, first)   x as it was the last step `when` was not 0
//   since(when)            seconds since `when` was last not 0, 100 at most
//   unless(x)              1 where x is 0, else 0: a "not" to multiply by
//
// and sin, cos, sqrt and hash, as a formula does.

import { parseFormula, type Expr, type NodeDefinition } from "../../src/scene/index.ts";

type From = string | number;
const LONG = 100;

/** Nodes from `lines`, each a formula of the others, of inputs, and of what `reads` calls by a word (a state). */
export function written(lines: Readonly<Record<string, string>>, reads: Readonly<Record<string, string>> = {}): Record<string, NodeDefinition> {
  const nodes: Record<string, NodeDefinition> = {};
  for (const [name, line] of Object.entries(lines)) {
    let parts = 0;
    const node = (definition: NodeDefinition): string => {
      const id = `${name} part ${++parts}`;
      nodes[id] = definition;
      return id;
    };
    const both = (op: "add" | "multiply" | "divide", a: From, b: From) => node({ op, a, b });
    const less = (a: From, b: From) => both("add", a, typeof b === "number" ? -b : both("multiply", b, -1));
    const truth = (a: From) => node({ op: "compare", a, test: "!=", b: 0 });
    const floor = (a: From) => node({ op: "math", fn: "floor", a });
    const most = Number.MAX_VALUE;
    const calls: Readonly<Record<string, (...of: From[]) => From>> = {
      floor,
      sin: (a) => node({ op: "math", fn: "sin", a }),
      cos: (a) => node({ op: "math", fn: "cos", a }),
      sqrt: (a) => node({ op: "math", fn: "sqrt", a }),
      hash: (a) => node({ op: "math", fn: "hash", a }),
      round: (x) => floor(both("add", x, 0.5)),
      min: (a, b) => node({ op: "clamp", x: a, min: -most, max: b }),
      max: (a, b) => node({ op: "clamp", x: a, min: b, max: most }),
      abs: (x) => node({ op: "clamp", x, min: both("multiply", x, -1), max: most }),
      clamp: (x, min, max) => node({ op: "clamp", x, min, max }),
      mix: (a, b, t) => node({ op: "mix", a, b, t }),
      unless: (x) => node({ op: "compare", a: x, test: "==", b: 0 }),
      was: (x, initial = 0) => node({ op: "previous", x, initial: Number(initial) }),
      keep: (value, when, initial = 0) => node({ op: "latch", value, when, initial: Number(initial) }),
      since: (reset) => node({ op: "age", reset, limit: LONG }),
    };
    const walk = (e: Expr): From => {
      if ("num" in e) return e.num;
      if ("name" in e) return Object.hasOwn(reads, e.name) ? reads[e.name]! : e.name;
      if ("neg" in e) return "num" in e.neg ? -e.neg.num : both("multiply", walk(e.neg), -1);
      if ("not" in e) return node({ op: "compare", a: walk(e.not), test: "==", b: 0 });
      if ("op" in e) {
        const [a, b] = [walk(e.a), walk(e.b)];
        switch (e.op) {
          case "+": return both("add", a, b);
          case "-": return less(a, b);
          case "*": return both("multiply", a, b);
          case "/": return both("divide", a, b);
          case "%": return less(a, both("multiply", floor(both("divide", a, b)), b));
          case "^": return node({ op: "math", fn: "pow", a, b });
          case "and": return both("multiply", truth(a), truth(b));
          case "or": return truth(both("add", truth(a), truth(b)));
          default: return node({ op: "compare", a, test: e.op, b });
        }
      }
      const word = "motion" in e ? e.motion : e.call;
      const call = calls[word];
      if (call === undefined) throw new Error(`"${name}" calls "${word}", which a line cannot`);
      return call(...e.args.map(walk));
    };
    const from = walk(parseFormula(line));
    // The last of its parts is the line itself.
    const last = `${name} part ${parts}`;
    if (from === last && parts > 0) {
      nodes[name] = nodes[last]!;
      delete nodes[last];
    } else nodes[name] = { op: "add", a: from, b: 0 };
  }
  return nodes;
}
