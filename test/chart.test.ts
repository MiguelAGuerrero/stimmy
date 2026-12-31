// States as one diagram, and selectors (src/scene/chart.ts, docs/states-plan.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, shareRef, controlName, createScene, foundFrom, ownOf, memoryOf, memoryRead, readingOf, replaceEntity, stepScene, written, type Chart, type ArrangementRoot, type BehaviourUse, type EntityDefinition, type Signal } from "../src/scene/index.ts";

const DT = 1 / 120;
const COUNT = 7;
const ROW: ArrangementRoot = { count: COUNT, steps: [{ set: { x: "(i - 3) * 60" } }], each: { petal: { kind: "disc", properties: { radius: 20 } } } } as never;
const PATH = controlName.path("row", []);
const EACH = controlName.each("row", [], "petal");
const at = { x: 0, y: 0 };
const ref = (id: string) => chartRef(PATH, id);
const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const eases = (to: string, scale: number): BehaviourUse => ({ behaviour: "eases", on: EACH, in: { to }, moves: [{ to: `${EACH}.radius`, scale }] });

const MEADOW: Chart = {
  states: { awake: { name: "awake", ...at }, asleep: { name: "asleep", ...at }, calm: { name: "calm", in: "awake", ...at }, excited: { name: "excited", in: "awake", ...at, does: { energy: -0.1 } } },
  arrows: {
    a: { from: "awake", to: "asleep", when: [{ read: ref("energy"), test: "<", at: 0.1 }] },
    b: { from: "asleep", to: "awake", when: [{ read: "time", test: ">", at: 1 }] },
    c: { from: "calm", to: "excited", when: [{ read: "hit", test: ">", at: 0.1, rises: true }] },
    d: { from: "excited", to: "calm", all: true, when: [{ read: "tapRecent(hit)", test: "<", at: 0.2 }, { read: "time", test: ">", at: 1 }] },
  },
  values: { energy: { name: "energy", start: 0.5 } },
};
const sceneOf = (chart: Chart, racks: Record<string, BehaviourUse> = {}) =>
  createScene({ inputs: { hit: { shape: "moment" }, note: { shape: "span" } }, entities: { e: { definition: { ...base, arrangements: { row: ROW }, charts: { [PATH]: chart }, racks } as EntityDefinition, racks: Object.keys(racks), position: at } }, routes: [] } as never, LIBRARY);
type World = ReturnType<typeof sceneOf>;
const tapOn = (copy: number): Signal => ({ input: "hit", value: 1, to: ["e"], by: "finger", place: { x: (copy - 3) * 60, y: 0 } }) as Signal;
/** `seconds` of it, `signals` given for the first few steps, as a finger's are. */
function run(world: World, seconds: number, signals: readonly Signal[] = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) stepScene(world, i < 8 ? signals : [], DT);
}
const out = (world: World, name: string) => world.entities.e!.state.nodes[name]?.output;
const each = (world: World, id: string) => Array.from({ length: COUNT }, (_, i) => out(world, ownOf("row", i, ref(id))));
const only = (...on: number[]) => Array.from({ length: COUNT }, (_, i) => (on.includes(i) ? 1 : 0));

test("a chart starts in its first state, each copy in the first inside it, and a tap turns the copy it lands on", () => {
  const world = sceneOf(MEADOW);
  run(world, 0.2);
  assert.equal(out(world, ref("awake")), 1);
  assert.deepEqual(each(world, "calm"), only(0, 1, 2, 3, 4, 5, 6));
  run(world, 0.2, [tapOn(2)]);
  assert.deepEqual(each(world, "excited"), only(2));
  run(world, 5);
  assert.deepEqual(each(world, "excited"), only(), "calm again, once nothing comes");
});

