// What a layout gives each of its slots, along curves (src/scene/given.ts, curves.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { ALONG, createScene, curveAt, expandRepeats, evaluate, exposedInto, givenEach, hearsOf, readings, stepScene, type Across, type ArrangementRoot, type EntityDefinition, type Gives, type Made, type Reach } from "../src/scene/index.ts";
import { heightAt, topsOf } from "../web/ui/slot-tops.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const LAYOUTS: Readonly<Record<string, object>> = {
  row: { use: "row", knobs: { width: 240, height: 200 } },
  column: { use: "column", knobs: { width: 240, height: 200 } },
  cells: { use: "cells", knobs: { width: 240, height: 200, columns: 3 } },
  stack: { use: "stack", knobs: { width: 240, height: 200 } },
  ring: { use: "ring", knobs: { radius: 100 } },
  spiral: { use: "spiral" },
  line: { use: "line", knobs: { length: 300 } },
  scatter: { use: "scatter" },
};
const entity = (root: object, racks: object = {}): EntityDefinition =>
  expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: root as ArrangementRoot }, racks } as unknown as EntityDefinition, LIBRARY);
const group = (layout: string, gives: Gives, held: Made = { use: "rectangle", fit: "fill" }, more: object = {}, count = 6) => entity({ count, steps: [LAYOUTS[layout]!], each: { d: held }, gives, ...more });
const rest = (definition: EntityDefinition, component: string, property: string) => (definition.components![component]!.properties![property] as { rest: number } | undefined)?.rest;
const RISE: Across = { along: "order", points: [{ at: 0, value: 0.2 }, { at: 1, value: 1 }] };
const close = (a: number, b: number, said = "") => assert.ok(Math.abs(a - b) < 1e-6, `${said} ${a} is not ${b}`);

test("a curve goes from point to point by each one's curve, and stays at its ends", () => {
  const points = [{ at: 0.2, value: 1, curve: "in" as const }, { at: 0.6, value: 3 }, { at: 1, value: 0 }];
  assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 2].map((at) => +curveAt(points, at)!.toFixed(6)), [1, 1, 1.5, 3, 1.5, 0, 0]);
});

test("every look is given to every slot of any layout, whatever it is laid out by", () => {
  const each = (curve: Across["points"]): Across => ({ along: "order", points: curve });
  const all: Gives = {
    height: RISE, width: each([{ at: 0, value: 1 }, { at: 1, value: 0.5 }]), turn: each([{ at: 0, value: 0 }, { at: 1, value: 90 }]),
    scale: each([{ at: 0, value: 1 }, { at: 1, value: 2 }]), hue: each([{ at: 0, value: 0 }, { at: 1, value: 300 }]), opacity: each([{ at: 0, value: 1 }, { at: 1, value: 0 }]),
  };
  for (const layout of Object.keys(LAYOUTS)) {
    const [plain, given] = [group(layout, {}), group(layout, all)];
    for (let i = 0; i < 6; i++) {
      const [u, name] = [i / 5, `g ${i + 1} d`];
      const was = (key: string, otherwise: number) => rest(plain, name, key) ?? otherwise;
      close(rest(given, name, "tall")!, was("tall", 1) * (0.2 + 0.8 * u), `${layout} height`);
      close(rest(given, name, "stretch")!, was("stretch", 1) * (1 - 0.5 * u), `${layout} width`);
      close(rest(given, name, "angle")!, was("angle", 0) + 90 * u, `${layout} turn`);
      close(rest(given, name, "scale")!, was("scale", 1) * (1 + u), `${layout} scale`);
      close(rest(given, name, "fill.h")!, 300 * u, `${layout} hue`);
      close(rest(given, name, "opacity")!, 1 - u, `${layout} opacity`);
      close(rest(given, name, "x")!, was("x", 0), `${layout} x`);
    }
  }
});

