import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, isSettled, step, type Patch } from "../src/core/index.ts";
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
  // It sits where its base is, and pulses on top of that; a beat that lasts counts once.
  const based = patchOf({ p: { expression: "pulse", in: { beat: "hit", base: 0.4 } } });
  const state = createState(based);
  let most = 0;
  for (let i = 0; i < 120; i++) {
    step(based, state, { hit: i >= 12 && i < 24 ? 1 : 0 }, 1 / 120);
    if (i === 5) assert.equal(state.nodes["p.amount"]!.output, 0.4);
    most = Math.max(most, state.nodes["p.amount"]!.output);
    if (i === 23) assert.ok(state.nodes["p.amount"]!.output < 1.39, "falling already, though the beat is still down");
  }
  assert.ok(Math.abs(most - 1.4) < 0.01, `${most}`);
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
      most = Math.max(most, world.entities.circle!.state.nodes["pulse.amount"]!.output);
    }
    return most;
  };
  const soft = peakOf(0.4);
  const hard = peakOf(1);
  assert.ok(Math.abs(hard - 1) < 1e-3, `a full tap reaches 1 (${hard})`);
  assert.ok(Math.abs(soft - 0.4) < 1e-3, `a soft one reaches 0.4 (${soft})`);
});

/** A drive's place and speed at `seconds`, held (or not) and tapped as `at` says of each time. */
function driven(at: (t: number) => { by?: number; tap?: number }, seconds: number, use: Record<string, number> = {}, dt = 1 / 120) {
  const patch = patchOf({ d: { expression: "drives", in: { by: "held", tap: "tapped", ...use } } });
  const state = createState(patch);
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const { by = 0, tap = 0 } = at(i * dt);
    step(patch, state, { held: by, tapped: tap }, dt);
  }
  return { place: state.nodes["d.place"]!.output, speed: state.nodes["d.speed"]!.output, state };
}

test("adds up: it keeps what it is given with no drag, and lets it decay with some", () => {
  const after = (seconds: number, drag: number) => {
    const patch = patchOf({ a: { expression: "accumulates", in: { by: "hit", drag } } });
    return trace(patch, "a.amount", Array.from({ length: Math.round(seconds * 120) }, (_, i) => (i < 120 ? 1 : 0)), 1 / 120).at(-1)!;
  };
  assert.ok(Math.abs(after(1, 0) - 1) < 1e-9, "1 a second for a second");
  assert.ok(Math.abs(after(5, 0) - 1) < 1e-9, "kept");
  assert.ok(Math.abs(after(2, 1) / after(1, 1) - Math.exp(-1)) < 0.01, "a drag of 1 leaves about a third after a second");
  assert.equal(after(12, 1), 0, "and in the end, nothing");
});

test("drives: held, it speeds up toward push over drag; let go, it coasts and stays where it stops", () => {
  const hold = (until: number) => (t: number) => ({ by: t < until ? 1 : 0 });
  const speeds = [0.5, 1, 2].map((t) => driven(hold(2), t).speed);
  assert.ok(speeds[0]! < speeds[1]! && speeds[1]! < speeds[2]!, `speeding up (${speeds})`);
  assert.ok(Math.abs(driven(hold(30), 30).speed - 1 / 0.6) < 0.02, "levelling off");
  const [letGo, coasting, stopped, later] = [2, 4, 20, 22].map((t) => driven(hold(2), t));
  assert.ok(coasting!.speed > 0 && coasting!.speed < letGo!.speed && coasting!.place > letGo!.place, "still going, slower");
  assert.equal(stopped!.speed, 0);
  assert.ok(stopped!.place > letGo!.place);
  assert.equal(later!.place, stopped!.place, "it does not go back");
  assert.ok(isSettled(later!.state), "at rest, so the page can be");
  assert.ok(driven(hold(2), 20, { drag: 0 }).speed > 1.9, "with no drag it never slows");
  assert.ok(driven((t) => ({ by: t < 1 ? -1 : 0 }), 2).place < 0, "pushed below 0, the other way");
  assert.equal(driven(hold(60), 60, { drag: 0, push: 4 }).speed, 10, "never past its limit");
});