test("what copies do to the group's value adds up, and turns the group, which turns off what is inside", () => {
  const world = sceneOf(MEADOW);
  run(world, 0.1);
  run(world, 1, [tapOn(0)]);
  run(world, 1, [tapOn(1)]);
  assert.ok(out(world, ref("energy"))! < 0.4 && out(world, ref("energy"))! > 0.1, `${out(world, ref("energy"))}`);
  const low = sceneOf({ ...MEADOW, values: { energy: { name: "energy", start: 0.12 } } });
  run(low, 0.1);
  run(low, 0.6, [tapOn(0)]);
  assert.equal(out(low, ref("asleep")), 1);
  assert.deepEqual([...each(low, "calm"), ...each(low, "excited")], [...only(), ...only()]);
});

test("a state moves a property of the copies that are in it", () => {
  const world = sceneOf(MEADOW, { grows: eases(ref("excited"), 10) });
  run(world, 0.1);
  run(world, 0.9, [tapOn(4)]);
  const sizes = Array.from({ length: COUNT }, (_, i) => Math.round(world.entities.e!.state.values[`row ${i + 1}.radius`] ?? world.entities.e!.state.values[`row ${i + 1} petal.radius`]!));
  assert.deepEqual(sizes, [20, 20, 20, 20, 30, 20, 20]);
});

test("each arrow says how long its look takes, and the shares of a level always come to one, turned back half way or not", () => {
  const chart: Chart = { ...MEADOW, values: { energy: { name: "energy", start: 1 } }, arrows: { ...MEADOW.arrows, a: { ...MEADOW.arrows.a!, over: 5 }, c: { ...MEADOW.arrows.c!, over: 0.15 }, d: { ...MEADOW.arrows.d!, over: 3 } } };
  const world = sceneOf(chart);
  const share = (id: string) => out(world, ownOf("row", 2, shareRef(PATH, id)))!;
  run(world, 0.1);
  assert.equal(share("calm"), 1);
  run(world, 0.15, [tapOn(2)]);
  assert.ok(share("excited") > 0.9, `${share("excited")}`);
  let [last, most] = [share("excited"), 0];
  for (let i = 0; i < 6 / DT; i++) {
    run(world, DT, i === 456 ? [tapOn(2)] : []);
    assert.ok(Math.abs(share("calm") + share("excited") - 1) < 0.002, `${i}: ${share("calm")} and ${share("excited")}, energy ${out(world, ref("energy"))}`);
    most = Math.max(most, Math.abs(share("excited") - last));
    last = share("excited");
    if (i === 450) assert.ok(last < 0.7 && last > 0.3, `half way back: ${last}`);
  }
  assert.ok(most < 0.15, `never jumps: ${most}`);
  run(world, 9);
  assert.equal(share("calm"), 1, "there, exactly");
  const low = sceneOf({ ...chart, values: { energy: { name: "energy", start: 0.12 } } });
  run(low, 0.1);
  run(low, 1, [tapOn(2)]);
  const left = out(low, ownOf("row", 0, shareRef(PATH, "calm")))!;
  assert.ok(left > 0.4 && left < 0.7 && Math.abs(left - out(low, shareRef(PATH, "awake"))!) < 0.02, `goes off as the state it is inside does: ${left}`);
});

test("one grows, and its neighbours shrink: a motion reads through a selector", () => {
  const world = sceneOf(MEADOW, { grows: eases(ref("excited"), 10), shrinks: { behaviour: "follows", on: EACH, in: { value: written({ of: "nearest", read: `${EACH}.radius` }, "row") }, knobs: { middle: 20, range: 20 }, moves: [{ to: `${EACH}.radius`, scale: -10 }] } });
  run(world, 0.1);
  run(world, 0.9, [tapOn(3)]);
  const sizes = Array.from({ length: COUNT }, (_, i) => world.entities.e!.state.values[ownOf("row", i, `${EACH}.radius`)]!);
  assert.ok(sizes[3]! > 29 && sizes[2]! < 16 && sizes[4]! < 16, sizes.map((s) => s.toFixed(1)).join(" "));
  assert.ok(Math.abs(sizes[2]! - sizes[4]!) < 0.01, "alike on both sides");
});

