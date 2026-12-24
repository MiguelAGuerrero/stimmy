// The textures (web/scenes/textures.ts): what their formulas promise, at rest and as they are touched.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_FAR, LIBRARY, RIBBON_POINTS } from "../src/library/index.ts";
import { controlName, controlWritten, createScene, exposedInto, stepScene, type ArrangementRoot, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices } from "../web/ui/voices.ts";

const DT = 1 / 120;
type Sent = readonly Omit<Signal, "to">[];
const start = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const run = (seconds: number, signals: Sent = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [name] })), DT);
  };
  run(DT);
  const read = () => ({ ...exposedInto(world, name, {}) }) as Record<string, number>;
  return { definition: world.entities[name]!.definition, run, read };
};
const HOLD: Sent = [{ input: "note", value: 1 }];
/** A tap `x` across and `y` down from the middle, and a finger dragged there, in pixels. */
const tapAt = (x: number, y: number): Sent => [{ input: "hit", value: 1 }, { input: "tapAcross", value: x / FINGER_FAR }, { input: "tapUp", value: -y / FINGER_FAR }];
const dragAt = (x: number, y: number): Sent => [
  { input: "drag", value: 1 }, { input: "note", value: 1 }, { input: "finger", value: 1 },
  { input: "fingerAcross", value: x / FINGER_FAR }, { input: "fingerUp", value: -y / FINGER_FAR },
];
/** Each scene's group, how many copies it has, and the shapes of one. */
const MADE = {
  current: { group: "bands", count: 28, shape: "band" },
  pelt: { group: "hairs", count: 324, shape: "hair" },
  tissue: { group: "cells", count: 91, shape: "cell" },
  loom: { group: "over", count: 88, shape: "cord" },
  fault: { group: "pleats", count: 140, shape: "pleat" },
} as const;
const NAMES = Object.keys(MADE) as (keyof typeof MADE)[];

/** The most any copy's number moves from one reading to another, by how near the copy is to a place. */
const moved = (name: keyof typeof MADE, was: Record<string, number>, now: Record<string, number>, properties: readonly string[]) => {
  const { group, count } = MADE[name];
  let most = 0;
  for (const [key, value] of Object.entries(now)) {
    const found = /^(\S+) (\d+) .*\.([^.]+(?:\.[lch])?)$/.exec(key);
    if (found && found[1] === group && +found[2]! <= count && properties.some((p) => key.endsWith(`.${p}`))) most = Math.max(most, Math.abs(value - was[key]!));
  }
  return most;
};

test("every texture has a voice, and its shapes' values open as formulas", () => {
  for (const name of NAMES) {
    const { definition } = start(name);
    assert.ok(playedVoicesOf(definition).length > 0, name);
    assert.deepEqual(strayVoices(definition), [], name);
    const { group, shape } = MADE[name];
    const root = definition.arrangements![group] as ArrangementRoot;
    const property = { current: "rise", pelt: "radius", tissue: "fill.h", loom: "rise", fault: "tall" }[name];
    assert.equal(typeof controlWritten(group, root, controlName.each(group, [], shape), property, LIBRARY), "string", name);
  }
});

test("every texture covers what is seen, stays finite, and answers a tap, a hold and a drag", () => {
  const SHOWS = ["x", "y", "angle", "rise3", "rise7", "rise11", "width", "tall", "fill.h", "fill.l"];
  for (const name of NAMES) {
    const [still, tapped, held, dragged] = [start(name), start(name), start(name), start(name)];
    for (const one of [still, tapped, held, dragged]) one.run(1);
    tapped.run(0.05, tapAt(40, -30));
    tapped.run(0.25);
    held.run(2, HOLD);
    dragged.run(2, dragAt(40, -30));
    still.run(0.3);
    const rest = still.read();
    assert.ok(moved(name, rest, tapped.read(), SHOWS) > 0.05, `${name}: a tap`);
    still.run(1.7);
    const later = still.read();
    assert.ok(moved(name, later, held.read(), SHOWS) > 0.05, `${name}: a hold`);
    assert.ok(moved(name, held.read(), dragged.read(), SHOWS) > 0.05, `${name}: a drag, beside a hold`);
    for (const one of [tapped, held, dragged]) for (const [key, value] of Object.entries(one.read())) assert.ok(Number.isFinite(value), `${name}: ${key}`);
    const { group, count, shape } = MADE[name];
    const places = Array.from({ length: count }, (_, i) => rest[`${group} ${i + 1} (pivot).x`] ?? rest[`${group} ${i + 1} ${shape}.x`]).filter((x): x is number => x !== undefined);
    assert.ok(name === "current" || (Math.min(...places) < -125 && Math.max(...places) > 125), `${name}: ${Math.min(...places)} to ${Math.max(...places)}`);
  }
});

test("loom: a piece laid over a crossing lies on its cord", () => {
  const { run, read } = start("loom");
  run(1, dragAt(30, 20));
  const v = read();
  /** How far across the ribbon `name` is where its cord is `y` down the screen: turned a quarter, less is right. */
  const across = (name: string, y: number) => {
    const s = ((y - v[`${name}.y`]!) / v[`${name}.radius`]! + 1) / 2 * (RIBBON_POINTS.rise - 1);
    const k = Math.min(RIBBON_POINTS.rise - 2, Math.max(0, Math.floor(s)));
    const [a, b] = [v[`${name}.rise${k + 1}`]!, v[`${name}.rise${k + 2}`]!];
    return v[`${name}.x`]! - (a + (b - a) * (s - k));
  };
  const pieces = Object.keys(v).flatMap((key) => /^over (\d+) cord\.radius$/.exec(key)?.[1] ?? []).map(Number);
  assert.equal(pieces.length, 44, "every other crossing");
  for (const n of pieces) {
    const [piece, whole] = [`over ${n} cord`, `warps ${((n - 1) % 8) + 1} cord`];
    if (Math.abs(v[`${piece}.y`]!) > 250) continue;
    const y = v[`${piece}.y`]!;
    assert.ok(Math.abs(across(piece, y) - across(whole, y)) < 3, `${piece}: ${across(piece, y)} and ${across(whole, y)}`);
  }
});

test("fault: its shards invert what they cross", () => {
  assert.equal(start("fault").definition.arrangements!.shards!.path!.blend, "difference");
});