test("a grid is read across, down and from its middle by where its copies are, not by their order", () => {
  const spots = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), u: i / 8 }));
  assert.deepEqual(readings("across", spots), [0, 0.5, 1, 0, 0.5, 1, 0, 0.5, 1]);
  assert.deepEqual(readings("down", spots), [0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1]);
  const middle = readings("middle", spots);
  assert.equal(middle[4], 0);
  assert.deepEqual([0, 2, 6, 8].map((i) => middle[i]), [1, 1, 1, 1]);
  const cells = group("cells", { height: { along: "across", points: [{ at: 0, value: 0.2 }, { at: 1, value: 1 }] } });
  const tall = [1, 2, 3, 4, 5, 6].map((i) => rest(cells, `g ${i} d`, "tall")!);
  close(tall[0]!, 0.2); close(tall[1]!, 0.6); close(tall[2]!, 1); close(tall[3]!, 0.2);
});

test("every reading of any spots is from 0 to 1: one alone, all in one place, a ring", () => {
  const ring = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), y: Math.sin((i * Math.PI) / 4), u: i / 7 }));
  for (const spots of [[{ x: 3, y: 4, u: 0 }], [0, 1, 2].map((i) => ({ x: 5, y: 5, u: i / 2 })), ring]) {
    for (const along of ALONG) for (const tap of [0, 1, 9]) {
      const all = readings(along, spots, { x: 50, y: -3, tap });
      assert.ok(all.length === spots.length && all.every((v) => v >= 0 && v <= 1), `${along}: ${all}`);
    }
  }
  // All of a ring as far from its middle: halfway along it is the middle.
  assert.ok(readings("middle", ring)[0] === 1 && readings("middle", ring)[7] === 1 && readings("middle", ring)[3]! < 0.2);
  assert.deepEqual(givenEach({ along: "order", points: [{ at: 0, value: 0, curve: "wobble", wobble: { cycles: 1, depth: 9, damping: 0 } }, { at: 1, value: 0 }] }, ring, { min: 0, max: 1 }).every((v) => v >= 0 && v <= 1), true);
});

test("what stands at the bottom of its slot stays there as its height changes; in the middle, in the middle", () => {
  for (const [align, base] of [[[0, 1], 100], [[0, -1], -100], [undefined, 0]] as const) {
    const held = { use: "square", fit: "fill", ...(align === undefined ? {} : { align }) } as Made;
    const definition = group("row", { height: RISE }, held);
    const plain = group("row", {}, held);
    const full = rest(plain, "g 1 d", "radius")! * (rest(plain, "g 1 d", "tall") ?? 1) * Math.SQRT1_2;
    const edge = (i: number) => rest(definition, `g ${i} d`, "y")! + Math.sign(base) * rest(definition, `g ${i} d`, "tall")! * full;
    if (base === 0) assert.ok([1, 3, 6].every((i) => Math.abs(rest(definition, `g ${i} d`, "y")! - rest(plain, `g ${i} d`, "y")!) < 1e-6));
    else assert.ok([1, 3, 6].every((i) => Math.abs(edge(i) - edge(6)) < 1), `${[1, 3, 6].map(edge)}`);
  }
});

test("a layout in a slot is given what a shape is: a room as high, a hue and an opacity for all of it", () => {
  const inner = { count: 2, steps: [{ use: "column", knobs: { gap: 0 } }], each: { b: { use: "rectangle", fit: "fill" } }, fit: "fill" } as unknown as Made;
  const [plain, given] = [group("row", {}, inner), group("row", { height: RISE, hue: 40, opacity: 0.5 }, inner)];
  const high = (d: EntityDefinition, i: number) => Math.abs(rest(d, `g ${i} d 2 b`, "y")! - rest(d, `g ${i} d 1 b`, "y")!);
  close(high(given, 6), high(plain, 6));
  close(high(given, 1), high(plain, 1) * 0.2);
  assert.equal(rest(given, "g 3 d 1 b", "fill.h"), 40);
  assert.equal(rest(given, "g 3 d (slot)", "opacity"), 0.5);
  // With no room to go by, its copies are that much closer.
  const ring = { count: 4, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { b: { use: "circle" } } } as unknown as Made;
  const flat = group("ring", { height: 0.5 }, ring);
  const ys = [1, 2, 3, 4].map((i) => rest(flat, `g 1 d ${i} b`, "y")!);
  close(Math.max(...ys) - Math.min(...ys), 20);
});

