import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { buildNodes, createScene, stepScene, type NodeDefinition, type Registry } from "../src/scene/index.ts";
import { SCENE } from "../web/scene.ts";
import { LIBRARY, PULSE, RAMP } from "../src/library/index.ts";

/** A patch of these node definitions, built with `registry`. */
function patchOf(nodes: Record<string, NodeDefinition>, registry: Registry = LIBRARY): Patch {
  return { properties: {}, nodes: buildNodes(nodes, registry), links: [] };
}

/** `node`'s value after each step, the input `hit` held as `hits` says (1 or 0) at each step. */
function trace(patch: Patch, node: string, hits: readonly number[], dt: number): number[] {
  const state = createState(patch);
  return hits.map((hit) => {
    step(patch, state, { hit }, dt);
    return state.nodes[node]!.output;
  });
}

/** Taps: held for `length` steps starting at each step in `at`, over `steps` steps. */
function taps(at: readonly number[], length: number, steps: number): number[] {
  return Array.from({ length: steps }, (_, i) => (at.some((s) => i >= s && i < s + length) ? 1 : 0));
}

// The circle's pulse today (web/entities/circle.ts): an envelope with no sustain.
const TODAY: Record<string, NodeDefinition> = {
  hitGate: { preset: "gate", input: "hit" },
  pulse: {
    preset: "adsr",
    trigger: { on: "hitGate.on", off: "hitGate.off" },
    attack: { duration: 0.06, curve: "easeOut" },
    decay: { duration: 0.45, curve: "easeOut" },
    sustain: 0,
    release: { duration: 0.45, curve: "easeOut" },
  },
};

const AS_EXPRESSION: Record<string, NodeDefinition> = {
  hitGate: { preset: "gate", input: "hit" },
  pulse: { expression: "pulse", in: { beat: "hitGate.on" } },
};

test("Pulse, a rise whose done starts a fall, follows the circle's pulse to within one step", () => {
  const dt = 1 / 120;
  // Presses held past the whole pulse (0.51 s). Today's envelope also hears
  // the lift, which restarts its fall (see the next test); Pulse hears only
  // the beat.
  const hits = taps([5, 120, 300], 70, 480);
  const today = trace(patchOf(TODAY), "pulse", hits, dt);
  const mine = trace(patchOf(AS_EXPRESSION), "pulse.amount", hits, dt);
  // The fall starts at the step the rise ends, not part way through it, so it
  // may run up to one step ahead: each value lies between today's at this
  // step and today's one step on.
  let largest = 0;
  for (let i = 0; i < hits.length; i++) {
    const now = today[i]!;
    const next = today[i + 1] ?? now;
    const low = Math.min(now, next) - 1e-9;
    const high = Math.max(now, next) + 1e-9;
    assert.ok(mine[i]! >= low && mine[i]! <= high, `step ${i}: ${mine[i]} is not between ${now} and ${next}`);
    largest = Math.max(largest, Math.abs(mine[i]! - now));
  }
  assert.ok(Math.max(...mine) > 0.99, "it rises all the way");
  assert.ok(largest > 0, "the two are built differently");
});

test("unlike today's envelope, Pulse does not hear the lift: a short tap falls along one curve", () => {
  const dt = 1 / 120;
  const hits = taps([5], 10, 80);
  const today = trace(patchOf(TODAY), "pulse", hits, dt);
  const mine = trace(patchOf(AS_EXPRESSION), "pulse.amount", hits, dt);
  // Lifted mid-fall, today's starts its fall again over 0.45 s, so it lingers
  // a little: about 0.02 higher a third of a second in.
  assert.ok(today[40]! > mine[40]! + 0.01, `today ${today[40]}, Pulse ${mine[40]}`);
});

test("an expression's nodes are placed under its use, nested uses under theirs", () => {
  const nodes = buildNodes(AS_EXPRESSION, LIBRARY);
  for (const id of ["pulse.amount", "pulse.last", "pulse.up.amount", "pulse.up.done", "pulse.down.origin"]) assert.ok(id in nodes, id);
  assert.ok(!("amount" in nodes) && !("up.amount" in nodes));
  // The fall reads the rise under its new name.
  assert.deepEqual(nodes["pulse.down.origin"], { op: "latch", value: "pulse.up.amount", when: "pulse.up.done" });
});

test("knobs: defaults, given values, and the use's own", () => {
  const dt = 1 / 100;
  const hits = taps([0], 2, 100);
  const slow = trace(patchOf({ hitGate: { preset: "gate", input: "hit" }, p: { expression: "pulse", in: { beat: "hitGate.on", height: 0.5 }, knobs: { rise: 0.5 } } }), "p.amount", hits, dt);
  assert.ok(Math.max(...slow) > 0.45 && Math.max(...slow) <= 0.5, "rises to its height");
  assert.ok(slow.indexOf(Math.max(...slow)) >= 48, "takes its rise time to get there");
});

test("a beat mid-rise starts it again from where it is", () => {
  const values = trace(patchOf(AS_EXPRESSION), "pulse.amount", taps([0, 4], 2, 30), 1 / 120);
  for (let i = 1; i < 8; i++) assert.ok(values[i]! >= values[i - 1]!, `step ${i} keeps rising`);
});

test("a ramp on its own: rest, then moving, arrived, and done once", () => {
  const dt = 0.1;
  const patch = patchOf({ go: { op: "compare", a: "hit", test: ">", b: 0 }, r: { expression: "ramp", in: { start: "go", from: 2, to: 4, rest: -1 }, knobs: { duration: 0.4 } } });
  const state = createState(patch);
  const read = (hit: number) => {
    step(patch, state, { hit }, dt);
    return [state.nodes["r.amount"]!.output, state.nodes["r.active"]!.output, state.nodes["r.done"]!.output];
  };
  assert.deepEqual(read(0), [-1, 0, 0]);
  const values = [read(1), read(0), read(0), read(0), read(0)];
  assert.deepEqual(values.map((v) => Math.round(v[0]! * 1e6) / 1e6), [2.5, 3, 3.5, 4, 4]);
  assert.deepEqual(values.map((v) => v[2]), [0, 0, 0, 1, 0]);
});

