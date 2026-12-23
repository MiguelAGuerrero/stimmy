// Expressions for what took many nodes (step 329): follows finger, looks at
// finger, drifts, charges and leads; and where a finger is, heard anywhere.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { buildNodes, createScene, stepScene, type BehaviourUse, type EntityDefinition, type NodeDefinition, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS, isLanding, soundWords } from "../web/vocabulary.ts";
import { link, suits, swapped, useOf } from "../web/ui/links.ts";
import { knobPages } from "../web/ui/entity-graph.ts";
import { ownExpression } from "../web/library.ts";

const DT = 1 / 120;
/** An expression playing alone, its inputs given by name. */
function play(expression: string, knobs: object = {}) {
  const { inputs } = LIBRARY.expressions![expression]!;
  const nodes = { it: { expression, in: Object.fromEntries(Object.keys(inputs).filter((port) => expression !== "drifts" || port !== "by").map((port) => [port, port])), knobs } as NodeDefinition };
  const patch: Patch = { properties: {}, nodes: buildNodes(nodes, LIBRARY), links: [] };
  const state = createState(patch);
  const read = (output: string) => state.nodes[`it.${output}`]!.output;
  const run = (seconds: number, given: Record<string, number> = {}, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      step(patch, state, given, DT);
      each();
    }
  };
  return { read, run };
}
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) < by, `${a} is ${b}`);

test("follows finger: goes to it, past it with some bounce, and springs home to rest exactly", () => {
  const { read, run } = play("followsFinger");
  let most = 0;
  run(2, { finger: 1, x: 0.5, y: -0.25 }, () => (most = Math.max(most, read("across"))));
  near(read("across"), 0.5);
  near(read("up"), -0.25);
  assert.ok(most > 0.52, `past it: ${most}`);
  run(0.1);
  assert.ok(read("speed") > 0);
  run(4);
  assert.deepEqual([read("across"), read("up"), read("speed")], [0, 0, 0]);
});

test("follows finger: at stays 1 it stays where it was let go, and with no bounce never goes past", () => {
  const { read, run } = play("followsFinger", { bounce: 0, stays: 1, quick: 9 });
  let most = 0;
  run(3, { finger: 1, x: 0.5, y: 0.1 }, () => (most = Math.max(most, read("across"))));
  run(3, {}, () => (most = Math.max(most, read("across"))));
  assert.ok(most < 0.501);
  near(read("across"), 0.5, 1e-9);
  assert.equal(read("speed"), 0);
});

test("follows finger: thrown, it flies on, turns back at an edge, and slows to rest", () => {
  const { read, run } = play("followsFinger", { glide: 1.2, edge: 0.4 });
  for (let i = 0; i < 24; i++) run(DT, { finger: 1, x: i / 60, y: 0 });
  let [most, was, turned, jump] = [0, read("across"), false, 0];
  run(12, {}, () => {
    const now = read("across");
    jump = Math.max(jump, Math.abs(now - was));
    if (now < was) turned = true;
    [most, was] = [Math.max(most, Math.abs(now)), now];
  });
  assert.ok(turned && most <= 0.4 + 1e-9, `kept within: ${most}`);
  assert.ok(jump < 0.05, `no jump: ${jump}`);
  assert.equal(read("speed"), 0);
  // Taken up again, it goes from where it is.
  const from = read("across");
  run(DT, { finger: 1, x: 0, y: 0 });
  near(read("across"), from, 0.02);
});

test("looks at finger: faces it, the short way round", () => {
  const { read, run } = play("looksAtFinger");
  run(2, { finger: 1, x: 0.3, y: 0 });
  near(read("turn"), 0.25);
  // From just one side of straight down to just the other.
  run(2, { finger: 1, x: 0.1, y: -1 });
  const before = read("turn");
  let least = 1;
  run(2, { finger: 1, x: -0.1, y: -1 }, () => (least = Math.min(least, read("turn"))));
  assert.ok(least > before - 1e-9 && read("turn") - before < 0.1, "not back through up");
  run(4);
  near(read("turn") % 1, 0, 1e-6);
});

