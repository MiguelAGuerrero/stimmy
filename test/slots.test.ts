// Components with slots (docs/slots-plan.md): what a path's copies take turns
// at holding, the room each has, components used by reference and their motions.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { arrange, controlsOf, createScene, expandRepeats, layout, roomsOf, slotsLeft, slotsOfEntry, slotsOf, standsIn, stepScene, withComponents, withProperty, type ArrangementRoot, type ComponentUse, type EntityDefinition, type LibraryEntry, type Made, type Registry } from "../src/scene/index.ts";
import { atRest, Sums } from "../src/scene/live.ts";

const EYE: LibraryEntry = {
  group: "component", label: "Eye", about: "",
  makes: { count: 1, each: {
    lashes: { count: 8, steps: [{ use: "ring", knobs: { radius: 40 } }], each: { lash: { use: "circle", knobs: { size: 4 } } } },
    pupil: { count: 1, each: { circle: { use: "circle", knobs: { size: 10 } } } },
  } },
  racks: { pulse: { behaviour: "pulse", on: "@ › pupil › circle (each)", in: { beat: "tap" }, moves: [{ to: "@ › pupil › circle (each).scale", scale: 1 }] } },
};
const PAIR: LibraryEntry = {
  group: "component", label: "Pair", about: "",
  makes: { count: 1, each: { columns: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 100, gap: 0 } }], each: { left: { slot: "left", where: "i == 0", fit: "fit" }, right: { slot: "right", where: "i == 1", fit: "fit" } } } } },
};
const registry: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, eye: EYE, pair: PAIR, loop: { group: "component", label: "Loop", about: "", makes: { count: 1, each: { it: { use: "loop" } } } } } };
const entity = (arrangements: Record<string, ArrangementRoot>, more: Partial<EntityDefinition> = {}): EntityDefinition => ({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements, ...more });
/** What is seen of a definition, laid out at rest: each shape's middle and how large it comes out. */
const seen = (definition: EntityDefinition, by: Registry = registry) => {
  const all = expandRepeats(definition, by);
  const places = layout(all, {}, by);
  return Object.entries(all.components!).filter(([, use]) => ["form", "disc", "line"].includes(use.kind)).map(([name, use]) => {
    const rest = (use.properties as Record<string, { rest: number }>);
    const r = (rest.radius?.rest ?? 0) * places[name]!.scale;
    return { name, x: +places[name]!.x.toFixed(3), y: +places[name]!.y.toFixed(3), h: +(r * 2).toFixed(3), w: +(r * 2 * (rest.stretch?.rest ?? 1)).toFixed(3) };
  });
};
const line = (count: number, each: Record<string, Made>, steps: ArrangementRoot extends never ? never : { use: string; knobs?: Record<string, number> }[] = [{ use: "line", knobs: { length: 100 } }]): ArrangementRoot => ({ count, steps, each });

test("a path's copies take turns at what they hold; with no rule, all hold it as before", () => {
  const all = arrange("g", line(4, { a: { use: "circle" } }), LIBRARY);
  assert.equal(Object.keys(all).filter((name) => name.endsWith(" a")).length, 4);
  const turns = Object.keys(arrange("g", line(4, { odd: { use: "circle", where: "i % 2 == 0" }, even: { use: "star", where: "i % 2 == 1" } }), LIBRARY)).filter((name) => !name.endsWith(")"));
  assert.deepEqual(turns, ["g 1 odd", "g 2 even", "g 3 odd", "g 4 even"]);
});

test("moved on along the path, a copy keeps what it holds", () => {
  const root = { ...line(4, { odd: { use: "circle", where: "i % 2 == 0" } }), path: { along: 0.1 } } as ArrangementRoot;
  assert.deepEqual(Object.keys(arrange("g", root, LIBRARY)).filter((name) => !name.endsWith(")")), ["g 1 odd", "g 3 odd"]);
});

test("a slot nothing fills holds nothing, or what it says until then", () => {
  const names = (made: Made) => Object.keys(arrange("g", line(2, { it: made }), LIBRARY)).filter((name) => !name.endsWith(")"));
  assert.deepEqual(names({ slot: "it" }), []);
  assert.deepEqual(names({ slot: "it", else: { use: "circle" } }), ["g 1 it", "g 2 it"]);
});

