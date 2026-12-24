// The textures (web/scenes/textures.ts): what their formulas promise, at rest and as they are touched.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, evenCorner } from "../src/library/index.ts";
import { controlName, controlWritten, createScene, exposedInto, stepScene, type ArrangementRoot, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices } from "../web/ui/voices.ts";

const DT = 1 / 120;
const REACH = 440;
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
const tapAt = (x: number, y: number): Sent => [{ input: "hit", value: 1 }, { input: "hitAcross", value: x / REACH }, { input: "hitUp", value: -y / REACH }];
const dragAt = (x: number, y: number): Sent => [
  { input: "drag", value: 1 }, { input: "note", value: 1 }, { input: "finger", value: 1 },
  { input: "fingerAcross", value: x / 400 }, { input: "fingerUp", value: -y / 400 },
];
/** Where corner `k` of a free shape is. */
const corner = (v: Record<string, number>, shape: string, k: number) => {
  const even = evenCorner(v[`${shape}.corners`]!, k);
  return { x: v[`${shape}.x`]! + (even.x + v[`${shape}.x${k}`]!) * v[`${shape}.radius`]!, y: v[`${shape}.y`]! + (even.y + v[`${shape}.y${k}`]!) * v[`${shape}.radius`]! };
};
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Each scene's group, how many copies it has, and the shapes of one. */
const MADE = {
  current: { group: "bands", count: 81, shape: "band" },
  pelt: { group: "hairs", count: 360, shape: "hair" },
  tissue: { group: "cells", count: 80, shape: "cell" },
  loom: { group: "cords", count: 126, shape: "warp under" },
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
    const property = name === "pelt" ? "angle" : name === "fault" ? "y3" : "y1";
    assert.equal(typeof controlWritten(group, root, controlName.each(group, [], shape), property, LIBRARY), "string", name);
  }
});

test("every texture covers what is seen, stays finite, and answers a tap, a hold and a drag", () => {
  const SHOWS = ["x", "y", "angle", "y1", "y2", "y3", "x1", "x2", "fill.l"];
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
    const places = Array.from({ length: count }, (_, i) => rest[`${group} ${i + 1} ${shape}.x`]).filter((x): x is number => x !== undefined);
    assert.ok(Math.min(...places) < -125 && Math.max(...places) > 125, `${name}: ${Math.min(...places)} to ${Math.max(...places)}`);
  }
});

test("tissue: cells side by side share a corner wherever it goes, with the same wall between", () => {
  const { run, read } = start("tissue");
  for (const act of [[], tapAt(0, 0)] as Sent[]) {
    run(0.05, act);
    run(0.3);
    const v = read();
    // In a row, a cell's corners on the right are its neighbour's on the left, each drawn in 3 pixels from the one they share.
    for (const [right, left] of [[5, 1], [4, 2]] as const) {
      const wall = apart(corner(v, "cells 36 cell", right), corner(v, "cells 37 cell", left));
      assert.ok(Math.abs(wall - 3 * Math.sqrt(3)) < 0.01, `${wall}`);
    }
  }
});

test("current: a band's pieces meet, folded, held and parted by a finger", () => {
  const { run, read } = start("current");
  for (const signals of [[], HOLD, dragAt(30, 20)] as Sent[]) {
    run(1.5, signals);
    const v = read();
    // Column by column: each piece ends less than two pixels past where the next begins.
    for (let row = 0; row < 27; row++) for (const column of [0, 1]) {
      const [a, b] = [`bands ${row * 3 + column + 1} band`, `bands ${row * 3 + column + 2} band`];
      for (const [end, begin] of [[5, 2], [6, 1]] as const) assert.ok(apart(corner(v, a, end), corner(v, b, begin)) < 4, `${a}: ${apart(corner(v, a, end), corner(v, b, begin))}`);
    }
  }
});

test("loom: at every crossing one cord goes over and the other under, turn about", () => {
  const { read } = start("loom");
  const v = read();
  const has = (i: number, shape: string) => v[`cords ${i} ${shape}.x`] !== undefined;
  for (let k = 0; k < 63; k++) {
    const warped = ((k % 7) + Math.floor(k / 7)) % 2 === 1;
    // Its copies come in two passes, the second drawn over the first.
    assert.deepEqual([has(k + 1, "warp under"), has(k + 1, "weft under"), has(k + 64, "warp over"), has(k + 64, "weft over")], [warped, !warped, !warped, warped], `crossing ${k + 1}`);
  }
});

test("fault: its shards invert what they cross, turn seldom, and a slab slips less than once a second", () => {
  const { definition, run, read } = start("fault");
  const shards = definition.arrangements!.shards as ArrangementRoot;
  assert.equal((shards as { path?: { blend?: string } }).path?.blend, "difference");
  let before = read();
  const slips = new Array<number>(28).fill(0);
  for (let k = 0; k < 10 * 120; k++) {
    run(DT);
    const now = read();
    for (let row = 0; row < 28; row++) {
      const step = Math.abs(now[`pleats ${row * 5 + 1} pleat.x`]! - before[`pleats ${row * 5 + 1} pleat.x`]!);
      // A whole pleat's step is its going round, not seen.
      if (step > 1 && step < 103) slips[row]!++;
    }
    before = now;
  }
  assert.ok(Math.max(...slips) <= 10 && Math.max(...slips) >= 2, `${slips}`);
});

test("a touch is told from a reach that nothing in a texture changes", () => {
  for (const name of NAMES) {
    const { run, read } = start(name);
    for (const act of [[], HOLD, dragAt(60, 60)] as Sent[]) {
      run(1.5, act);
      const v = read();
      assert.equal(v["edge.x"], REACH, name);
    }
  }
});