test("what has its own does not take its layout's; what a layout inside gives is over what it is given", () => {
  const definition = entity({ count: 4, steps: [LAYOUTS.row], gives: { height: 0.5, hue: 100, turn: 30, opacity: 0.5 }, each: { a: { use: "rectangle", fit: "fill" }, b: { use: "rectangle", fit: "fill", own: ["height", "hue", "turn", "opacity"] } } });
  assert.deepEqual(["tall", "fill.h", "angle", "opacity"].map((key) => rest(definition, "g 2 a", key)), [0.5, 100, 30, 0.5]);
  assert.deepEqual(["tall", "fill.h", "angle", "opacity"].map((key) => rest(definition, "g 2 b", key)), [undefined, undefined, 0, undefined]);
  const nested = group("row", { hue: 100 }, { count: 2, steps: [{ use: "column" }], gives: { hue: 200 }, each: { b: { use: "circle", fit: "fit" } }, fit: "fill" } as unknown as Made);
  assert.equal(rest(nested, "g 1 d 1 b", "fill.h"), 200);
});

test("a delay and a strength for each copy, by where it is touched and by chance", () => {
  const copies = [0, 1, 2, 3, 4].map((i) => ({ x: i * 10, y: 0, i, n: 5, t: i / 5, u: i / 4, hash: 0 }));
  const ramp = (to: number): Across["points"] => [{ at: 0, value: 0 }, { at: 1, value: to }];
  const at = (reach: Reach, x: number, tap = 0) => hearsOf(reach, copies, { x, y: 90, tap }, LIBRARY);
  assert.deepEqual(at({ delay: { along: "touch", points: ramp(1) } }, 0).waits, [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(at({ delay: { along: "touch", points: ramp(1) } }, 20).waits, [1, 0.5, 0, 0.5, 1]);
  assert.deepEqual(at({ delay: 0.3 }, 0).waits, [0.3, 0.3, 0.3, 0.3, 0.3]);
  assert.deepEqual(at({ strength: { along: "order", points: ramp(1) } }, 0).strengths, [0, 0.25, 0.5, 0.75, 1]);
  assert.equal(at({ strength: { along: "order", points: ramp(1) } }, 0).waits[0], -1);
  const half: Reach = { strength: { along: "chance", points: [{ at: 0, value: 1 }, { at: 0.5, value: 1, curve: "step" }, { at: 0.501, value: 0 }, { at: 1, value: 0 }] } };
  assert.notDeepEqual(at(half, 0, 1).waits, at(half, 0, 2).waits);
  // One at a time, the next each time.
  const next: Reach = { strength: { along: "next", points: [{ at: 0, value: 1, curve: "step" }, { at: 0.1, value: 0 }] } };
  assert.deepEqual([0, 1, 6].map((tap) => at(next, 0, tap).strengths.indexOf(1)), [0, 1, 1]);
});

const TALL = "g › d (each).tall";
const fills = { to: TALL, scale: 0.8, fills: true };
/** Each bar's height, `steps` after a tap. */
function played(definition: EntityDefinition, racks: string[], steps: number, place = { x: -120, y: 0 }) {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks, position: { x: 0, y: 0 } } } }, LIBRARY);
  const read = () => { const v = exposedInto(scene, "e", {}); return [1, 2, 3, 4, 5, 6].map((i) => v[`g ${i} d.tall`]!); };
  stepScene(scene, [], 0.01);
  const still = read();
  const most = still.map(() => 0);
  const first = still.map(() => -1);
  for (let k = 0; k < steps; k++) {
    stepScene(scene, k === 0 ? [{ input: "hit", value: 1, to: ["e"], place }] : [], 0.01);
    read().forEach((v, i) => { most[i] = Math.max(most[i]!, v); if (first[i] === -1 && v > still[i]! * 1.01) first[i] = k; });
  }
  return { still, most, first };
}

