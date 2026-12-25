// What was played, remembered on the scene's beat (src/scene/bars.ts): one
// memory, read by each shape for what reached it and by any for the whole.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, isSceneSettled, stepOf, stepScene, type EntityDefinition, type Scene, type SceneDefinition, type Signal, type SoundHeard } from "../src/scene/index.ts";
import { chartBy } from "../web/scenes/build.ts";
import { BAR_STEPS, DEFAULT_INPUTS, HEARD, isOfBeat, PLAYED_BAR, soundWords, useInputs } from "../web/vocabulary.ts";

const DT = 1 / 120;
const TOLD = Object.keys({ ...PLAYED_BAR, ...BAR_STEPS });
/** A disc that writes down all it is told: a property an input. */
const LISTENER: EntityDefinition = {
  components: { disc: { kind: "disc", properties: { radius: { rest: 20 } } } },
  properties: {},
  nodes: Object.fromEntries([...TOLD, "hit"].map((input) => [`its ${input}`, { op: "add", a: input, b: 0 }])),
  links: [],
  exposes: { properties: ["disc.radius"], events: {} },
};
const PLAIN: SceneDefinition = {
  beat: { bpm: 120 },
  inputs: { ...DEFAULT_INPUTS, ...BAR_STEPS },
  entities: { left: { definition: LISTENER, racks: [], position: { x: -100, y: 0 } }, right: { definition: LISTENER, racks: [], position: { x: 100, y: 0 } } },
};
interface Hit { readonly beat: number; readonly on?: string; readonly sound?: SoundHeard; readonly y?: number; readonly value?: number }

/** `hits` by the beat each lands on, for `beats` of it; what is read as it ends, and every step where `each` is asked. */
function play(hits: readonly Hit[], beats: number, scene: SceneDefinition = PLAIN, each?: (world: Scene, beat: number) => void) {
  const world = createScene(scene, LIBRARY);
  const read = (input: string, on = "left") => world.entities[on]!.state.nodes[`its ${input}`]!.output;
  for (let k = 1; k * DT * 2 <= beats + 1e-9; k++) {
    const now = (k - 1) * DT * 2;
    const signals: Signal[] = hits.flatMap(({ beat, on, sound, y, value = 0.8 }, i) => (now < beat || now >= beat + (sound === undefined ? 0.1 : DT * 2 - 1e-9) ? [] : [{ input: "hit", value, ...(on === undefined ? {} : { to: [on] }), ...(sound === undefined ? { by: `finger ${i}` } : { sound }), ...(y === undefined ? {} : { place: { x: 0, y } }) }]));
    stepScene(world, signals, DT);
    each?.(world, now + DT * 2);
  }
  return { world, read };
}
const bars = (steps: readonly number[], from: number, to: number, more: Partial<Hit> = { on: "left" }): Hit[] => Array.from({ length: to - from }, (_, bar) => steps.map((step) => ({ ...more, beat: (from + bar) * 4 + step / 4 }))).flat();
const near = (is: number, to: number, by = 0.03) => assert.ok(Math.abs(is - to) < by, `${is}, not ${to}`);

test("bars: the same bar again is like the last; as many taps elsewhere are not", () => {
  near(play(bars([0, 3, 6, 10], 0, 2), 7.9).read("barLike"), 1);
  near(play([...bars([0, 3, 6, 10], 0, 1), ...bars([1, 5, 8, 13], 1, 2)], 7.9).read("barLike"), 0);
  assert.equal(play(bars([0], 0, 2), 7.9).read("barLike"), 0, "one tap is no rhythm");
  assert.equal(play(bars([0, 4, 8, 12], 0, 1), 3.9).read("barLike"), 0, "nor the first bar like any");
});

test("bars: how busy one is, how far off the beat, and whether it rises", () => {
  const four = play(bars([0, 4, 8, 12], 0, 2), 7.9);
  assert.deepEqual([four.read("barBusy"), four.read("barOff"), four.read("barRising")], [0.25, 0, 0.5]);
  // Offbeats over a beat that is there jump none; pushed ahead of beats that are not, they do.
  assert.equal(play(bars([0, 2, 4, 6, 8, 10, 12, 14], 0, 2), 7.9).read("barOff"), 0);
  assert.equal(play(bars([0, 3, 6, 11], 0, 2), 7.9).read("barOff"), 0.75);
  assert.equal(play([...bars([0, 8], 0, 1), ...bars([0, 2, 4, 6, 8, 10], 1, 2)], 7.9).read("barRising"), 1);
  assert.equal(play([...bars([0, 4, 8, 12], 0, 1), ...bars([0, 8], 1, 2)], 7.9).read("barRising"), 0.25);
});

test("bars: each shape has what reached it, and the scene has all", () => {
  const { read } = play([...bars([0, 8], 0, 2), ...bars([4, 12], 0, 2, { on: "right" })], 7.9);
  assert.deepEqual([read("barBusy"), read("barBusy", "right"), read("sceneBusy"), read("sceneBusy", "right")], [0.125, 0.125, 0.25, 0.25]);
  // The same rhythm on another shape is less like.
  const moved = play([...bars([0, 6, 8], 0, 1), ...bars([0, 6, 8], 1, 2, { on: "right" })], 7.9);
  assert.ok(moved.read("sceneLike") < 0.6 && moved.read("sceneLike") > 0.2, `${moved.read("sceneLike")}`);
});

