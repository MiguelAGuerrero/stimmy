// What shapes send, remembered (src/scene/sent.ts): every one on its way at
// once, from where it was sent to where whoever it reaches is by then.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, withControl, type ArrangementRoot, type EntityDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const DT = 1 / 120;
const SPEED = 200;
type Properties = Record<string, number | string>;
const group = (count: number, gap: number, properties: Properties, path: object = {}) =>
  ({ count, steps: [{ set: { x: `${gap} * i` } }], each: { dot: { kind: "disc", properties: { radius: 20, ...properties } } }, path });
const entity = (arrangements: object, racks: object = {}) =>
  ({ components: {}, properties: {}, nodes: {}, links: [], racks, exposes: { properties: [], events: {} }, arrangements }) as unknown as EntityDefinition;
/** A scene running, with all that was sent in it, each once: who, when and how strongly. */
function playing(definition: EntityDefinition) {
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, LIBRARY);
  const sent: { who: string; at: number; strength: number; x: number; y: number }[] = [];
  const values = () => world.entities.it!.state.values;
  const nodes = () => world.entities.it!.state.nodes;
  let [steps, seen] = [0, -1];
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++, steps++) {
      stepScene(world, signals.map((signal) => ({ ...signal, to: ["it"] })), DT);
      const kept = nodes()["~sent"]?.kept ?? [];
      const names = Object.entries(nodes()).flatMap(([id, node]) => (id.startsWith("~who ") ? [[node.output, id.slice(5)] as const] : []));
      for (let at = 0; at < kept.length; at += 6) if (Math.abs(kept[at]! - steps * DT) < DT / 2) sent.push({ who: names.find(([n]) => n === kept[at + 4])![1], at: kept[at]!, strength: kept[at + 1]!, x: kept[at + 2]!, y: kept[at + 3]! });
    }
    seen = steps;
    return seen;
  };
  /** A tap at (`x`, `y`), let go. */
  const tap = (x: number, y = 0, value = 0.8) => {
    run(0.05, [{ input: "hit", value }, { input: "tapAcross", value: x / FINGER_FAR }, { input: "tapUp", value: -y / FINGER_FAR }]);
    run(DT);
  };
  return { world, run, tap, sent, values, nodes };
}
const near = (a: number, b: number, by: number, said = "") => assert.ok(Math.abs(a - b) <= by, `${said} ${a} is not ${b}`);
const TOUCHED = "tap * (tap.far < radius)";
/** Whether it has sent nothing for a while: it rests after each. */
const RESTED = "(sum(sent.mine * (sent.ago < 0.3)) == 0)";
const ARRIVED = `sum(sent.strength * arrives(${SPEED}))`;

test("a shape sends as it is tapped, once, as strongly as the tap, and nothing else does", () => {
  const { run, tap, sent } = playing(entity({ dots: group(4, 100, { sends: TOUCHED }) }));
  run(0.2);
  tap(100);
  run(1);
  assert.deepEqual(sent.map(({ who, strength, x }) => [who, +strength.toFixed(3), +x.toFixed(3)]), [["dots 2 dot", 0.8, 100]]);
});

test("a scene with nothing of it costs no node", () => {
  const { nodes } = playing(entity({ dots: group(4, 100, { radius: "20 + tap" }) }));
  assert.ok(!Object.keys(nodes()).some((id) => /^~(sent|stands|who|whose|standing)/.test(id)));
});

test("what is sent gets to each shape after as long as it is far, and one tap does not end another's", () => {
  // Three taps, the later ones long before the first has got to the end.
  const { run, tap, values, nodes } = playing(entity({ dots: group(5, 100, { sends: TOUCHED, opacity: "0.2", strokeWidth: ARRIVED }) }));
  const got: [number, number, number][] = [];
  const watch = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) {
      run(DT);
      for (let i = 1; i <= 5; i++) if (values()[`dots ${i} dot.strokeWidth`]! > 0) got.push([i, nodes()["~sent"]!.kept!.length / 6, values()[`dots ${i} dot.strokeWidth`]!]);
    }
  };
  tap(0);
  tap(0);
  tap(0);
  watch(4);
  for (let i = 2; i <= 5; i++) assert.equal(got.filter(([who]) => who === i).length, 3, `${i} hears each of three`);
  assert.equal(got.filter(([who]) => who === 1).length, 0, "its own never gets to it");
  assert.ok(got.every(([, , strength]) => Math.abs(strength - 0.8) < 1e-9));
});