test("fit: as large as goes in the room, middle in middle, whatever its own size; again as the room changes", () => {
  const at = (width: number, made: Made) => seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width, height: 300, gap: 0 } }], each: { it: made } } }));
  const [a, b] = at(200, { use: "circle", fit: "fit", share: 1 });
  assert.deepEqual([a!.x, b!.x, a!.w, a!.h], [-50, 50, 100, 100]);
  assert.equal(at(400, { use: "circle", fit: "fit", share: 1 })[0]!.w, 200);
  // Its own size is over what fits: twice the size a circle comes as, twice what fits.
  assert.ok(at(200, { use: "circle", knobs: { size: 24 }, fit: "fit", share: 1 })[0]!.w > 199);
});

test("fill: a shape takes the room's width and height; own: its own size, in the middle", () => {
  const [a] = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { it: { use: "circle", fit: "fill" } } } }));
  assert.deepEqual([a!.x, a!.y, a!.w, a!.h], [-50, 0, 100, 300]);
  const [half] = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { it: { use: "circle", fit: "fill", share: 0.5 } } } }));
  assert.deepEqual([half!.w, half!.h], [50, 150]);
  const [own] = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { it: { use: "circle", knobs: { size: 7 }, fit: "own" } } } }));
  assert.deepEqual([own!.x, own!.w], [-50, 14]);
});

test("a layout in a room shares that room among its own slots, at every depth", () => {
  const rows: Made = { count: 3, steps: [{ use: "column", knobs: { gap: 0 } }], each: { it: { use: "circle", fit: "fill" } }, fit: "fill" };
  const cells = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { rows } } }));
  assert.equal(cells.length, 6);
  assert.deepEqual([cells[0]!.x, cells[0]!.y, cells[0]!.w, cells[0]!.h], [-50, -100, 100, 100]);
  const deeper: Made = { count: 2, steps: [{ use: "row", knobs: { gap: 0 } }], each: { it: { use: "circle", fit: "fill" } }, fit: "fill" };
  const [cell] = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { rows: { ...rows, each: { deeper } } } } }));
  assert.deepEqual([cell!.x, cell!.w, cell!.h], [-75, 50, 100]);
});

test("a size may be a share of the room", () => {
  const [a] = seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 300, gap: 0 } }], each: { it: { kind: "disc", properties: { radius: "room.w * 0.25", x: "room.w * 0.1" }, fit: "own", share: 1 } } } }));
  assert.equal(a!.w, 50);
  assert.equal(a!.x, -40);
});

test("a component is used by name: fitted in its slot, and changed everywhere when it changes", () => {
  const definition = entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 100, gap: 0 } }], each: { eye: { use: "eye", fit: "fit" } } } });
  const before = seen(definition);
  assert.equal(before.length, 18);
  const changed: Registry = { ...registry, entries: { ...registry.entries, eye: { ...EYE, makes: { count: 1, each: { pupil: { use: "circle" } } }, racks: {} } } };
  assert.equal(seen({ ...definition }, changed).length, 2);
});

test("a component's slots are filled where it is used, and components nest", () => {
  assert.deepEqual(slotsLeft(PAIR.makes as Made), ["left", "right"]);
  const pair: ArrangementRoot = { use: "pair", fill: { left: { use: "circle" }, right: { use: "pair", fill: { left: { use: "eye" } } } } };
  const names = Object.keys(arrange("g", pair, registry)).filter((name) => !name.endsWith(")"));
  assert.equal(names.length, 1 + 9);
  // What fills it has controls where it was put.
  assert.ok(controlsOf("g", pair, registry).some((control) => control.component === "g › [left] (each)"));
});

test("a slot nothing fills yet is shown where it is", () => {
  const { slots } = slotsOf({ use: "pair", fill: { left: { use: "circle" } } }, registry);
  assert.deepEqual(slots.map(({ x }) => x), [50]);
});

test("a component inside itself is refused, by its name", () => {
  assert.throws(() => arrange("g", { use: "loop" }, registry), /"Loop" is inside itself/);
});

