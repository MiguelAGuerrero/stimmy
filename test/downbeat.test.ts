// Downbeat (docs/downbeat.md): a rhythm that is kept builds to a drop the next
// tap sets off, and the drop is of what was played; what is no rhythm, or is
// left, is not one.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type Signal } from "../src/scene/index.ts";
import { DOWNBEAT, PHASES } from "../web/scenes/downbeat.ts";

const DT = 1 / 120;
interface Told { readonly name: string; readonly t: number; readonly values: Readonly<Record<string, number>> }

/** Four even taps from half a second in, then `steps` of every bar, each off by `sway` seconds one way or the other, until `stops`. */
function played({ bpm = 120, steps, seconds, stops = seconds, sway = 0.015, taps }: { bpm?: number; steps: readonly number[]; seconds: number; stops?: number; sway?: number; taps?: readonly number[] }) {
  const world = createScene(DOWNBEAT, LIBRARY);
  const read = (node: string) => world.entities.wheel!.state.nodes[node]!.output;
  const beat = 60 / bpm;
  const all: number[] = taps !== undefined ? [...taps] : [0, 1, 2, 3].map((k) => 0.5 + k * beat);
  if (taps === undefined) for (let bar = 1; 0.5 + bar * 4 * beat < stops; bar++) all.push(...steps.map((step, k) => 0.5 + (bar * 4 + step / 4) * beat + sway * [0, 1, -1, 0.5][(k + bar) % 4]!));
  const told: Told[] = [];
  const energy: number[] = [];
  const lit: number[] = [];
  for (let k = 0; k < seconds / DT; k++) {
    const t = k * DT;
    const signals: Signal[] = all.some((at) => t >= at && t < at + 0.05) ? [{ input: "hit", value: 0.8, to: ["wheel"], by: "one" }] : [];
    for (const { name, values } of stepScene(world, signals, DT).events) told.push({ name, t, values });
    energy.push(read("energy"));
    if (read("lights") > 0) lit.push(t);
  }
  const phases = told.filter(({ name }) => name === "phase");
  return { world, read, told, energy, lit, phases, drop: phases.find(({ values }) => values.phase === PHASES.drop), count: (name: string, from = 0, to = seconds) => told.filter((it) => it.name === name && it.t >= from && it.t < to).length };
}

test("downbeat: a rhythm kept builds to a breath of quiet, and the tap after it is the drop, then a release", () => {
  const { phases, drop, count, told } = played({ steps: [0, 4, 8, 12], seconds: 48 });
  assert.deepEqual(phases.slice(0, 4).map(({ values }) => values.phase), [PHASES.breath, PHASES.drop, PHASES.release, PHASES.building]);
  const breath = phases[0]!.t;
  // No sooner than four bars of building after the count in.
  assert.ok(breath > 10 && breath < 30, `${breath}`);
  assert.equal(count("kicked", breath + DT, drop!.t), 0, "nothing beats in the breath");
  assert.ok(count("clicked", breath, drop!.t) > 0, "and a tap in it only clicks");
  // Sound, picture and tap are of one step.
  for (const name of ["dropped", "played", "kicked"]) assert.ok(told.some((it) => it.name === name && it.t === drop!.t), name);
  assert.ok(Math.abs(phases[2]!.t - drop!.t - 16) < 0.6, "eight bars");
});

test("downbeat: the drop's beat is of what was played", () => {
  const kind = (steps: readonly number[], seconds = 34) => {
    const { drop } = played({ steps, seconds });
    assert.ok(drop !== undefined, `${steps} dropped`);
    return drop.values.broken ? "broken" : drop.values.heavy ? "heavy" : "floor";
  };
  assert.equal(kind([0, 4, 8, 12]), "floor");
  assert.equal(kind([0, 2, 4, 6, 8, 10, 12, 14]), "floor");
  assert.equal(kind([0, 3, 6, 8, 11, 14]), "broken");
  assert.equal(kind([0, 4, 10], 45), "heavy");
});

test("downbeat: its tune is the bar that was played", () => {
  const { told, drop, read } = played({ steps: [0, 3, 6, 8, 11, 14], seconds: 30 });
  const motif = read("latest");
  assert.deepEqual(Array.from({ length: 16 }, (_, step) => step).filter((step) => Math.floor(motif / 8 ** step) % 8 > 0), [0, 3, 6, 8, 11, 14]);
  const first = told.filter(({ name, t }) => name === "led" && t >= drop!.t && t < drop!.t + 1.97).map(({ t }) => Math.round((t - drop!.t) / 0.125));
  assert.deepEqual(first, [0, 3, 6, 8, 11, 14]);
});