test("answers to answers: each round on time, weaker than the last", () => {
  const { run, tap, sent } = playing(entity({ dots: group(3, 100, { sends: `${TOUCHED} + 0.5 * ${ARRIVED}` }) }));
  tap(0);
  run(8);
  const [first, ...rest] = sent;
  assert.equal(first!.who, "dots 1 dot");
  const by = (who: string, after: number) => rest.find((one) => one.who === who && Math.abs(one.at - first!.at - after) < 0.03);
  near(by("dots 2 dot", 0.5)!.strength, 0.4, 1e-6, "the second, half a second on");
  // At a second both the first's own and the second's answer are at the third: one, of both.
  const third = rest.filter((one) => one.who === "dots 3 dot" && Math.abs(one.at - first!.at - 1) < 0.03);
  near(third.reduce((sum, { strength }) => sum + strength, 0), 0.4 + 0.2, 1e-6, "the third");
  near(by("dots 1 dot", 1)!.strength, 0.2, 1e-6, "back at the first");
  assert.ok(sent.length > 8, `${sent.length}`);
});

test("the strongest that arrives answered, and a rest after each: many shapes come to an end, and none is forgotten on its way", () => {
  const spots = "pick(index + 1, 0, 90, 170, 40, 130, 210, 20, 150)";
  const { world, run, tap, sent, nodes } = playing(entity({ dots: { ...group(8, 0, { x: spots, y: "60 * (index % 3)", sends: `${TOUCHED} + 0.6 * most(sent.strength * arrives(${SPEED})) * ${RESTED}` }) } }));
  let least = Infinity;
  for (const x of [0, 90, 170]) {
    tap(x, x === 90 ? 60 : x === 170 ? 120 : 0);
    for (let k = 0; k < 40; k++) {
      run(0.1);
      const { output, kept } = nodes()["~sent"]!;
      if (output === 128) least = Math.min(least, world.entities.it!.state.time - kept![0]!);
    }
  }
  run(12);
  const last = sent.at(-1)!.at;
  // The farthest apart are 242 pixels: a second and a quarter.
  assert.ok(sent.length > 30 && least > 2, `${sent.length} sent, the oldest kept ${least}`);
  run(4);
  assert.equal(sent.at(-1)!.at, last, "over");
});

test("two that arrive one step apart, as strongly, are two", () => {
  // The first and the last sent together; the middle one is a step nearer to one than to the other.
  const step = SPEED * DT;
  const { run, tap, sent } = playing(entity({
    ends: { ...group(2, 200 + step, { sends: "tap" }) },
    middle: group(1, 0, { sends: ARRIVED }, { x: 100 }),
  }));
  tap(0);
  run(2);
  const heard = sent.filter(({ who }) => who.startsWith("middle"));
  assert.equal(heard.length, 2);
  near(heard[1]!.at - heard[0]!.at, DT, 1e-6);
});

test("a shape moved meanwhile is reached where it is, by what was sent from where the other was", () => {
  // The second goes from 200 to 100 while it is on its way; the first goes off once it has sent.
  const moves = (name: string, by: number, scale: number) => ({ behaviour: "eases", on: `${name} (path)`, in: { to: "expression" }, knobs: { time: by }, moves: [{ to: `${name} (path).x`, scale }] });
  const { run, tap, sent } = playing(entity({ from: group(1, 0, { sends: TOUCHED }), to: group(1, 0, { sends: ARRIVED }, { x: 200 }) }, { a: moves("from", 0.05, -300), b: moves("to", 0.05, -100) }));
  tap(0);
  const on = [{ input: "expression", value: 1 }];
  run(2, on);
  const [first, second, ...more] = sent;
  assert.deepEqual([first!.who, second!.who, more.length], ["from 1 dot", "to 1 dot", 0]);
  near(second!.at - first!.at, 100 / SPEED, 0.03);
  near(first!.x, 0, 1e-6);
  near(second!.x, 100, 1);
});

test("one coming to meet it is never passed by, however the steps fall", () => {
  for (const by of [0.11, 0.17, 0.23, 0.31, 0.4]) {
    const { run, tap, sent } = playing(entity({ from: group(1, 0, { sends: TOUCHED }), to: group(1, 0, { sends: ARRIVED }, { x: 230 }) }, { b: { behaviour: "eases", on: "to (path)", in: { to: "expression" }, knobs: { time: by }, moves: [{ to: "to (path).x", scale: -190 }] } }));
    tap(0);
    run(2, [{ input: "expression", value: 1 }]);
    assert.equal(sent.length, 2, `${by}: ${JSON.stringify(sent)}`);
  }
});