test("drifts: never far, never jumping, and each start another way", () => {
  for (const wander of [0, 0.5, 1]) {
    const [a, b] = [play("drifts", { wander }), play("drifts", { wander, start: 1 })];
    let [apart, was] = [0, [0, 0]];
    let steps = 0;
    a.run(30, {}, () => {
      b.run(DT);
      const now = [a.read("across"), a.read("up")];
      assert.ok(Math.max(...now.map(Math.abs)) <= 1 + 1e-9);
      if (steps++ > 0) assert.ok(Math.hypot(now[0]! - was[0]!, now[1]! - was[1]!) < 0.05);
      was = now;
      apart = Math.max(apart, Math.abs(now[0]! - b.read("across")));
    });
    assert.ok(apart > 0.5, `${wander}: ${apart}`);
  }
});

test("charges: builds while held, bursts as far as it built, and comes to rest exactly", () => {
  const { read, run } = play("charges", { build: 1 });
  run(2, { hold: 1 });
  near(read("charge"), 1, 1e-9);
  near(read("amount"), -0.3, 1e-9);
  let burst = 0;
  run(0.3, {}, () => (burst = Math.max(burst, read("burst"))));
  near(burst, 1, 0.05);
  assert.equal(read("charge"), 0);
  run(3);
  assert.deepEqual([read("amount"), read("charge"), read("burst")].map((v) => v + 0), [0, 0, 0]);
  // Let go early, it bursts less.
  run(0.4, { hold: 1 });
  const had = read("charge");
  let less = 0;
  run(1, {}, () => (less = Math.max(less, read("burst"))));
  assert.ok(had < 0.5);
  near(less, had, 0.05);
});

test("leads: takes up a pace after four even taps, and slows it to a calm breath without a jump", () => {
  const { read, run } = play("leads", { over: 20 });
  near(read("pace") || 0.1, 0.1);
  for (let i = 0; i < 6; i++) {
    run(DT, { tap: 1 });
    run(0.6 - DT);
  }
  assert.ok(read("pace") > 1.4, `with you: ${read("pace")}`);
  let [was, jump] = [read("amount"), 0];
  run(25, {}, () => {
    jump = Math.max(jump, Math.abs(read("amount") - was));
    was = read("amount");
  });
  near(read("pace"), 0.1, 1e-6);
  assert.ok(jump < 0.06, `${jump}`);
});

const DOTS: EntityDefinition = {
  components: { disc: { kind: "disc" }, aside: { kind: "polygon", properties: { x: { rest: 100 }, y: { rest: -50 } } } },
  arrangements: { eyes: { count: 4, steps: [{ use: "ring", knobs: { radius: 100 } }], each: { eye: { kind: "polygon", properties: { radius: 8 } } } } },
  properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
};
const scene = (racks: EntityDefinition["racks"], inputs: SceneDefinition["inputs"] = DEFAULT_INPUTS): SceneDefinition => ({
  inputs, routes: [], templates: {},
  entities: { dots: { definition: { ...DOTS, racks }, racks: Object.keys(racks!), position: { x: 0, y: 0 } } },
});
const FINGER = { finger: "finger", x: "fingerAcross", y: "fingerUp" };
const at = (x: number, y: number): Signal[] => [{ input: "finger", value: 1 }, { input: "fingerAcross", value: x / FINGER_FAR }, { input: "fingerUp", value: -y / FINGER_FAR }];

test("what goes to the finger goes to it from where it rests, not as far off as it was", () => {
  const world = createScene(scene({ goes: { behaviour: "followsFinger", on: "aside", in: FINGER, moves: [{ to: "aside.x", from: "across", scale: FINGER_FAR }, { to: "aside.y", from: "up", scale: -FINGER_FAR }] } }), LIBRARY);
  for (let i = 0; i < 360; i++) stepScene(world, at(-60, 80), DT);
  const { values } = world.entities.dots!.state;
  near(values["aside.x"]!, -60, 0.5);
  near(values["aside.y"]!, 80, 0.5);
});

test("a group's copies each look at the finger from where they are, and each drift their own way", () => {
  const world = createScene(scene({
    looks: { behaviour: "looksAtFinger", on: "eyes (path)", in: FINGER, moves: [{ to: "eyes › eye (each).angle", scale: 360 }] },
    drifts: { behaviour: "drifts", on: "eyes (path)", moves: [{ to: "eyes › eye (each).x", from: "across", scale: 10 }] },
  }), LIBRARY);
  for (let i = 0; i < 360; i++) stepScene(world, at(0, 0), DT);
  const { values } = world.entities.dots!.state;
  const own = (name: string) => Object.entries(values).filter(([key]) => key.startsWith("~eyes/") && key.endsWith(name)).map(([, value]) => value);
  const turns = own("eye (each).angle").map((v) => ((v % 360) + 360) % 360).sort((a, b) => a - b);
  assert.equal(turns.length, 4);
  for (let i = 1; i < 4; i++) near(turns[i]! - turns[i - 1]!, 90, 0.5);
  assert.equal(new Set(own("eye (each).x").map((v) => v.toFixed(3))).size, 4);
});