test("each selector finds what it says, at the ends too", () => {
  const copies = Array.from({ length: 4 }, (_, i) => ({ x: i * 10, y: 0 }));
  assert.deepEqual([foundFrom("previous", 0, copies), foundFrom("next", 0, copies), foundFrom("nearest", 1, copies), foundFrom("nearest", 3, copies), foundFrom("others", 1, copies)], [[], [1], [0, 2], [2], [0, 2, 3]]);
});

test("a state read from another copy: handed along the row, a little later each", () => {
  const chart: Chart = { states: MEADOW.states, arrows: { c: { from: "calm", to: "excited", when: [...MEADOW.arrows.c!.when, { of: "previous", read: ref("excited"), test: ">", at: 0.5, ago: 0.1 }] } } };
  const world = sceneOf(chart);
  run(world, 0.1);
  run(world, 0.25, [tapOn(1)]);
  assert.deepEqual(each(world, "excited"), only(1, 2, 3));
  run(world, 1);
  assert.deepEqual(each(world, "excited"), only(1, 2, 3, 4, 5, 6), "none before the one touched");
});

test("several are made one: the most, the least, the average, of all the others and from the group", () => {
  const reads = (of: "others" | "copies", fold: "most" | "least" | "average", limit: number, how: "inner" | "outer"): Chart => ({
    states: { ...MEADOW.states, lit: { name: "lit", in: "awake", ...at } },
    arrows: { c: MEADOW.arrows.c!, x: how === "inner" ? { from: "calm", to: "lit", when: [{ of, fold, read: ref("excited"), test: ">", at: limit }] } : { from: "awake", to: "asleep", when: [{ of, fold, read: ref("excited"), test: ">", at: limit }] } },
  });
  const after = (chart: Chart, ...taps: number[]) => {
    const world = sceneOf(chart);
    run(world, 0.1);
    for (const tap of taps) run(world, 0.1, [tapOn(tap)]);
    return world;
  };
  assert.deepEqual(each(after(reads("others", "most", 0.5, "inner"), 3), "lit"), only(0, 1, 2, 4, 5, 6));
  assert.deepEqual(each(after(reads("others", "least", 0.5, "inner"), 0, 1), "lit"), only());
  const many = (...taps: number[]) => out(after(reads("copies", "average", 0.4, "outer"), ...taps), ref("asleep"));
  assert.deepEqual([many(0, 1), many(0, 1, 2)], [0, 1]);
});

test("changed as it runs, it goes on from where it was, and a new arrow is not taken before what it reads is known", () => {
  const world = sceneOf(MEADOW);
  run(world, 0.1);
  run(world, 1, [tapOn(2)]);
  const had = out(world, ref("energy"))!;
  const definition = world.entities.e!.definition;
  const chart: Chart = { ...MEADOW, states: { ...MEADOW.states, new: { name: "new", ...at } }, arrows: { ...MEADOW.arrows, n: { from: "awake", to: "new", when: [{ of: "copies", fold: "average", read: ref("calm"), test: "<", at: 0.5 }, { read: ref("energy"), test: "<", at: 0.3 }] } } };
  replaceEntity(world, "e", { definition: { ...definition, charts: { [PATH]: chart } } });
  run(world, 0.1);
  assert.deepEqual(each(world, "excited"), only(2));
  assert.ok(Math.abs(out(world, ref("energy"))! - had) < 0.02);
  assert.equal(out(world, ref("awake")), 1);
});