test("a component brings its motions, one set for each place it is used in", () => {
  const { racks } = withComponents("g", { use: "pair", fill: { left: { use: "eye" }, right: { use: "eye" } } }, registry);
  assert.deepEqual(Object.keys(racks), ["g › [left] › pulse", "g › [right] › pulse"]);
  const scene = { inputs: { tap: { label: "tap", shape: "moment" as const } }, entities: { e: { definition: entity({ g: { use: "pair", fill: { left: { use: "eye" }, right: { use: "eye" } } } }), racks: [], position: { x: 0, y: 0 } } } };
  const world = createScene(scene, registry);
  const sizes = () => Object.entries(world.entities.e!.state.values).filter(([key]) => key.endsWith("pupil 1 circle.scale")).map(([, value]) => value);
  const was = sizes();
  assert.equal(was.length, 2);
  stepScene(world, [{ input: "tap", value: 1, by: "hand" }], 1 / 60);
  for (let i = 0; i < 5; i++) stepScene(world, [], 1 / 60);
  sizes().forEach((value, k) => assert.ok(value > was[k]! * 1.2, `${value} from ${was[k]}`));
  // Its insides are only where its motions are.
  const inside = Object.entries(world.entities.e!.definition.components!).filter(([, use]) => (use as ComponentUse).inside === true).map(([name]) => name);
  assert.ok(inside.includes("g › [left] › pupil › circle (each)"));
  assert.ok(!inside.some((name) => name.includes("lashes")));
});

test("a row shares its width by how much each grows, and aligns what is smaller than its room", () => {
  const root: ArrangementRoot = { count: 3, steps: [{ use: "row", knobs: { width: 200, height: 100, gap: 0 } }], each: { a: { use: "circle", where: "i != 1", fit: "fill" }, b: { use: "circle", where: "i == 1", fit: "fill", grow: 2 } } };
  assert.deepEqual(seen(entity({ g: root })).map(({ x, w }) => [x, w]), [[-75, 50], [0, 100], [75, 50]]);
  const [top] = seen(entity({ g: { ...root, count: 2, each: { a: { use: "circle", fit: "own", align: [-1, 1] } } } }));
  assert.deepEqual([top!.x, top!.y], [-100 + top!.w / 2, 50 - top!.h / 2]);
});

test("cells and a stack give rooms too", () => {
  const cells = seen(entity({ g: { count: 4, steps: [{ use: "cells", knobs: { columns: 2, width: 200, height: 100, gap: 0 } }], each: { a: { use: "circle", fit: "fill" } } } }));
  assert.deepEqual(cells.map(({ x, y, w, h }) => [x, y, w, h]), [[-50, -25, 100, 50], [50, -25, 100, 50], [-50, 25, 100, 50], [50, 25, 100, 50]]);
  const stack = seen(entity({ g: { count: 2, steps: [{ use: "stack", knobs: { width: 200, height: 100 } }], each: { back: { use: "circle", where: "i == 0", fit: "fill" }, front: { use: "circle", where: "i == 1", fit: "fit", share: 0.5 } } } }));
  assert.deepEqual(stack.map(({ x, w, h }) => [x, w, h]), [[0, 200, 100], [0, 50, 50]]);
});

test("a group kept in a component answers as it did alone, in its order; what uses it may say otherwise", () => {
  const DOMINO: LibraryEntry = {
    group: "component", label: "Domino", about: "",
    makes: { count: 1, each: { line: { ...line(3, { d: { use: "circle" } }), reach: { tap: { order: "u", over: 1 } } } as Made } },
    racks: { pulse: { behaviour: "pulse", on: "@ › line › d (each)", in: { beat: "tap" }, moves: [{ to: "@ › line › d (each).scale", scale: 1 }] } },
  };
  const by: Registry = { ...registry, entries: { ...registry.entries, domino: DOMINO } };
  const starts = (root: ArrangementRoot, names: string[]) => {
    const world = createScene({ inputs: { tap: { label: "tap", shape: "moment" as const } }, entities: { e: { definition: entity({ g: root }), racks: [], position: { x: 0, y: 0 } } } }, by);
    const at = names.map(() => -1);
    for (let k = 0; k < 200; k++) {
      stepScene(world, k === 0 ? [{ input: "tap", value: 1 }] : [], 0.01);
      names.forEach((name, i) => { if (at[i]! < 0 && world.entities.e!.state.values[`${name}.scale`]! > 1.001) at[i] = k; });
    }
    return at;
  };
  const [a, b, c] = starts({ use: "domino" }, ["g 1 line 1 d", "g 1 line 2 d", "g 1 line 3 d"]);
  assert.ok(a! >= 0 && Math.abs(b! - a! - 50) <= 1 && Math.abs(c! - a! - 100) <= 1, `${a} ${b} ${c}`);
  const over = starts({ ...line(2, { it: { use: "domino" } }), reach: { tap: { order: "u", over: 0.4 } } } as ArrangementRoot, ["g 1 it 1 line 3 d", "g 2 it 1 line 1 d"]);
  assert.ok(over[0]! >= 0 && Math.abs(over[1]! - over[0]! - 40) <= 1, over.join(" "));
});