test("downbeat: left alone the energy goes, and taps that keep no rhythm hardly bring any", () => {
  const left = played({ steps: [0, 4, 8, 12], seconds: 24, stops: 9 });
  assert.ok(Math.max(...left.energy) > 0.2);
  assert.equal(left.read("energy"), 0);
  assert.equal(left.drop, undefined);
  // As many taps as four to a bar, but anywhere.
  let at = 0.5;
  const taps = Array.from({ length: 70 }, (_, k) => (at += 0.22 + 0.6 * ((k * 0.61803) % 1)));
  const loose = played({ steps: [], taps, seconds: 36 });
  assert.equal(loose.drop, undefined);
  assert.ok(Math.max(...loose.energy) < 0.6, `${Math.max(...loose.energy)}`);
});

test("downbeat: a breath nobody answers lets go", () => {
  const { phases } = played({ steps: [0, 4, 8, 12], seconds: 48 });
  const again = played({ steps: [0, 4, 8, 12], seconds: phases[0]!.t + 13, stops: phases[0]!.t });
  assert.deepEqual(again.phases.map(({ values }) => values.phase), [PHASES.breath, PHASES.building]);
});

test("downbeat: a drop begins a bar of the scene's own beat, for all that go by it", () => {
  const { drop } = played({ steps: [0, 4, 8, 12], seconds: 30 });
  const { world } = played({ steps: [0, 4, 8, 12], seconds: drop!.t + 0.05 });
  assert.ok(world.beat.at % 4 < 0.2, `${world.beat.at}`);
});

test("downbeat: the whole window lights less than three times in any second, at a quick pace too", () => {
  for (const [bpm, seconds] of [[190, 27], [120, 30]] as const) {
    const { lit, drop, count } = played({ bpm, steps: [0, 4, 8, 12], seconds, sway: 0 });
    assert.ok(drop !== undefined, `${bpm} dropped`);
    assert.ok(count("kicked", drop.t) > lit.length, "a kick is heard each time, seen or not");
    assert.ok(lit.length > 5, `${lit.length}`);
    for (const at of lit) assert.ok(lit.filter((t) => t >= at && t < at + 1).length <= 2, `${bpm}: ${lit}`);
  }
});

test("downbeat: played by hand, a little slower than the four that set it, three taps to a bar still build", () => {
  const beat = 60 / 108;
  const steps = [0, 4, 10];
  const taps = [0, 1, 2, 3].map((k) => 0.5 + k * beat);
  for (let bar = 1; bar < 18; bar++) taps.push(...steps.map((step, k) => 0.5 + (bar * 4 + step / 4) * beat * 1.01 + 0.03 * [0.4, -0.9, 0.7, -0.2, 1, -0.6, 0.1][(bar * 3 + k) % 7]!));
  const { drop } = played({ steps, taps, seconds: 39 });
  assert.equal(drop?.values.heavy, 1);
});

test("downbeat: a sound stands on the wheel as high as it is, and builds to a drop as a tap does", () => {
  const world = createScene(DOWNBEAT, LIBRARY);
  const [kick, hat] = [{ of: "kick", loud: 0.9, high: 0, rough: 0 }, { of: "hat", loud: 0.5, high: 1, rough: 1 }];
  for (let k = 0; k < 4.1 / DT; k++) stepScene(world, k >= 60 && (k - 60) % 60 === 0 ? [{ input: "hit", value: 0.9, sound: (k - 60) % 120 === 0 ? kick : hat }] : [], DT);
  const wheel = world.entities.wheel!.state.nodes.wheel!.output;
  assert.deepEqual([0, 4, 8, 12].map((step) => Math.floor(wheel / 8 ** step) % 8), [1, 7, 1, 7]);
  // Kept up, they build and drop as taps do.
  let dropped = false;
  for (let k = 492; !dropped && k < 32 / DT; k++) dropped = stepScene(world, (k - 60) % 60 === 0 ? [{ input: "hit", value: 0.9, sound: (k - 60) % 120 === 0 ? kick : hat }] : [], DT).events.some(({ name }) => name === "dropped");
  assert.ok(dropped);
});