test("another group, moved, turned and scaled, is reached by how far it is on the scene", () => {
  // Its second is at (0, 80) in it: a quarter turned and twice as large, 160 below (60, 0).
  const { run, tap, sent } = playing(entity({ from: group(1, 0, { sends: TOUCHED }), to: group(2, 80, { sends: ARRIVED }, { x: 60, angle: 90, scale: 2 }) }));
  tap(0);
  run(2);
  // Each first: they go on to reach one another.
  const times = Object.fromEntries(sent.map(({ who, at }) => [who, at - sent[0]!.at]).reverse());
  near(times["to 1 dot"]!, 60 / SPEED, 0.02);
  near(times["to 2 dot"]!, Math.hypot(60, 160) / SPEED, 0.02);
  // Tapped there, it is touched by its own size, scaled.
  const other = playing(entity({ to: group(2, 80, { sends: TOUCHED }, { x: 60, angle: 90, scale: 2 }) }));
  other.tap(60 + 35, 160);
  other.tap(60 + 45, 160);
  assert.deepEqual(other.sent.map(({ who }) => who), ["to 2 dot"]);
});

test("each word of what was sent: how long ago, how far, which way, whose", () => {
  const { run, tap, values } = playing(entity({
    dots: group(2, 100, { sends: "tap * (index == 0)", "fill.h": "most(sent.far)", shadowX: "sum(sent.dx) / 2", shadowY: "sum(sent.dy)", strokeWidth: "10 * sum(sent.mine)", shadowBlur: "10 * sum(sent.kin)", shadowAmount: "least(sent.strength)" }),
    others: group(1, 0, { "fill.h": "most(sent.far)", shadowBlur: "10 * sum(sent.kin)", stretch: "1 + most(sent.ago)" }, { y: 30 }),
  }));
  tap(0);
  run(1);
  const at = (name: string) => values()[name]!;
  near(at("dots 2 dot.fill.h"), 100, 1e-6);
  near(at("dots 2 dot.shadowX"), -50, 1e-6);
  near(at("dots 2 dot.shadowY"), 0, 1e-6);
  near(at("others 1 dot.fill.h"), 30, 1e-6);
  near(at("dots 1 dot.strokeWidth"), 10, 1e-6);
  near(at("dots 2 dot.strokeWidth"), 0, 1e-6);
  near(at("dots 2 dot.shadowBlur"), 10, 1e-6);
  near(at("others 1 dot.shadowBlur"), 0, 1e-6);
  near(at("dots 1 dot.shadowAmount"), 0.8, 1e-6);
  near(at("others 1 dot.stretch"), 2.05, 0.03);
});

test("what cannot be read is refused, saying why", () => {
  const refused = (formula: string, why: RegExp) => assert.throws(() => playing(entity({ dots: group(2, 50, { opacity: formula }) })), why);
  refused("sent.ago", /inside sum, most or least/);
  refused("arrives(200)", /inside sum, most or least/);
  refused("sum(most(sent.ago))", /inside another/);
  refused("sum(swell(sent.ago))", /remembers/);
  refused("sum(sent.age)", /not known/);
});

test("one shape by itself, in no group, sends and is reached as any other", () => {
  const alone = (x: number, properties: Properties) => Object.entries(properties).reduce<ArrangementRoot>((root, [key, written]) => withControl("g", root, "g", key, written, LIBRARY)!, { use: "circle", path: { x } });
  const { run, tap, sent } = playing(entity({ here: alone(0, { sends: "tap * (tap.far < 30)" }), there: alone(200, { sends: `0.5 * ${ARRIVED}` }) }));
  tap(0);
  run(2);
  assert.deepEqual(sent.map(({ who, strength }) => [who, +strength.toFixed(2)]), [["here", 0.8], ["there", 0.4]]);
  near(sent[1]!.at - sent[0]!.at, 1, 0.03);
});

test("a motion linked to when a shape sends makes it send, one with no formula of its own; and it costs nothing until then", () => {
  const taps = (to: string) => ({ taps: { behaviour: "pulse", on: to, in: { beat: "hit" }, moves: [{ to: `${to}.sends`, scale: 1 }] } });
  const disc = { kind: "disc", properties: { radius: { rest: 20 } } };
  const plain = { ...entity({ it: group(2, 200, { sends: `0.5 * ${ARRIVED}` }) }, taps("alone")), components: { alone: disc } } as unknown as EntityDefinition;
  for (const [it, who] of [[plain, "alone"], [entity({ dots: group(2, 100, {}) }, taps("dots › dot (each)")), "dots 1 dot"]] as const) {
    const { run, tap, sent } = playing(it);
    tap(0);
    run(1.5);
    assert.ok(sent.some((one) => one.who === who), `${who}: ${JSON.stringify(sent.map((one) => one.who))}`);
  }
  assert.ok(!Object.keys(playing({ ...plain, racks: {} } as EntityDefinition).values()).includes("alone.sends"));
});
