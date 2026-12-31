// A patch with every kind of node, a group, an envelope, a transition and
// every blend: for holding faster engines to the reference (compiled.test.ts,
// lanes.test.ts). `k` is one constant's value, so copies can differ.

import type { Patch } from "../src/core/index.ts";

export function everyNode(k = 2): Patch {
  return {
    properties: {
      level: { rest: 0.2, range: { min: 0, max: 1 }, maxRate: 3 },
      size: { rest: 1 },
      tint: { rest: 0.5 },
    },
    nodes: {
      k: { op: "constant", value: k },
      near: { op: "among", self: 1, others: [{ x: "press", w: "k" }, { x: 0, w: 0 }, { x: "sum", w: 0.5 }], nodes: { off: { op: "add", a: "@x", b: "product" }, far: { op: "math", fn: "sqrt", a: "off" }, pull: { op: "multiply", a: "far", b: "@w" } }, output: "pull" },
      nearest: { op: "among", others: [{ x: "press" }, { x: 0.4 }, { x: "sum" }], nodes: { off: { op: "add", a: "@x", b: "k" }, some: { op: "compare", a: "@x", test: ">", b: 0.3 }, mixed: { op: "mix", a: "off", b: "product", t: 0.3 }, wavy: { op: "wave", x: "mixed", shape: "sine" } }, output: "wavy", only: "some", fold: "least" },
      kth: { op: "among", at: "k", others: [{ x: "press" }, { x: 0.4 }, { x: "sum" }], nodes: { off: { op: "add", a: "@x", b: "product" } }, output: "off" },
      sum: { op: "add", a: "press", b: "k" },
      product: { op: "multiply", a: "sum", b: 0.5 },
      ratio: { op: "divide", a: "product", b: "press" },
      within: { op: "clamp", x: "ratio", min: -1, max: "k" },
      gt: { op: "compare", a: "press", test: ">", b: 0.5 },
      ge: { op: "compare", a: "press", test: ">=", b: 0.5 },
      lt: { op: "compare", a: "press", test: "<", b: 0.5 },
      le: { op: "compare", a: "press", test: "<=", b: 0.5 },
      eq: { op: "compare", a: "press", test: "==", b: 1 },
      ne: { op: "compare", a: "press", test: "!=", b: 0 },
      eased: { op: "curve", x: "within", curve: "elasticOut" },
      blend: { op: "mix", a: "eased", b: "within", t: "press" },
      sine: { op: "math", fn: "sin", a: "far" },
      root: { op: "math", fn: "sqrt", a: "far" },
      raised: { op: "math", fn: "pow", a: "sine", b: 2 },
      facing: { op: "math", fn: "atan2", a: "sine", b: "far" },
      whole: { op: "math", fn: "floor", a: "far" },
      scattered: { op: "math", fn: "hash", a: "far" },
      osc: { op: "wave", x: "far", shape: "triangle" },
      far: { op: "divide", a: 1, b: "press" },
      since: { op: "age", reset: "gt", limit: 2 },
      forever: { op: "age", reset: "eq" },
      held: { op: "latch", value: "since", when: "lt", initial: 0.3 },
      last: { op: "previous", x: "blend", initial: 0.1 },
      echo: { op: "previous", x: "mood=on" },
      late: { op: "delay", x: "blend", seconds: 0.3 },
      taps: { op: "history", when: "gt", size: 3 },
      happened: { op: "log", keeps: ["x", "by"], size: 5, lasts: 0.4, from: [{ when: "gt", gives: { x: "sum", by: 0 } }, { when: "echoed", gives: { x: "k", by: "far" } }] },
      // Read by what makes the next thing happen: a loop, through the log.
      heard: { op: "among", others: [], log: "happened", nodes: { due: { op: "compare", a: "@ago", test: ">", b: 0.1 }, pull: { op: "multiply", a: "@x", b: "k" } }, output: "pull", only: "due" },
      echoed: { op: "compare", a: "heard", test: ">", b: 6 },
      latest: { op: "recall", from: "taps", index: 0, limit: 4 },
      older: { op: "recall", from: "taps", index: 2 },
      mood: {
        op: "group",
        start: "off",
        phases: {
          off: { output: 0 },
          rise: { nodes: { t: { op: "divide", a: "@age", b: 0.2 }, up: { op: "mix", a: "@from", b: "press", t: "t" } }, output: "up", duration: 0.2 },
          on: { nodes: { w: { op: "wave", x: "@age", shape: "sine" }, f: { op: "multiply", a: "w", b: "echo" } }, output: "f" },
          fall: { nodes: { t: { op: "divide", a: "@age", b: 0.3 }, down: { op: "mix", a: "@from", b: 0, t: "t" } }, output: "down", duration: 0.3 },
        },
        switches: [
          { from: ["off", "fall"], when: "gt", to: "rise" },
          { from: "rise", when: "done", to: "on" },
          { from: ["rise", "on"], when: "lt", to: "fall" },
          { from: "fall", when: "done", to: "off" },
        ],
      },
    },
    links: [
      { from: "mood", to: "level", scale: 1, envelope: { attack: { duration: 0.05, curve: "linear" }, decay: { duration: 0.1, curve: "easeOut" }, sustain: 0.6, release: { duration: 0.2, curve: "easeIn" } } },
      { from: "osc", to: "size", scale: 1, blend: "multiply", transition: { duration: 0.1, curve: "easeOut" } },
      { from: "held", to: "tint", scale: 1, blend: "mix", toward: 1 },
      { from: "latest", to: "tint", scale: 0.1 },
    ],
  };
}
