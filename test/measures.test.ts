// A shape's width and height in pixels (web/ui/measures.ts), the height a
// motion can move alone, and a size changed in a layout's room.

import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { componentKind, componentProperties, controlName, expandRepeats, layout, withProperty, type ComponentUse, type EntityDefinition, type Made, type Registry } from "../src/scene/index.ts";
import { draggedTo, drawnValues, handlesOf, sidesOf, written } from "../web/ui/shape-box.ts";
import { sidesTrack } from "../web/ui/components.ts";
import { steady, toFraction } from "../web/ui/number.ts";
import { measuredRows, shownAs, sizeKey, type MeasuredRow, type Measuring } from "../web/ui/measures.ts";

const near = (a: number, b: number, what = "") => assert.ok(Math.abs(a - b) <= 0.1, `${what}: ${a}, not ${b}`);
const rowsOf = (kind: string, values: Record<string, number> = {}): MeasuredRow[] => Object.entries(COMPONENTS[kind]!.properties).map(([key, p]) => ({ key, label: p.label ?? key, base: values[key] ?? p.rest, rest: p.rest, range: p.range ?? { min: 0, max: 360 } }));
/** Each row that is in pixels, by its name, as it is shown. */
const shown = (kind: string, values: Record<string, number>, how: Partial<Measuring> = {}) =>
  Object.fromEntries(measuredRows(rowsOf(kind, values), { kind: COMPONENTS[kind]!, free: false, ...how }).filter((row) => row.measure !== undefined).map((row) => [row.label, +shownAs(row).to(row.base as number).toFixed(2)]));

test("a width and a height are the box's, both sides, whatever the shape", () => {
  assert.deepEqual(shown("disc", { radius: 40 }), { width: 80, height: 80 });
  assert.deepEqual(shown("disc", { radius: 40, stretch: 2, tall: 0.5 }), { width: 160, height: 40 });
  assert.deepEqual(shown("free", { radius: 40, corners: 4 }), { width: 56.57, height: 56.57 }, "a square's sides, not its corners");
  assert.deepEqual(shown("glow", { radius: 10, spread: 30 }), { width: 80, height: 80 });
  assert.deepEqual(shown("ring", { radius: 24 }, { edge: 80 }), { width: 208, height: 208 }, "a halo 24 out from a disc of 80");
  assert.deepEqual(shown("line", {}), {}, "a line has a length and a thickness");
});

test("locked, both are written to the size; free, each to its own", () => {
  const rows = (free: boolean, sized = false) => measuredRows(rowsOf("disc", { radius: 40, stretch: 2 }), { kind: COMPONENTS.disc!, free, sized }).filter((row) => row.measure !== undefined);
  assert.deepEqual(rows(false).map((row) => [row.label, row.sets ?? row.key, shownAs(row).from(160)]), [["width", "radius", 40], ["height", "radius", 80]]);
  assert.deepEqual(rows(true).map((row) => [row.label, row.sets ?? row.key, shownAs(row).from(160)]), [["width", "stretch", 2], ["height", "tall", 2]]);
  assert.deepEqual(rows(true, true).map((row) => row.label), ["size", "width", "height"], "a size something moves keeps its row");
  assert.deepEqual(measuredRows(rowsOf("disc", { radius: 0 }), { kind: COMPONENTS.disc!, free: true }).filter((row) => row.measure !== undefined).map((row) => row.key), ["radius", "tall"], "of no size, only the size gives it any");
});

test("a height alone: as far up and down as it says, no wider; what it is drawn with goes back to its values", () => {
  const definition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, components: { it: { kind: "disc", properties: { radius: { rest: 40 }, tall: { rest: 2 }, scale: { rest: 3 } } } } } as unknown as EntityDefinition;
  const place = layout(definition, {}, LIBRARY).it!;
  assert.equal(place.reach, 240);
  const drawn = drawnValues("it", definition.components!.it!, COMPONENTS.disc!, place, {}, LIBRARY);
  assert.equal(drawn.radius, 40);
  const sides = sidesOf(COMPONENTS.disc!, drawn)!;
  assert.deepEqual([sides.right - sides.left, sides.bottom - sides.top], [80, 160]);
});