test("definitions are plain data", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(PULSE)), PULSE);
  assert.deepEqual(JSON.parse(JSON.stringify(RAMP)), RAMP);
});

test("uses are checked: names, knobs, inputs, what an expression may read, and shapes", () => {
  const gate: Record<string, NodeDefinition> = { hitGate: { preset: "gate", input: "hit" } };
  const build = (nodes: Record<string, NodeDefinition>, registry: Registry = LIBRARY) => () => buildNodes({ ...gate, ...nodes }, registry);
  assert.throws(build({ p: { expression: "nope", in: {} } }), /no expression is called "nope"/);
  assert.throws(build({ p: { expression: "pulse", in: { beat: "hitGate.on" }, knobs: { speed: 1 } } }), /no knob "speed"/);
  assert.throws(build({ p: { expression: "pulse", in: { beat: "hitGate.on" }, knobs: { rise: 0 } } }), /outside/);
  assert.throws(build({ p: { expression: "pulse", in: {} } }), /does not say what feeds the input "beat"/);
  assert.throws(build({ p: { expression: "pulse", in: { beat: "hitGate.on", hold: 1 } } }), /no input "hold"/);
  const leaky: Registry = { ...LIBRARY, expressions: { ...LIBRARY.expressions, leaky: { about: "", inputs: {}, outputs: { out: "level" }, nodes: { out: { op: "add", a: "hit", b: 1 } } } } };
  assert.throws(build({ p: { expression: "leaky" } }, leaky), /reads "hit", which is neither/);
  // A level is not a moment: a pulse's amount cannot start a ramp.
  assert.throws(
    build({ p: { expression: "pulse", in: { beat: "hitGate.on" } }, r: { expression: "ramp", in: { start: "p.amount", from: 0 } } }),
    /"p.amount" gives a level, but the input "start" of "r" takes a moment/,
  );
});

test("an input with a default holds it unfed, and moves with what feeds it (model review, point 2)", () => {
  const hitGate = { preset: "gate", input: "hit" } as const;
  const run = (height: string | number | undefined, given: Record<string, number>) => {
    const patch = patchOf({ hitGate, p: { expression: "pulse", in: { beat: "hitGate.on", ...(height === undefined ? {} : { height }) } } });
    const state = createState(patch);
    let most = 0;
    for (let i = 0; i < 40; i++) {
      step(patch, state, { hit: i < 2 ? 1 : 0, ...given }, 0.01);
      most = Math.max(most, state.nodes["p.amount"]!.output);
    }
    return most;
  };
  // The peak falls a little short of the height, the same share each time.
  const one = run(undefined, {});
  assert.ok(one > 0.95 && one <= 1, `its default, 1 (${one})`);
  assert.ok(Math.abs(run(0.3, {}) - 0.3 * one) < 1e-9, "a number");
  assert.ok(Math.abs(run("energy", { energy: 0.6 }) - 0.6 * one) < 1e-9, "fed by an input of the scene");
  // An input without a default must still be fed.
  assert.throws(() => buildNodes({ p: { expression: "pulse", in: {} } }, LIBRARY), /does not say what feeds the input "beat"/);
});

test("a pulse rises as high as its beat is hard: its richness comes from what plays it", () => {
  const peakOf = (hit: number) => {
    const world = createScene(SCENE, LIBRARY);
    let most = 0;
    stepScene(world, [{ input: "hit", value: hit, to: ["circle"] }], 1 / 120);
    for (let i = 0; i < 30; i++) {
      stepScene(world, [], 1 / 120);
      most = Math.max(most, world.entities.circle!.feed!.state.nodes["pulse.amount"]!.output);
    }
    return most;
  };
  const soft = peakOf(0.4);
  const hard = peakOf(1);
  assert.ok(Math.abs(hard - 1) < 1e-3, `a full tap reaches 1 (${hard})`);
  assert.ok(Math.abs(soft - 0.4) < 1e-3, `a soft one reaches 0.4 (${soft})`);
});

test("builds while held: toward how hard it is held, and springs back from wherever it got to", () => {
  const heatAfter = (hold: number, seconds: number, letGo?: number) => {
    const world = createScene(SCENE, LIBRARY);
    const steps = Math.round(seconds * 120);
    for (let i = 0; i < steps; i++) {
      const held = letGo === undefined || i < letGo * 120;
      stepScene(world, held ? [{ input: "note", value: hold, to: ["circle"] }] : [], 1 / 120);
    }
    return world.entities.circle!.feed!.state.nodes["swell.amount"]!.output;
  };
  const easeOut = (x: number) => 1 - (1 - x) ** 3;
  const full = heatAfter(1, 1.25);
  assert.ok(Math.abs(full - easeOut(0.5)) < 0.01, `a full hold eases out over 2.5 s (${full})`);
  const light = heatAfter(0.5, 1.25);
  assert.ok(Math.abs(light - full / 2) < 0.01, `a hold half as hard builds half as much (${light})`);
  assert.ok(Math.abs(heatAfter(0.5, 3)  - 0.5) < 1e-6, "and stays there while held");
  const sprung = [1.1, 1.3, 2.5].map((t) => heatAfter(1, t, 1));
  assert.ok(sprung[1]! < 0, `let go, it springs past calm (${sprung[1]})`);
  assert.ok(Math.abs(sprung[2]!) < 1e-6, "and comes to rest");
});