test("bars: a sound is remembered for what it was like, and which it was; a finger by where it landed", () => {
  const kick: SoundHeard = { of: "kick", loud: 0.9, high: 0, rough: 0.1 };
  const hat: SoundHeard = { of: "hat", loud: 0.4, high: 1, rough: 0.9 };
  const { read, world } = play([{ beat: 0, sound: kick }, { beat: 1, sound: hat }, { beat: 2, on: "left", y: -270 }, { beat: 3, on: "left", y: 0 }], 3.9);
  const step = (at: number) => Math.floor(read("barHighs") / 8 ** at) % 8;
  assert.deepEqual([0, 4, 8, 12, 2].map(step), [1, 7, 7, 4, 0]);
  assert.deepEqual(world.bars.landed.map(({ what }) => what), ["kick", "hat", "left", "left"]);
  assert.deepEqual([read("lastHigh"), read("lastLoud")], [0.5, 0.8]);
  assert.equal(stepOf("barHighs", "i"), "(floor(barHighs / 8 ^ (i)) % 8)");
  // Two sounds at once are both kept, and the louder is the one seen.
  const both = play([{ beat: 0, sound: hat }, { beat: 0, sound: kick }], 0.5);
  assert.equal(both.world.bars.landed.length, 2);
  assert.equal(both.read("barHighs"), 1);
  // Another sound on the same steps is half as like.
  const same = play([...bars([0, 6, 8], 0, 1, { sound: kick }), ...bars([0, 6, 8], 1, 2, { sound: kick })], 7.9).read("sceneLike");
  const other = play([...bars([0, 6, 8], 0, 1, { sound: kick }), ...bars([0, 6, 8], 1, 2, { sound: hat })], 7.9).read("sceneLike");
  assert.ok(same > 0.95 && other < 0.6, `${same} ${other}`);
});

test("bars: a bar is heard to its end once, half a step past it, and by the ear where sound is late", () => {
  const heard: number[] = [];
  play([], 12.1, PLAIN, (world, beat) => world.entities.left!.state.nodes["its barHeard"]!.output > 0 && heard.push(beat));
  assert.deepEqual(heard.map((beat) => Math.round(beat * 8) / 8), [3.875, 7.875, 11.875]);
  // Tapped with what was heard, a tenth of a second late, it is on its step still.
  const late = play(bars([0, 4, 8, 12], 0, 2).map((hit) => ({ ...hit, beat: hit.beat + 0.2 })), 8, PLAIN, (world) => (world.beat.late = 0.1));
  assert.deepEqual(late.world.bars.landed.map(({ step }) => step).slice(-4), [16, 20, 24, 28]);
});

test("bars: four taps that set another beat are its first bar", () => {
  const { read, world } = play([0, 1.5, 3, 4.5].map((beat) => ({ beat: beat + 0.7, on: "left" })), 5.4, { ...PLAIN, beat: { bpm: 120, setBy: "hit" } });
  near(60 / world.beat.period, 80, 1);
  const steps = world.bars.landed.map(({ step }) => step);
  assert.deepEqual(steps.map((step) => step - steps[0]!), [0, 4, 8, 12]);
  assert.equal(steps[0]! % 16, 0);
  assert.equal(read("barOff"), 0);
});

test("bars: nothing is remembered where nobody listens, and what is goes in two bars", () => {
  const deaf: SceneDefinition = { ...PLAIN, entities: { left: { definition: { ...LISTENER, nodes: { "its hit": { op: "add", a: "hit", b: 0 } } }, racks: [], position: { x: 0, y: 0 } } } };
  assert.equal(play(bars([0, 4], 0, 2), 7).world.bars.landed.length, 4);
  assert.equal(play(bars([0, 4], 0, 2), 7, deaf).world.bars.landed.length, 0);
  const { world, read } = play(bars([0, 4, 8, 12], 0, 40), 160);
  assert.ok(world.bars.landed.length <= 9, `${world.bars.landed.length}`);
  near(read("barLike"), 1);
  const left = play(bars([0, 4], 0, 1), 12);
  assert.equal(left.world.bars.landed.length, 0);
  assert.ok(isSceneSettled(left.world));
});

test("bars: a state's arrow reads them as it reads a tap", () => {
  const chart = chartBy({ waits: { at: [0, 0], goes: [{ to: "keeps", all: true, when: [{ read: "sceneLike", test: ">", at: 0.6 }, { read: "barHeard", test: ">", at: 0.5 }] }] }, keeps: { at: [200, 0] } });
  const scene: SceneDefinition = { ...PLAIN, entities: { left: { definition: { ...LISTENER, charts: { "": chart } }, racks: [], position: { x: 0, y: 0 } } } };
  let at: number | undefined;
  play(bars([0, 3, 8], 0, 3), 12, scene, (world, beat) => {
    if (at === undefined && Object.values(world.entities.left!.state.nodes).some(({ group }) => group?.phase === "keeps")) at = beat;
  });
  near(at!, 7.9, 0.05);
});

test("bars: they are the scene's own to give, not a sound's, and what the ear tells is as it was", () => {
  useInputs({ ...DEFAULT_INPUTS, ...BAR_STEPS, ...HEARD });
  assert.ok(TOLD.every(isOfBeat));
  assert.ok(!soundWords().some(isOfBeat));
  useInputs(DEFAULT_INPUTS);
});