test("an input heard anywhere is heard by every entity that listens, its place from its own middle", () => {
  const beats = { beats: { behaviour: "pulse", on: "disc", in: { beat: "hit" }, moves: [{ to: "disc.radius", scale: 10 }] } } as const;
  for (const anywhere of [false, true]) {
    const one = scene(beats, { ...DEFAULT_INPUTS, hit: { ...DEFAULT_INPUTS.hit!, anywhere } });
    const world = createScene({ ...one, entities: { ...one.entities, other: { ...one.entities.dots!, position: { x: 50, y: 0 } } } }, LIBRARY);
    const rest = world.entities.dots!.state.values["disc.radius"]!;
    for (let i = 0; i < 6; i++) stepScene(world, i === 0 ? [{ input: "hit", value: 1, to: ["other"] }] : [], DT);
    assert.equal(world.entities.dots!.state.values["disc.radius"]! > rest, anywhere);
  }
});

const live = (definition: EntityDefinition) => createScene({ inputs: DEFAULT_INPUTS, routes: [], templates: {}, entities: { it: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, LIBRARY).entities.it!;
const knobsOf = (definition: EntityDefinition) => knobPages(live(definition), LIBRARY, true).flatMap((page) => page.knobs);
const FED = { moment: "hit", span: "note" };

test("linked to one side of a place, it moves both, up as up; looks only at what turns", () => {
  const knobs = knobsOf(DOTS);
  const [x, y, angle, size] = ["aside.x", "aside.y", "aside.angle", "aside.radius"].map((name) => knobs.find((knob) => knob.property === name)!);
  const made = link(DOTS, [], { kind: "motion", motion: "followsFinger" }, "aside", [y!], "follows finger", FED)!;
  assert.deepEqual(made.definition.racks!["follows finger"], { behaviour: "followsFinger", in: FINGER, on: "aside", moves: [{ to: "aside.x", from: "across", scale: 400 }, { to: "aside.y", from: "up", scale: -400 }] });
  assert.deepEqual([...made.moved].sort(), ["aside.x", "aside.y"]);
  // An input picked before it does not play it: only a finger does.
  assert.deepEqual(useOf({ kind: "motion", motion: "followsFinger", by: "hit", shape: "moment" }, FED)!.in, FINGER);
  assert.ok(suits("looksAtFinger", angle!) && !suits("looksAtFinger", size!));
  // Swapped for another and back, it is played by what that one takes.
  const shapeOf = (input: string) => DEFAULT_INPUTS[input]?.shape;
  const pulse = swapped(made.definition, made.racks, "follows finger", { kind: "motion", motion: "pulse" }, [x!, y!], shapeOf, FED, LIBRARY);
  assert.ok(typeof pulse !== "string", String(pulse));
  const beaten = pulse.definition.racks![pulse.rack] as BehaviourUse;
  assert.deepEqual(beaten.in, { beat: "hit" });
  const back = swapped(pulse.definition, pulse.racks, pulse.rack, { kind: "motion", motion: "followsFinger" }, [x!, y!], shapeOf, FED, LIBRARY);
  assert.ok(typeof back !== "string", String(back));
  assert.deepEqual(back.definition.racks![back.rack], made.definition.racks!["follows finger"]);
  live(back.definition);
  const own = ownExpression(made.definition, "follows finger", "mine", LIBRARY, (input) => ({ shape: DEFAULT_INPUTS[input]!.shape, label: DEFAULT_INPUTS[input]!.label }));
  assert.deepEqual(own.takes, { finger: { input: "finger" }, x: { input: "fingerAcross" }, y: { input: "fingerUp" } });
  assert.deepEqual(own.definition.measured, { across: "x", up: "y", far: 400 });
});

test("where a finger is is gone to, not marked on a sound", () => {
  for (const input of ["finger", "fingerAcross", "fingerUp"]) assert.ok(isLanding(input) && !soundWords().includes(input));
});