test("a curve is the most each bar comes to: a beat fills it from what the motion leaves, each at its own strength", () => {
  const base = played(group("row", {}, { use: "rectangle", fit: "fill" }), [], 1).still[0]!;
  const rack = { bump: { behaviour: "pulse", on: "g (path)", in: { fire: "hit" }, moves: [fills] } };
  const make = (reach?: object) => entity({ count: 6, steps: [LAYOUTS.row], each: { d: { use: "rectangle", fit: "fill", align: [0, 1] } }, gives: { height: RISE }, ...(reach === undefined ? {} : { reach }) }, rack);
  const port = Object.keys(LIBRARY.expressions!.pulse!.inputs)[0]!;
  rack.bump.in = { [port]: "hit" } as unknown as typeof rack.bump.in;
  const all = played(make(), ["bump"], 80);
  all.still.forEach((v, i) => close(v, Math.max(0.05, base * (0.2 + 0.16 * i) * 0.2), "still"));
  all.most.forEach((v, i) => assert.ok(v > base * (0.2 + 0.16 * i) * 0.9 && v < base * (0.2 + 0.16 * i) * 1.01, `most ${i}: ${v}`));
  const some = played(make({ hit: { strength: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0 }] }, delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.5 }] } } }), ["bump"], 120);
  assert.deepEqual(some.first.map((k) => k >= 0), [true, false, true, false, true, false]);
  assert.equal(some.first[4]! - some.first[0]!, 40);
});

test("a motion only some slots take, with nothing else said of who answers", () => {
  const port = Object.keys(LIBRARY.expressions!.pulse!.inputs)[0]!;
  const one = (slots: string) => ({ behaviour: "pulse", on: "g (path)", in: { [port]: "hit" }, slots, moves: [fills] });
  const definition = entity({ count: 6, steps: [LAYOUTS.row], each: { d: { use: "rectangle", fit: "fill" } } }, { odd: one("i % 2 == 0"), even: one("i % 2 == 1") });
  assert.deepEqual(played(definition, ["odd"], 60).first.map((k) => k >= 0), [true, false, true, false, true, false]);
  assert.deepEqual(played(definition, ["odd", "even"], 60).first.map((k) => k >= 0), [true, true, true, true, true, true]);
});

test("what cannot be given is refused as its group is made", () => {
  assert.throws(() => group("row", { height: { along: "sideways", points: [{ at: 0, value: 0 }] } } as unknown as Gives), /no reading/);
  assert.throws(() => group("row", { depth: 1 } as unknown as Gives), /nothing a slot has/);
  assert.throws(() => group("row", { height: { along: "order", points: [] } }), /no points/);
});

test("what is aligned in its slot stays standing by its edge, however wide or high it is made, and whatever moves it", () => {
  const at = (layout: string, look: "height" | "width", value: number) => {
    const definition = group(layout, { [look]: value }, { use: "rectangle", fit: "fill", align: [-1, 1] });
    const { properties } = definition.components!["g 1 d"]!;
    const of = (key: string, otherwise: number) => (properties![key] as { rest: number } | undefined)?.rest ?? otherwise;
    const box = LIBRARY.components![definition.components!["g 1 d"]!.kind]!;
    const rests = { ...Object.fromEntries(Object.entries(box.properties).map(([key, { rest: r }]) => [key, r])), ...Object.fromEntries(Object.keys(properties!).map((key) => [key, of(key, 0)])) } as Record<string, number>;
    return look === "height" ? rests.y! + evaluate(box.box!.bottom, rests) : rests.x! + evaluate(box.box!.left, rests);
  };
  for (const layout of ["row", "column", "cells", "stack"]) for (const look of ["height", "width"] as const) close(at(layout, look, 0.3), at(layout, look, 1), `${layout} ${look}`);
});

test("a height curve on the scene goes over the tops of what fills the slots, and a finger there is its value", () => {
  for (const layout of ["row", "cells", "ring", "spiral"]) {
    const definition = group(layout, { height: RISE });
    const tops = topsOf(definition, "g", "height", LIBRARY)!;
    for (const at of [0, 0.3, 1]) for (const value of [0.2, 0.7, 1]) close(heightAt(tops, at, tops.top(at, value)), value, layout);
    assert.equal(tops.breaks.length, layout === "cells" ? 1 : 0, layout);
  }
  // Heights in a column would lie over one another; widths do not.
  assert.equal(topsOf(group("column", { height: RISE }), "g", "height", LIBRARY), undefined);
  assert.notEqual(topsOf(group("column", { width: RISE }), "g", "width", LIBRARY), undefined);
  assert.equal(topsOf(group("row", { height: 0.5 }), "g", "height", LIBRARY), undefined);
});