test("drives: each tap shoves it once, as it ends, as hard as it is, and quick taps build", () => {
  const taps = (times: number[], length: number, tap = 1) => (t: number) => ({ tap: times.some((at) => t >= at - 1e-9 && t < at + length) ? tap : 0 });
  const one = driven(taps([0], 1 / 120), 1, { drag: 0 }).speed;
  assert.ok(Math.abs(one - 0.5) < 0.005, `half its push (${one})`);
  assert.ok(Math.abs(driven(taps([0], 0.09), 1, { drag: 0 }).speed - one) < 0.01, "however long it is given");
  assert.ok(Math.abs(driven(taps([0], 1 / 120, 0.5), 1, { drag: 0 }).speed - one / 2) < 1e-4, "a softer one, less");
  assert.ok(driven(taps([0, 0.3, 0.6], 1 / 120), 1).speed > 2 * driven(taps([0], 1 / 120), 0.4).speed, "three build");
});

test("drives: held, let go and held again, as a finger does it, its speed never jerks", () => {
  // Each touch taps as it lands and holds from a quarter of a second on; three, half a second apart.
  const touches = (t: number) => {
    const since = t % 1.5;
    return since > 1 ? {} : since < 0.25 - 1e-9 ? { tap: 1 } : { by: 1 };
  };
  const patch = patchOf({ d: { expression: "drives", in: { by: "held", tap: "tapped" } } });
  const state = createState(patch);
  let speed = 0;
  let pull = 0;
  let steepest = 0;
  let sharpest = 0;
  for (let i = 0; i < 4.5 * 120; i++) {
    const { by = 0, tap = 0 } = touches(i / 120) as { by?: number; tap?: number };
    step(patch, state, { held: by, tapped: tap }, 1 / 120);
    const next = state.nodes["d.speed"]!.output;
    steepest = Math.max(steepest, Math.abs(next - speed));
    sharpest = Math.max(sharpest, Math.abs((next - speed) * 120 - pull));
    pull = (next - speed) * 120;
    speed = next;
  }
  assert.ok(steepest < 0.02, `no jump in speed (${steepest} in a step)`);
  assert.ok(sharpest < 0.3, `nor in how hard it is pushed (${sharpest})`);
});

test("drives: a hold winds up gradually from rest; the tap that began it is no shove", () => {
  const press = (t: number) => (t < 0.25 - 1e-9 ? { tap: 1 } : { by: 1 });
  const speeds = [0.25, 0.5, 0.75, 1.25, 2.25].map((t) => driven(press, t).speed);
  assert.equal(speeds[0], 0, "nothing before it is a hold");
  assert.ok(speeds[1]! < 0.02 && speeds[2]! < 0.08, `slow to start (${speeds})`);
  const gains = speeds.slice(1).map((v, i) => v - speeds[i]!);
  assert.ok(gains.every((gain, i) => i === 0 || gain > gains[i - 1]!), `then faster and faster (${gains})`);
  assert.ok(driven(press, 0.75, { rise: 0 }).speed > 0.2, "with no rise, it pushes fully at once");
});

test("drives moves the same at 60 and 120 steps a second, within a hundredth", () => {
  const at = (dt: number) => driven((t) => ({ by: t < 2 - 1e-9 ? 1 : 0 }), 6, {}, dt).place;
  assert.ok(Math.abs(at(1 / 60) / at(1 / 120) - 1) < 0.01);
});

test("builds while held: toward how hard it is held, and springs back from wherever it got to", () => {
  const heatAfter = (hold: number, seconds: number, letGo?: number) => {
    const world = createScene(SCENE, LIBRARY);
    const steps = Math.round(seconds * 120);
    for (let i = 0; i < steps; i++) {
      const held = letGo === undefined || i < letGo * 120;
      stepScene(world, held ? [{ input: "note", value: hold, to: ["circle"] }] : [], 1 / 120);
    }
    return world.entities.circle!.state.nodes["squeeze.amount"]!.output;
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