test("a row's rooms may be what its things are long, inset by its padding, and move with a gap that moves", () => {
  const row = (knobs: Record<string, number>, each: Record<string, Made>) => seen(entity({ g: { count: 2, steps: [{ use: "row", knobs: { width: 200, height: 100, gap: 0, ...knobs } }], each } }));
  // The first no longer than it is, the second all that is left.
  const [a, b] = row({}, { a: { use: "circle", knobs: { size: 10 }, fit: "own", grow: 0, where: "i == 0" }, b: { use: "circle", fit: "fill", where: "i == 1" } });
  assert.deepEqual([a!.x, a!.w, b!.x, b!.w], [-90, 20, 10, 180]);
  // Neither growing, they sit together in the middle.
  assert.deepEqual(row({}, { a: { use: "circle", knobs: { size: 10 }, fit: "own", grow: 0 } }).map(({ x }) => x), [-10, 10]);
  const [inset] = row({ padding: 10 }, { a: { use: "circle", fit: "fill" } });
  assert.deepEqual([inset!.x, inset!.w, inset!.h], [-45, 90, 80]);
  // Each room moves by half of what the gap gains, and nothing is laid out again.
  const sums = new Sums((node) => JSON.stringify(node));
  const [left] = roomsOf(LIBRARY.layOut!, { by: "row", width: 200, height: 100, gap: { ref: "hum", at: 10 }, padding: 0, columns: 1 }, [{ grow: 1 }, { grow: 1 }], sums);
  assert.equal(atRest(left!.x), -52.5);
  assert.match(JSON.stringify(left!.x), /-0\.25/);
  assert.match(JSON.stringify(left!.w), /-0\.5/);
  assert.equal(left!.h, 100);
});

test("a shape fills a room however small it was made, and is moved by its scale on top", () => {
  const [tall] = seen(entity({ g: { count: 5, steps: [{ use: "row", knobs: { width: 300, height: 320, gap: 0 } }], each: { it: { use: "circle", fit: "fill" } } } }));
  assert.deepEqual([tall!.w, tall!.h], [60, 320]);
  const made = expandRepeats(entity({ g: { count: 1, steps: [{ use: "row", knobs: { width: 300, height: 400, gap: 0 } }], each: { it: { use: "square", fit: "fill" } } } }), registry).components!;
  const it = Object.values(made).find((use) => use.kind === "free")!.properties as Record<string, { rest: number }>;
  assert.equal(it.scale!.rest, 1);
  assert.ok(it.radius!.rest > 200);
});

test("a stroke that fills its room lies along its longer side, as thick as the other", () => {
  const lines = (use: string, knobs: Record<string, number>) => {
    const all = expandRepeats(entity({ g: { count: 2, steps: [{ use, knobs: { width: 200, height: 300, gap: 0, ...knobs } }], each: { it: { use: "straight line", fit: "fill" } } } }), registry);
    const places = layout(all, {}, registry);
    return Object.entries(all.components!).filter(([, it]) => it.kind === "line").map(([name, it]) => {
      const rest = it.properties as Record<string, { rest: number }>;
      return [places[name]!.x, places[name]!.y, places[name]!.angle, rest.length!.rest, rest.width!.rest];
    });
  };
  assert.deepEqual(lines("row", {}), [[-50, -150, 90, 300, 100], [50, -150, 90, 300, 100]]);
  assert.deepEqual(lines("column", {})[0], [-100, -75, 0, 200, 150]);
});

test("a row cut to an oval: its rooms tallest in the middle, the same on both sides", () => {
  const bars = seen(entity({ g: { count: 5, steps: [{ use: "row", knobs: { width: 200, height: 100, gap: 0 } }, { use: "oval" }], each: { it: { use: "circle", fit: "fill" } } } }));
  assert.deepEqual(bars.map(({ h }) => Math.round(h)), [60, 92, 100, 92, 60]);
  assert.deepEqual(bars.map(({ w }) => w), [40, 40, 40, 40, 40]);
});