test("a single shape has one of each, nested or not, and reads its own properties", () => {
  const chart: Chart = {
    states: { small: { name: "small", ...at }, big: { name: "big", ...at }, still: { name: "still", in: "big", ...at }, shaky: { name: "shaky", in: "big", ...at } },
    arrows: { a: { from: "small", to: "big", when: [{ read: "disc.radius", test: ">", at: 90 }] }, b: { from: "still", to: "shaky", when: [{ read: "time", test: ">", at: 0.2 }] } },
  };
  const world = createScene({ entities: { e: { definition: { ...base, components: { disc: { kind: "disc", properties: { radius: { rest: 80 } } } }, charts: { disc: chart } }, racks: [], position: at } }, routes: [] } as never, LIBRARY);
  run(world, 0.5);
  assert.equal(out(world, chartRef("disc", "small")), 1);
  const { definition } = world.entities.e!;
  replaceEntity(world, "e", { definition: { ...definition, components: { disc: { kind: "disc", properties: { radius: { rest: 100 } } } } } });
  run(world, 0.1);
  assert.equal(out(world, chartRef("disc", "still")), 1);
  run(world, 0.3);
  assert.equal(out(world, chartRef("disc", "shaky")), 1);
});

test("a reading is written as a source and read back", () => {
  for (const reading of [{ read: "a (each).scale" }, { of: "nearest", read: "x.y", fold: "average", ago: 0.25 }] as const) assert.deepEqual(readingOf(written(reading, "row 2")), { reading, group: "row 2" });
  assert.equal(readingOf("breathing.amount"), undefined);
});

test("the ready-made machines do what they are called: a tap is one step, a hold lasts as long as it is held", async () => {
  const { RECIPES, chartOf } = await import("../web/ui/chart-edits.ts");
  const made = (name: string) => sceneOf(chartOf(RECIPES[name]!, { tap: "hit", hold: "note" }, name));
  const inOf = (world: World, n: number) => Array.from({ length: n }, (_, k) => each(world, `s${k + 1}`)[2]).indexOf(1);
  const holdOn = (copy: number, value: number): Signal => ({ ...tapOn(copy), input: "note", value }) as Signal;
  const held = (world: World, seconds: number, value: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) stepScene(world, [holdOn(2, value)], DT); };

  const cycle = made("cycle");
  const seen = [];
  for (let k = 0; k < 4; k++) { run(cycle, 0.3, k === 0 ? [] : [tapOn(2)]); seen.push(inOf(cycle, 3)); }
  assert.deepEqual(seen, [0, 1, 2, 0]);
  assert.equal(each(cycle, "s1")[4], 1, "the others where they were");

  const toggle = made("toggle");
  run(toggle, 0.3, [tapOn(2)]);
  assert.equal(inOf(toggle, 2), 1);
  run(toggle, 3);
  assert.equal(inOf(toggle, 2), 1, "on until the next");
  run(toggle, 0.3, [tapOn(2)]);
  assert.equal(inOf(toggle, 2), 0);

  const excite = made("excite");
  run(excite, 0.3, [tapOn(2)]);
  assert.equal(inOf(excite, 2), 1);
  run(excite, 6);
  assert.equal(inOf(excite, 2), 0);

  const charge = made("charge");
  held(charge, 1, 1);
  assert.equal(inOf(charge, 3), 1, "charging while held");
  held(charge, 0.1, 0);
  run(charge, 0.1);
  assert.equal(inOf(charge, 3), 2, "released as it is let go");
  run(charge, 8);
  assert.equal(inOf(charge, 3), 0);

  const hold = made("hold");
  held(hold, 0.5, 1);
  assert.equal(inOf(hold, 2), 1);
  held(hold, 0.1, 0);
  run(hold, 0.2);
  assert.equal(inOf(hold, 2), 0);

  const sleep = made("sleep");
  run(sleep, 0.3, [tapOn(2)]);
  assert.equal(inOf(sleep, 3), 1);
  const order = [];
  for (let k = 0; k < 40; k++) { run(sleep, 0.25); if (order.at(-1) !== inOf(sleep, 3)) order.push(inOf(sleep, 3)); }
  assert.deepEqual(order, [1, 2, 0], "awake, drowsy, asleep");
});