const registry: Registry = { ...LIBRARY, room: { w: 390, h: 600 } };
const inRow = (held: Record<string, unknown>, fit: string) => expandRepeats({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { row: { count: 3, steps: [{ use: "row" }], fit: "fill", each: { it: { ...held, fit } as unknown as Made } } } }, registry);
const control = controlName.each("row", [], "it");
/** The first copy, and its box. */
const copyIn = (definition: EntityDefinition) => {
  const [name, use] = Object.entries(expandRepeats(definition, registry).components!).find(([key]) => key.startsWith("row 1"))! as [string, ComponentUse];
  const kind = componentKind(use, registry);
  const drawn = Object.fromEntries(Object.entries(componentProperties(use, registry)).map(([key, { rest }]) => [key, rest]));
  const { left, right, top, bottom } = sidesOf(kind, drawn)!;
  return { name, kind, drawn, w: right - left, h: bottom - top };
};

test("in a room, a shape is as large as it was before it was written out, then as large as it is made", () => {
  for (const fit of ["fit", "fill"]) {
    for (const held of [{ use: "square" }, { use: "circle", knobs: { size: 6 } }, { kind: "disc", properties: { radius: 30 } }]) {
      const start = inRow(held, fit);
      const was = copyIn(start);
      const say = `${JSON.stringify(held)} ${fit}`;
      const coloured = expandRepeats(withProperty(start, `${control}.fill.h`, { rest: 20 }, registry), registry);
      near(copyIn(coloured).w, was.w, `${say}, coloured`);
      near(copyIn(coloured).h, was.h, `${say}, coloured`);
      const size = componentProperties(coloured.components![control]!, registry).radius!.rest;
      const halved = copyIn(withProperty(coloured, `${control}.radius`, { rest: size / 2 }, registry));
      near(halved.w, was.w / 2, `${say}, half`);
      near(halved.h, was.h / 2, `${say}, half`);
      const wide = copyIn(withProperty(start, `${control}.stretch`, { rest: 0.5 }, registry));
      near(wide.w, was.w / 2, `${say}, narrower`);
      near(wide.h, was.h, `${say}, no less tall`);
    }
  }
});

test("a handle dragged in a room takes the side to the finger, and no farther", () => {
  for (const held of [{ use: "circle" }, { kind: "disc", properties: { radius: 30 } }]) {
    const start = inRow(held, "fit");
    const { name, kind, drawn, w, h } = copyIn(start);
    const drag = (handle: string, x: number, y: number) => {
      const at = handlesOf(kind, drawn).find((one) => one.name === handle)!;
      const change = draggedTo(kind.handles!.find((one) => one.name === handle)!, drawn, { x: at.x + x, y: at.y + y }, { angle: 0, scale: 1 });
      return copyIn(written(start, { shown: name, control, copies: [name] }, change, registry));
    };
    const corner = drag("bottom right", 5, 5);
    near(corner.w, w + 10); near(corner.h, h + 10);
    const down = drag("bottom", 0, 20);
    near(down.w, w); assert.ok(Math.abs(down.h - h - 40) < 1, `${down.h}`);
  }
});

test("a kind's size: a glow's is how far it spreads", () => {
  assert.equal(sizeKey(COMPONENTS.glow!), "spread");
  assert.equal(sizeKey(COMPONENTS.disc!), "radius");
  assert.equal(sizeKey(COMPONENTS.line!), undefined);
});

test("a width and a height are on one track: the same number is as far along each, whatever each was before", () => {
  const along = (kind: string, values: Record<string, number>, key: string, free = true) => {
    const rows = measuredRows(rowsOf(kind, values), { kind: COMPONENTS[kind]!, free });
    const { scale, track } = sidesTrack(rows, key)!;
    return Object.fromEntries(rows.filter((row) => row.measure !== undefined).map((row) => [row.label, toFraction(shownAs(row).to(row.base as number), steady(track.key, track.value, scale))]));
  };
  // Made at 170, its height taken to 250 and back: each kept the track it had been on.
  const start = along("disc", { radius: 85 }, "a");
  assert.equal(start.width, start.height);
  const taller = along("disc", { radius: 85, tall: 250 / 170 }, "a");
  assert.equal(taller.width, start.width, "one dragged leaves the other's thumb where it was");
  assert.ok(taller.height! > taller.width!);
  assert.deepEqual(along("disc", { radius: 85 }, "a"), start);
  // One far past the track takes both along.
  const far = along("disc", { radius: 85, stretch: 10 }, "a");
  assert.ok(far.width! < 1 && far.height! < start.height!);
  const back = along("disc", { radius: 85 }, "a");
  assert.equal(back.width, back.height);
  const locked = along("disc", { radius: 85 }, "a", false);
  assert.equal(locked.width, locked.height);
  assert.equal(sidesTrack(measuredRows(rowsOf("line", {}), { kind: COMPONENTS.line!, free: true }), "b"), undefined);
});