test("a composition is a template: as it was until a slot is filled, what fills it as large as what was there", () => {
  assert.deepEqual(["mandala", "sunflower", "constellation"].map((name) => slotsOfEntry(name, LIBRARY)), [["spoke", "petal", "star", "heart"], ["seed"], ["star", "ring"]]);
  assert.deepEqual(slotsOfEntry("mandala", LIBRARY, true), [], "none of them bare");
  assert.equal((standsIn("mandala", "star", LIBRARY) as { use: string }).use, "star");
  const heart = (fill: Record<string, Made>) => seen(entity({ g: { use: "mandala", fill } })).at(-1)!;
  const [was, now] = [heart({}), heart({ heart: { use: "squircle" } })];
  assert.ok(Math.abs(now.h - was.h) / was.h < 0.2, `${was.h} then ${now.h}`);
  // A template in a template.
  const deep = seen(entity({ g: { use: "bloom", knobs: { each: 2 }, fill: { petal: { use: "tunnel", knobs: { count: 3 }, fill: { shape: { use: "star" } } } } } }));
  assert.equal(deep.length, 24);
  assert.ok(deep.every(({ h }) => h > 0 && h < 20));
});

test("what a template draws in a slot, changed, reads the template's numbers still and is no more fitted", () => {
  const spoke = standsIn("mandala", "spoke", LIBRARY) as { kind: string; properties: Record<string, unknown> };
  assert.equal(typeof spoke.properties.length, "string", "its length is a formula of the mandala's radius");
  const lines = (fill: Record<string, Made>) => {
    const all = expandRepeats(entity({ g: { use: "mandala", fill } }), registry);
    return Object.values(all.components!).filter((use) => use.kind === "line").map((use) => use.properties as Record<string, { rest: number }>);
  };
  const [was, now] = [lines({}), lines({ spoke: { ...spoke, properties: { ...spoke.properties, width: 4 }, template: true } as Made })];
  assert.equal(now.length, was.length);
  assert.deepEqual(now.map((line) => line.length!.rest), was.map((line) => line.length!.rest));
  assert.ok(now.every((line) => line.width!.rest === 4) && was.every((line) => line.width!.rest !== 4));
  // Without it, a filler reads what whoever fills it reads: the mandala's radius is not known there.
  assert.throws(() => lines({ spoke: { ...spoke } as Made }), /radius/);
});

// ---- motions that fill slots: a template's plays whatever is put in it