test("what is remembered may say how far back it looks, and becomes so only when it was not", () => {
  assert.deepEqual(memoryOf("tapCount(hit) in 0.75"), { expression: "tapCount", input: "hit", within: 0.75 });
  for (const read of ["tapCount(hit) in 0.75", "tapRecent(hit)"]) assert.equal(memoryRead(memoryOf(read)!), read);
  const states = { rest: { name: "rest", ...at }, startled: { name: "startled", ...at } };
  const after = (read: string, gap: number, rises?: true) => {
    const world = sceneOf({ states, arrows: { a: { from: "rest", to: "startled", when: [{ read, test: ">", at: 2 / 8, ...(rises === undefined ? {} : { rises }) }] } } });
    for (let i = 0; i < 3; i++) run(world, gap, [tapOn(3)]);
    return out(world, ref("startled"));
  };
  assert.deepEqual([after("tapCount(hit) in 0.75", 0.2), after("tapCount(hit) in 0.75", 0.6), after("tapCount(hit)", 0.6)], [1, 0, 1]);
  // Not tapped, from the start: that is not a tap let go.
  const world = sceneOf({ states, arrows: { a: { from: "rest", to: "startled", when: [{ read: "hit", test: "<", at: 0.1, rises: true }] } } });
  run(world, 1);
  assert.equal(out(world, ref("startled")), 0);
  run(world, 0.5, [tapOn(3)]);
  assert.equal(out(world, ref("startled")), 1);
});

const TAP_ON_GROUP = { of: "group", read: "hit", test: ">", at: 0.1, rises: true } as const;
const TURNS: Chart = {
  states: { filling: { name: "filling", ...at }, full: { name: "full", ...at }, empty: { name: "empty", in: "filling", ...at }, lit: { name: "lit", in: "filling", ...at } },
  arrows: {
    a: { from: "empty", to: "lit", all: true, when: [TAP_ON_GROUP, { of: "previous", read: ref("lit"), test: ">", at: 0.5, orNone: true }] },
    b: { from: "filling", to: "full", when: [{ of: "copies", read: ref("lit"), fold: "least", test: ">", at: 0.5 }] },
    c: { from: "full", to: "filling", when: [{ read: "times(hit)", test: ">", at: 1.5 }] },
  },
};
test("each tap on a group turns the next of its copies, and what comes since a state came on is counted from there", () => {
  const world = sceneOf(TURNS);
  run(world, 0.1);
  for (let k = 1; k < COUNT; k++) {
    // Wherever it lands.
    run(world, 0.2, [tapOn(5)]);
    assert.deepEqual(each(world, "lit"), only(...Array.from({ length: k }, (_, i) => i)), `after ${k}`);
  }
  run(world, 0.2, [tapOn(5)]);
  assert.equal(out(world, ref("full")), 1, "all of them");
  run(world, 0.2, [tapOn(1)]);
  assert.equal(out(world, ref("full")), 1, "the tap that filled it is not one of the two");
  run(world, 0.2, [tapOn(1)]);
  assert.equal(out(world, ref("filling")), 1);
  assert.deepEqual(each(world, "lit"), only(), "and begun again");
});
test("how many of a group's copies are in a state, however many it has", () => {
  const world = sceneOf({ ...TURNS, arrows: { a: { from: "empty", to: "lit", when: [{ read: "times(hit)", test: ">", at: 1.5 }] }, b: { from: "filling", to: "full", when: [{ of: "copies", read: ref("lit"), fold: "total", test: ">", at: 1.5 }] } } });
  run(world, 0.1);
  run(world, 0.2, [tapOn(5)]);
  run(world, 0.2, [tapOn(2)]);
  assert.deepEqual(each(world, "lit"), only(), "one tap each");
  run(world, 0.2, [tapOn(5)]);
  assert.deepEqual(each(world, "lit"), only(5), "two of its own");
  assert.equal(out(world, ref("full")), 0);
  run(world, 0.2, [tapOn(2)]);
  assert.equal(out(world, ref("full")), 1);
});
