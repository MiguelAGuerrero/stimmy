// A scene's beat (src/scene/beat.ts): what it gives, by what it is told, and
// how a tap is judged by it and sets it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { chartRef, createBeat, createScene, formulaRef, offBeat, stepBeat, stepScene, type EntityDefinition, type InputDefinitions, type SceneDefinition } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { DEFAULT_INPUTS, isOfBeat, markWords, soundWords, useInputs } from "../web/vocabulary.ts";
import { createLandings } from "../web/landings.ts";

const STEP = 1 / 120;
/** Inputs a scene asks for itself, of how its taps fall; every scene was given them until step 490, and one kept from before has them written in it so. */
const JUDGED: InputDefinitions = {
  inTime: { shape: "moment", meaning: "a tap, as strong as it is on the beat", label: "tap in time", beat: { tells: "on", of: "hit" } },
  offBeat: { shape: "direction", meaning: "how far the last tap was from the beat: -1 early, 1 late", label: "early or late", beat: { tells: "off", of: "hit" } },
};
/** Counts each beat, bar, and setting, and says how the last tap fell. */
const LISTENER: EntityDefinition = {
  components: { dot: { kind: "disc", properties: { radius: { rest: 10 } } } },
  arrangements: { row: { count: 2, steps: [], each: { bead: { kind: "disc", properties: { radius: "4 + beat", "fill.l": 0.5 } } } } },
  properties: {},
  nodes: {
    beatsWas: { op: "previous", x: "beats" }, beats: { op: "add", a: "beatsWas", b: "onBeat" },
    barsWas: { op: "previous", x: "bars" }, bars: { op: "add", a: "barsWas", b: "onBar" },
    setsWas: { op: "previous", x: "sets" }, sets: { op: "add", a: "setsWas", b: "beatSet" },
    off: { op: "add", a: "offBeat", b: 0 },
    on: { op: "latch", value: "inTime", when: "hit" },
  },
  links: [],
  racks: {},
  exposes: { properties: [], events: {} },
};
const scene = (beat?: SceneDefinition["beat"]) => {
  const world = createScene({ inputs: { ...DEFAULT_INPUTS, ...JUDGED }, ...(beat === undefined ? {} : { beat }), entities: { one: { definition: LISTENER, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  let now = 0;
  const run = (seconds: number, hit = false) => {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i++, now += STEP) stepScene(world, hit && i === 0 ? [{ input: "hit", value: 1, to: ["one"] }] : [], STEP);
  };
  const read = (name: string) => world.entities.one!.state.nodes[name]!.output;
  /** Four taps, `gap` apart. */
  const four = (gap: number, times = 4) => {
    for (let i = 0; i < times; i++) run(i === times - 1 ? STEP : gap, true);
  };
  return { world, run, read, four };
};
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

test("a scene that says nothing has a beat a second", () => {
  const { run, read } = scene();
  run(4.5);
  assert.deepEqual([read("beats"), read("bars")], [5, 2]);
});

test("each beat and each bar is told once, at the scene's own speed", () => {
  const { world, run, read } = scene({ bpm: 150, bar: 3 });
  run(4);
  // 0 to 10 beats: the first as it opens, and the tenth just now or in a step.
  near(world.beat.at, 10, 1e-6);
  run(0.1);
  assert.deepEqual([read("beats"), read("bars")], [11, 4]);
});

test("a formula reads the beats gone by", () => {
  const { world, run } = scene({ bpm: 120 });
  run(2);
  const { values } = world.entities.one!.state;
  const radius = Object.entries(values).find(([name]) => /bead.*radius/.test(name))![1];
  near(radius, 8, 0.05);
});

test("a formula reads the tempo, as it changes, and with it where the last tap fell in the beat", () => {
  const spot = (text: string): EntityDefinition => ({ ...LISTENER, arrangements: { row: { count: 2, steps: [], each: { bead: { kind: "disc", properties: { radius: text } } } } } });
  const world = createScene({ inputs: DEFAULT_INPUTS, beat: { bpm: 100 }, entities: { one: { definition: spot("tempo"), racks: [], position: { x: 0, y: 0 } }, two: { definition: spot("beat - tap.ago * tempo / 60"), racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  const read = (name: string) => Object.entries(world.entities[name]!.state.values).find(([key]) => /bead.*radius/.test(key))![1];
  const run = (seconds: number, hit = false) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) stepScene(world, hit && i === 0 ? [{ input: "hit", value: 1, to: ["two"] }] : [], STEP);
  };
  run(2.9);
  near(read("one"), 100, 1e-6);
  // A tenth of a second before the fifth beat, and the same however long after it is read.
  run(0.1, true);
  near(read("two"), 5 - 0.1 / 0.6, 0.03);
  run(1.3);
  near(read("two"), 5 - 0.1 / 0.6, 0.03);
  world.beat.period = 0.5;
  run(0.1);
  near(read("one"), 120, 1e-6);
});

test("a tap is judged by the nearest beat", () => {
  const { run, read } = scene({ bpm: 60 });
  run(1.9);
  run(0.3, true);
  near(read("off"), -0.2, 0.03);
  near(read("on"), 0.67, 0.05);
  run(0.8);
  run(0.3, true);
  near(read("off"), 0, 0.03);
  near(read("on"), 1, 0.05);
  run(0.2);
  run(0.1, true);
  near(Math.abs(read("off")), 1, 0.05);
  assert.equal(read("on"), 0);
  assert.equal(offBeat(3.25), 0.5);
});

test("what is heard late is judged by when it was heard", () => {
  const { world, run, read } = scene({ bpm: 60 });
  world.beat.late = 0.2;
  run(2.2);
  run(0.1, true);
  near(read("off"), 0, 0.03);
});

test("four even taps set the beat, and what follows them begins a bar", () => {
  const { world, run, read, four } = scene({ bpm: 60, setBy: "hit" });
  run(0.3);
  four(0.4);
  near(world.beat.period, 0.4, 0.001);
  near(world.beat.at % 4, 3, 0.05);
  assert.equal(read("sets"), 1);
  const bars = read("bars");
  run(0.42);
  assert.equal(read("bars"), bars + 1);
});

test("uneven taps set nothing, nor do taps where nothing may set it", () => {
  const { world, run } = scene({ bpm: 60, setBy: "hit" });
  for (const gap of [0.3, 0.7, 0.4, 0.9]) run(gap, true);
  assert.equal(world.beat.period, 1);
  const other = scene({ bpm: 60 });
  other.four(0.4);
  assert.equal(other.world.beat.period, 1);
});

test("tapping along, at its speed or twice it, keeps the beat rather than starting it over", () => {
  for (const gap of [0.51, 1.01]) {
    const { world, run } = scene({ bpm: 120, setBy: "hit" });
    run(4);
    const beats = Math.round(world.beat.at);
    for (let i = 0; i < 4; i++) run(gap, true);
    near(world.beat.period, 0.5, 0.02);
    near(world.beat.at, beats + (4 * gap) / 0.5, 0.3);
  }
});

test("the scene's own inputs are none a sound is marked with, or that comes first", () => {
  useInputs(DEFAULT_INPUTS);
  assert.ok(isOfBeat("onBeat"));
  assert.ok(!soundWords().some(isOfBeat));
  assert.deepEqual([markWords().moment, markWords().span], ["hit", "note"]);
});

test("a beat that cannot be is refused", () => {
  assert.throws(() => scene({ bpm: Number.NaN }), /beats a minute/);
  assert.throws(() => scene({ bpm: 90, bar: 0 }), /beats in a bar/);
});

test("a second finger's tap is judged as it is heard, though the first is still down", () => {
  const { world, run, read } = scene({ bpm: 60 });
  useInputs(DEFAULT_INPUTS);
  const landed = createLandings(world);
  const down = (seconds: number, ...by: string[]) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) stepScene(world, landed(by.map((one) => ({ input: "hit", value: 1, to: ["one"], by: one }))), STEP);
  };
  run(1.8);
  down(0.2, "one");
  near(read("off"), -0.4, 0.03);
  // The step it is heard in, after one of nothing: how well it was in time comes with it.
  down(2 * STEP, "one", "two");
  near(read("off"), 0, 0.04);
  near(read("on"), 1, 0.06);
  down(0.1, "one", "two");
  down(0.1, "one");
  near(read("off"), 0, 0.04);
});

test("what begins a bar puts the count on its first beat at the pace there is, though a route gave it", () => {
  const { world, run, read } = scene({ bpm: 120, barBy: "hit" });
  run(0.7);
  const bars = read("bars");
  run(STEP, true);
  assert.equal(world.beat.at, 4);
  assert.equal(read("bars"), bars + 1);
  assert.equal(world.beat.period, 0.5);
  run(0.2);
  assert.ok(world.beat.at < 5);
});

test("a beat that leans goes with whoever leads: onto their steps, and by and by at their pace", () => {
  const beat = createBeat({ bpm: 108, leansTo: "led" });
  const period = 60 / 106.5;
  let off = 0;
  for (let k = 0, next = 0; k < 60 * 120; k++) {
    const t = k / 120;
    const lands = t >= next;
    if (lands) next += period;
    stepBeat(beat, {}, [{ input: "led", value: lands ? 1 : 0 }], 1 / 120);
    if (lands && t > 45) off = Math.max(off, Math.abs(offBeat(beat.at * 4)) / 8);
  }
  assert.ok(Math.abs(60 / beat.period - 106.5) < 0.3, `${60 / beat.period}`);
  assert.ok(off < 0.03, `${off} of a beat off`);
});

test("how far off a step is told of its quarter of a beat", () => {
  const inputs = { off: { shape: "direction", beat: { tells: "off", of: "hit", per: 4 } } } as const;
  const beat = createBeat({ bpm: 60 });
  let told = 0;
  for (let k = 1; k <= 120; k++) told = stepBeat(beat, inputs, [{ input: "hit", value: k >= 96 ? 1 : 0 }], 1 / 120).find(({ input }) => input === "off")!.value;
  // At 0.8 of a beat, 0.05 after the third quarter: 0.4 of the way to half a step.
  assert.ok(Math.abs(told - 0.4) < 1e-6, `${told}`);
});

test("a scene says for itself what is missed, from the beat, the tempo and the last tap, and an arrow reads it", () => {
  const formulas = { fell: { params: [], body: "beat - tap.ago * tempo / 60" }, missed: { params: [], body: "step(1, floor(beat - 0.3) - round(fell())) * step(beat - 4, fell())" } };
  const at = { x: 0, y: 0 };
  const read = formulaRef("missed");
  const chart = { states: { fine: { name: "fine", ...at }, late: { name: "late", ...at } }, arrows: { a: { from: "fine", to: "late", over: 0.01, when: [{ read, test: ">", at: 0.5 }] }, b: { from: "late", to: "fine", over: 0.01, when: [{ read, test: "<", at: 0.5 }] } } } as const;
  const definition: EntityDefinition = { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { dot: { kind: "disc", properties: { radius: 10 } } } as unknown as NonNullable<EntityDefinition["arrangements"]>, charts: { dot: chart } };
  const world = createScene({ inputs: DEFAULT_INPUTS, beat: { bpm: 120 }, formulas, entities: { one: { definition, racks: [], position: at } } }, LIBRARY);
  const until = (beats: number, hit = false) => {
    while (world.beat.at < beats - 1e-9) stepScene(world, [], STEP);
    if (hit) stepScene(world, [{ input: "hit", value: 1, to: ["one"] }], STEP);
    return Math.round(world.entities.one!.state.nodes[`${chartRef("dot", "late")}.share`]!.output);
  };
  assert.equal(until(4.5), 0, "left alone");
  until(4.9, true);
  assert.equal(until(6.2), 0, "still time for the sixth");
  assert.equal(until(6.5), 1, "the sixth went by");
  until(7.1, true);
  assert.equal(until(8.2), 0, "tapped again");
  assert.equal(until(9.5), 1);
  assert.equal(until(12), 0, "nobody is playing");
});