const TEMPLATE: LibraryEntry = {
  group: "component", label: "Line", about: "",
  makes: { count: 1, each: { line: { ...line(3, { slot: { slot: "slot", fit: "fit" } }), reach: { tap: { order: "u", over: 1 } } } as Made } },
  racks: { swell: { behaviour: "pulse", on: "@ › line (path)", in: { beat: "tap" }, moves: [{ to: "@ › line (held).scale", scale: 1 }, { to: "@ › line (held).fill.l", blend: "mix", toward: 1 }] } },
};
const played: Registry = { ...registry, entries: { ...registry.entries, template: TEMPLATE, eye: { ...registry.entries!.eye!, racks: {} }, winks: registry.entries!.eye! } };
/** When each property named first moves, in hundredths of a second after a tap; -1 for never. */
const moved = (root: ArrangementRoot, properties: string[], extra: Partial<EntityDefinition> = {}) => {
  const definition = { ...entity({ g: root }), ...extra };
  const world = createScene({ inputs: { tap: { label: "tap", shape: "moment" as const } }, entities: { e: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, played);
  const read = (name: string) => world.entities.e!.state.values[name];
  for (const name of properties) assert.notEqual(read(name), undefined, `${name} is not one of ${Object.keys(world.entities.e!.state.values).filter((key) => key.endsWith(name.slice(name.lastIndexOf(".")))).join()}`);
  const was = properties.map((name) => read(name)!);
  const at = properties.map(() => -1);
  for (let k = 0; k < 200; k++) {
    stepScene(world, k === 0 ? [{ input: "tap", value: 1 }] : [], 0.01);
    properties.forEach((name, i) => { if (at[i]! < 0 && Math.abs(read(name)! - was[i]!) > 1e-3) at[i] = k; });
  }
  return at;
};
const inTurn = (at: readonly number[]) => assert.ok(at[0]! >= 0 && Math.abs(at[1]! - at[0]! - 50) <= 1 && Math.abs(at[2]! - at[0]! - 100) <= 1, at.join(" "));
const racksOf = (root: ArrangementRoot) => expandRepeats(entity({ g: root }), played).within as Record<string, { moves: { to: string }[] }> | undefined;
const targets = (root: ArrangementRoot) => Object.values(racksOf(root) ?? {}).flatMap(({ moves }) => moves.map(({ to }) => to));

test("a template's motion plays whatever fills its slots, in the template's order", () => {
  assert.deepEqual(targets({ use: "template" }), [], "nothing in it: nothing moves");
  assert.deepEqual(targets({ use: "template", fill: { slot: { use: "circle" } } }), ["g › [slot] (each).scale", "g › [slot] (each).fill.l"]);
  const names = Object.keys(createScene({ entities: { e: { definition: entity({ g: { use: "template", fill: { slot: { use: "circle" } } } }), racks: [], position: { x: 0, y: 0 } } } } as never, played).entities.e!.state.values).filter((key) => /^g .*\d.*\.scale$/.test(key));
  assert.equal(names.length, 3, names.join());
  inTurn(moved({ use: "template", fill: { slot: { use: "circle" } } }, names));
});

test("a thing of many is moved whole, its colour in every shape of it; one with a motion of its own does that", () => {
  const eyes = targets({ use: "template", fill: { slot: { use: "eye" } } });
  assert.ok(eyes.includes("g › [slot] (path).scale"), eyes.join());
  assert.ok(eyes.filter((to) => to.endsWith("(each).fill.l")).length > 1, eyes.join());
  const winks = racksOf({ use: "template", fill: { slot: { use: "winks" } } })!;
  assert.deepEqual(winks["g › swell"]!.moves, []);
  assert.ok(winks["g › [slot] › pulse"]!.moves.length > 0);
});

test("a use may say its own motion, and who and when; the template's again without it", () => {
  const own = (over: object) => ({ use: "template", fill: { slot: { use: "circle" } }, motion: { racks: { jump: { behaviour: "pulse", on: "@ › line (path)", in: { beat: "tap" }, moves: [{ to: "@ › line (held).y", scale: -20 }] } }, ...over } }) as ArrangementRoot;
  assert.deepEqual(targets(own({})), ["g › [slot] (each).y"]);
  const names = (root: ArrangementRoot) => Object.keys(createScene({ entities: { e: { definition: entity({ g: root }), racks: [], position: { x: 0, y: 0 } } } } as never, played).entities.e!.state.values).filter((key) => /^g .*\d.*\.y$/.test(key));
  const together = own({});
  assert.equal(new Set(moved(together, names(together))).size, 1);
  const turned = own({ reach: { line: { tap: { order: "u", over: 1 } } } });
  inTurn(moved(turned, names(turned)));
  assert.deepEqual(targets({ ...own({}), motion: { racks: {} } } as ArrangementRoot), []);
  // The template changed since: what is gone from it is let go of.
  const stale = { ...own({}), motion: { racks: { old: { behaviour: "pulse", on: "@ › gone (path)", in: { beat: "tap" }, moves: [{ to: "@ › gone (path).ring.radius", scale: 5 }] } } } } as ArrangementRoot;
  assert.deepEqual(targets(stale), []);
});

test("templates in a template pass it on, and a group of the entity's own may be played before it is filled", () => {
  const deep = targets({ use: "template", fill: { slot: { use: "template", fill: { slot: { use: "circle" } } } } });
  assert.ok(deep.includes("g › [slot] › [slot] (each).scale"), deep.join());
  const swell = { behaviour: "pulse", on: "g (path)", in: { beat: "tap" }, moves: [{ to: "g (held).scale", scale: 1 }] };
  const own = (each: Record<string, Made>) => ({ ...entity({ g: line(3, each) }), racks: { swell } });
  const at = (each: Record<string, Made>) => (expandRepeats(own(each), played).holding!.swell as unknown as { moves: { to: string }[] }).moves.map(({ to }) => to);
  assert.deepEqual(at({}), []);
  assert.deepEqual(at({ a: { use: "circle" }, b: { use: "eye" } }), ["g › a (each).scale", "g › b (path).scale"]);
  assert.equal(expandRepeats(own({}), played).racks!.swell, swell, "written as it was");
});

// ---- slots that answer each other: the one played takes room from its neighbours

test("played, a room in a row grows and its neighbours give way; all played alike, none moves", () => {
  const push = { behaviour: "pulse", on: "g (path)", in: { beat: "tap" }, moves: [{ to: "g (held).grow", scale: 1 }] };
  const row = (reach: object | undefined, each: Record<string, Made> = { a: { use: "circle", fit: "fit" } }) =>
    ({ ...entity({ g: { ...line(3, each, [{ use: "row", knobs: { width: 300, height: 100, gap: 0 } }]), ...(reach === undefined ? {} : { reach: { tap: reach } }) } as ArrangementRoot }), racks: { push } });
  const shifts = (definition: EntityDefinition, by: Registry = played) => {
    const world = createScene({ inputs: { tap: { label: "tap", shape: "moment" as const } }, entities: { e: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, by);
    const names = Object.keys(world.entities.e!.state.values).filter((key) => /^g \d[^›]*\.x$/.test(key) && !key.includes("(")).sort();
    const read = () => names.map((name) => world.entities.e!.state.values[name]!);
    const was = read();
    let far = was.map(() => 0);
    for (let k = 0; k < 60; k++) {
      stepScene(world, k === 0 ? [{ input: "tap", value: 1, to: ["e"], place: { x: -100, y: 0 } }] : [], 0.01);
      far = read().map((x, i) => (Math.abs(x - was[i]!) > Math.abs(far[i]!) ? x - was[i]! : far[i]!));
    }
    return { was, far: far.map((x) => Math.round(x) || 0) };
  };
  // The first, touched, is half the row at its most, the others a quarter each: their middles 25, 37.5 and 12.5 on.
  const one = shifts(row({ who: { use: "touched" } }));
  assert.deepEqual(one.was, [-100, 0, 100]);
  [25, 37.5, 12.5].forEach((by, i) => assert.ok(Math.abs(one.far[i]! - by) <= 1.5, one.far.join(" ")));
  assert.deepEqual(shifts(row(undefined)).far, [0, 0, 0]);
  // In a template's slots the same, whatever fills them.
  const template: LibraryEntry = { group: "component", label: "Row", about: "", makes: { count: 1, each: { row: { ...line(3, { slot: { slot: "slot", fit: "fit" } }, [{ use: "row", knobs: { width: 300, height: 100, gap: 0 } }]), reach: { tap: { who: { use: "touched" } } } } as Made } }, racks: { push: { ...push, on: "@ › row (path)", moves: [{ to: "@ › row (held).grow", scale: 1 }] } } };
  const by = { ...played, entries: { ...played.entries, rowed: template } };
  const world = expandRepeats(entity({ g: { use: "rowed", fill: { slot: { use: "eye" } } } }), by);
  assert.deepEqual((world.within!["g › push"] as unknown as { moves: { to: string }[] }).moves.map(({ to }) => to), ["g › [slot] (path).grow"]);
  // Not in a ring: there is no length to share.
  assert.deepEqual((expandRepeats({ ...entity({ g: line(3, { a: { use: "circle" } }) }), racks: { push } }, played).holding!.push as unknown as { moves: unknown[] }).moves, []);
});

test("the layouts to start from: each a group of empty rooms, a slot each where they are few", async () => {
  const { STARTERS, starterRoot, emptySlots } = await import("../web/ui/compose.ts");
  for (const starter of STARTERS) {
    const root = starterRoot(starter);
    const rooms = slotsOf(root, LIBRARY);
    assert.equal(rooms.slots.length, starter.count, starter.label);
    assert.equal(rooms.rooms.length, starter.use === "stack" ? rooms.rooms.length : starter.count, starter.label);
    assert.equal(emptySlots(root, [], LIBRARY).length, starter.rule === "one each" ? starter.count : 0, starter.label);
    assert.doesNotThrow(() => expandRepeats(entity({ g: root }), LIBRARY));
  }
});

test("a layout that fills the scene is laid out in the scene's room, whatever its own size says; without it, or with no room said, as large as it says", () => {
  const column = (fit?: "fill"): ArrangementRoot => ({ count: 2, steps: [{ use: "column", knobs: { width: 100, height: 100, gap: 0 } }], each: { box: { use: "circle", fit: "fill" } }, ...(fit === undefined ? {} : { fit }) });
  const sized: Registry = { ...LIBRARY, room: { w: 400, h: 600 } };
  const rooms = (root: ArrangementRoot, by: Registry) => slotsOf(root, by).rooms.map(({ corners }) => [Math.round(corners[1]!.x - corners[0]!.x), Math.round(corners[2]!.y - corners[1]!.y)]);
  assert.deepEqual(rooms(column("fill"), sized), [[400, 300], [400, 300]]);
  assert.deepEqual(rooms(column(), sized), [[100, 50], [100, 50]]);
  assert.deepEqual(rooms(column("fill"), LIBRARY), [[100, 50], [100, 50]]);
  // And what is drawn is as large as its room.
  const tall = seen(entity({ g: column("fill") }), sized);
  assert.equal(tall.length, 2);
  assert.ok(tall.every(({ h }) => h > 100), JSON.stringify(tall));
});

test("a library shape in a slot, given a property it has no knob for, is written out where it was: the same copies, fitted as before", () => {
  const root: ArrangementRoot = { count: 2, steps: [{ use: "row" }], each: { a: { use: "circle", where: "i == 0", fit: "fit" }, b: { use: "circle", where: "i == 1", fit: "fit" } } };
  const definition = expandRepeats(entity({ g: root }), LIBRARY);
  const next = withProperty(definition, "g › a (each).fill.h", { rest: 30 }, LIBRARY).arrangements!.g as unknown as { each: Record<string, Record<string, unknown>> };
  const written = Object.values(next.each).find((held) => held.kind !== undefined)!;
  assert.equal(written.fit, "fit");
  assert.match(String(written.where), /^i == [01]$/);
  assert.equal((written.properties as Record<string, number>)["fill.h"], 30);
  const place = (it: EntityDefinition) => seen(it, LIBRARY).map(({ x, y, h }) => [x, y, h]);
  assert.deepEqual(place(entity({ g: next as unknown as ArrangementRoot })), place(entity({ g: root })));
});

test("a layout hands a colour, a stroke and a shadow down to all it holds, however deeply, but what has its own", () => {
  const root = { count: 3, steps: [{ use: "row", knobs: { width: 300, height: 100 } }, { use: "colour", knobs: { hue: 40 } }, { use: "outline" }, { use: "shadow" }], each: {
    a: { use: "square", where: "i == 0", fit: "fit" },
    nest: { count: 2, where: "i == 1", fit: "fit", steps: [{ use: "column", knobs: { width: 50, height: 50 } }], each: { c: { use: "circle", fit: "fit" } } },
    own: { kind: "free", properties: { "fill.h": 300, corners: 4 }, where: "i == 2", fit: "fit" },
  } } as unknown as ArrangementRoot;
  const made = Object.entries(expandRepeats(entity({ g: root }), LIBRARY).components!).filter(([, use]) => ["free", "form"].includes(use.kind)).map(([, use]) => use.properties as Record<string, { rest: number }>);
  assert.deepEqual(made.map((p) => p["fill.h"]!.rest), [40, 40, 40, 300]);
  assert.ok(made.every((p) => p["fill.l"]!.rest === 0.8 && p.strokeWidth!.rest === 3 && p.shadowAmount!.rest === 0.6));
});

test("a size step: a share of its room each, or one size for all, and only on the copies it is told", () => {
  const sizes = (step?: object) => {
    const root = { count: 2, steps: [{ use: "row", knobs: { width: 300, height: 100, gap: 0 } }, ...(step === undefined ? [] : [step])], each: { a: { use: "circle", where: "i == 0", fit: "fit", grow: 2 }, b: { use: "circle", where: "i == 1", fit: "fit" } } } as unknown as ArrangementRoot;
    return seen(entity({ g: root }), LIBRARY).map((one) => Math.round(one.w));
  };
  const [wide, narrow] = sizes() as [number, number];
  assert.equal(wide, narrow);
  const whole = sizes({ use: "size", knobs: { share: 1 } });
  assert.deepEqual(sizes({ use: "size", knobs: { share: 0.5 } }), whole.map((r) => Math.round(r / 2)));
  const [same, too] = sizes({ use: "same size", knobs: { size: 40 } }) as [number, number];
  assert.equal(same, too);
  assert.ok(same < wide);
  assert.deepEqual(sizes({ use: "same size", knobs: { size: 40 }, where: "i == 0" }), [same, narrow]);
});
