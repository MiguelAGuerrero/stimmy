// Shaping in place (web/ui/shape-box.ts): a kind's own handles, what dragging
// one asks for, and that what shows on the way is what the edit then makes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, cornerAt, LIBRARY, SIDE_CURVES, SIDE_HOLDS, sideOf, sideOffset } from "../src/library/index.ts";
import { componentKind, controlName, evaluate, copyCentres, guideOf, isUnseen, layout, slotsOf, withProperty, arrange, controlsOf, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { createScene } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { boundsOf, draggedTo, drawnValues, handlesOf, linedBounds, NO_CHANGE, ovalOf, previewed, sidesOf, snapped, turned, written, type Shaping } from "../web/ui/shape-box.ts";
import { spotsAt } from "../web/ui/pick.ts";

const BASE: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
/** An entity running: its definition as expanded, and its values. */
function run(definition: EntityDefinition) {
  const live = createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY).entities.a!;
  return { definition: live.definition, values: { ...live.state.values } as Record<string, number> };
}
const near = (a: number, b: number, what = "", by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test("every kind that is seen has a box, and handles whose formulas work; dragged nowhere, they change nothing", () => {
  for (const [name, kind] of Object.entries(COMPONENTS)) {
    if (kind.heard === true || kind.unseen === true) continue;
    const drawn = { ...Object.fromEntries(Object.entries(kind.properties).map(([key, p]) => [key, p.rest])), x: 0, y: 0, angle: 0, scale: 1 };
    assert.ok(sidesOf(kind, drawn) !== undefined, `${name} has a box`);
    for (const at of handlesOf(kind, drawn)) {
      const handle = kind.handles!.find((h) => h.name === at.name)!;
      for (const key of Object.keys(handle.set ?? {})) assert.ok(Object.hasOwn(kind.properties, key), `${name}.${key}`);
      const change = draggedTo(handle, drawn, at, { angle: 0, scale: 1 });
      for (const [key, by] of Object.entries(change.by)) near(by, 0, `${name} ${at.name} ${key}`, 1e-6);
      near(change.dx, 0); near(change.dy, 0); near(change.turn, 0);
    }
  }
});

const shapes = (kind: string, properties: Record<string, number>) => {
  const { definition, values } = run({ ...BASE, components: { it: { kind, properties: Object.fromEntries(Object.entries(properties).map(([k, rest]) => [k, { rest }])) } } });
  const use = definition.components!.it!;
  const of = componentKind(use, LIBRARY);
  const drawn = drawnValues("it", use, of, layout(definition, values, LIBRARY).it!, values, LIBRARY);
  const drag = (name: string, x: number, y: number) => {
    const change = draggedTo(of.handles!.find((h) => h.name === name)!, drawn, { x, y }, { angle: values["it.angle"]!, scale: values["it.scale"]! });
    const next = run(written(definition, { shown: "it", control: "it", copies: ["it"] }, change, LIBRARY));
    return { next, place: layout(next.definition, next.values, LIBRARY).it! };
  };
  return { drag, definition, values };
};

test("a side widens or heightens alone; a corner keeps the proportions; nearly round is round", () => {
  const { drag } = shapes("disc", { radius: 50, stretch: 2 });
  let v = drag("right", 150, 9).next.values;
  near(v["it.radius"]!, 50); near(v["it.stretch"]!, 3);
  v = drag("bottom", 4, 100).next.values;
  near(v["it.radius"]!, 50); near(v["it.stretch"]!, 2, "its width stays"); near(v["it.tall"]!, 2);
  v = drag("top left", -200, -100).next.values;
  near(v["it.radius"]!, 100); near(v["it.stretch"]!, 2);
  assert.equal(drag("right", 51, 0).next.values["it.stretch"], 1);
  // Past the middle, never inside out.
  assert.ok(drag("right", -80, 0).next.values["it.stretch"]! > 0);
  assert.ok(drag("bottom", 0, -80).next.values["it.tall"]! > 0);
});

test("either end of a line goes to the finger, and the other stays, turned and scaled as it is", () => {
  const { drag, definition, values } = shapes("line", { x: 10, y: -20, length: 100, angle: 30, scale: 2 });
  const ends = (d: EntityDefinition, v: Record<string, number>) => {
    const { x, y, angle, scale } = layout(d, v, LIBRARY).it!;
    const far = turned({ x: v["it.length"]!, y: 0 }, angle, scale);
    return [x, y, x + far.x, y + far.y] as const;
  };
  const before = ends(definition, values);
  for (const [name, stays] of [["end", 0], ["start", 2]] as const) {
    const { next } = drag(name, 40, 60);
    const after = ends(next.definition, next.values);
    // Its turn is kept in whole degrees.
    near(after[stays], before[stays], name, 3); near(after[stays + 1]!, before[stays + 1]!, name, 3);
    const to = turned({ x: 40, y: 60 }, 30, 2);
    near(after[2 - stays]!, 10 + to.x, `${name} at the finger`, 3); near(after[3 - stays]!, -20 + to.y, `${name} at the finger`, 3);
  }
});

test("a side is held on its curve, and bends to the finger, whatever it follows, wherever its corners are", () => {
  SIDE_CURVES.forEach((name, curve) => {
    for (const n of [1, 4]) {
      const { drag, definition, values } = shapes("free", { radius: 50, corners: 4, curve, bend: 0.3, x2: 0.2, y4: -0.3, stretch: 1.5, angle: 25, [`bend${n}`]: 0.1 });
      const kind = componentKind(definition.components!.it!, LIBRARY);
      const drawnOf = (d: EntityDefinition, v: Record<string, number>) => drawnValues("it", d.components!.it!, kind, layout(d, v, LIBRARY).it!, v, LIBRARY);
      const drawn = drawnOf(definition, values);
      const place = (k: number) => { const c = cornerAt(4, k, drawn[`x${k}`]!, drawn[`y${k}`]!); return { x: c.x * 75, y: c.y * 50 }; };
      const [a, b] = [place(n), place((n % 4) + 1)];
      // Where the curve is, `along` and as far out as it is drawn.
      const on = (v: Record<string, number>) => {
        const side = sideOf(v, n);
        const { along } = SIDE_HOLDS[curve]!;
        const out = sideOffset(side, along);
        return { x: a.x + (b.x - a.x) * along + (b.y - a.y) * out, y: a.y + (b.y - a.y) * along - (b.x - a.x) * out };
      };
      const held = handlesOf(kind, drawn).find((h) => h.name === `side ${n}`)!;
      near(held.x, on(drawn).x, name); near(held.y, on(drawn).y, name);
      for (const bend of [-0.7, 0.6]) {
        // A finger where that bend would put it.
        const to = on({ ...drawn, curve: curve || 1, bend: 0, [`bend${n}`]: bend });
        const { next } = drag(`side ${n}`, to.x, to.y);
        near(sideOf(drawnOf(next.definition, next.values), n).bend, bend, `${name} bent ${bend}`, 0.01);
      }
      // Near straight is straight.
      const flat = on({ ...drawn, bend: 0, [`bend${n}`]: 0.02 });
      const v = drag(`side ${n}`, flat.x, flat.y).next;
      near(sideOffset(sideOf(drawnOf(v.definition, v.values), n), 0.5), 0, `${name} straight`, 1e-6);
    }
  });
});

const ring = (extra: Partial<ArrangementRoot> = {}): EntityDefinition => ({
  ...BASE,
  arrangements: { ring: { count: 6, steps: [{ use: "ring", knobs: { radius: 100 } }, { use: "face out" }, { use: "hues" }], each: { dot: { kind: "polygon", properties: { radius: 12, angle: 20 } } }, ...extra } as ArrangementRoot },
});

test("what shows while a held shape is dragged is what the edit makes, on every copy", () => {
  const { definition, values } = run(ring());
  const copies = Object.entries(definition.components!).filter(([, use]) => !isUnseen(use.kind)).map(([name]) => name);
  assert.equal(copies.length, 6);
  const shaping: Shaping = { shown: copies[2]!, control: controlName.each("ring", [], "dot"), copies };
  for (const change of [
    { ...NO_CHANGE, by: { radius: 8, stretch: 0.5 } },
    { ...NO_CHANGE, turn: 25 },
    { ...NO_CHANGE, dx: 10, dy: -6 },
    // Hues are each copy's own until one is chosen, which is then all of theirs.
    { ...NO_CHANGE, by: { "fill.h": 40, "fill.l": -0.1 } },
  ]) {
    const seen = { ...values, ...previewed(definition, shaping, change, values, LIBRARY) };
    const next = run(written(definition, shaping, change, LIBRARY));
    const [was, is] = [layout(definition, seen, LIBRARY), layout(next.definition, next.values, LIBRARY)];
    for (const copy of copies) {
      for (const key of ["x", "y", "reach"] as const) near(was[copy]![key], is[copy]![key], `${copy} ${key} ${JSON.stringify(change)}`, 0.2);
      near((((was[copy]!.angle - is[copy]!.angle + 180) % 360) + 360) % 360, 180, `${copy} angle`);
      near(seen[`${copy}.stretch`]!, next.values[`${copy}.stretch`]!, `${copy} stretch`);
      for (const key of ["fill.l", "fill.h"]) near(((seen[`${copy}.${key}`]! % 360) + 360) % 360, next.values[`${copy}.${key}`]!, `${copy} ${key} ${JSON.stringify(change)}`);
    }
  }
});

test("a path widened spreads its copies and its guide that way, and stretches none of them", () => {
  const plain = ring().arrangements!.ring!;
  const wide: ArrangementRoot = { ...plain, path: { wide: 2, tall: 0.5 } };
  copyCentres(plain, LIBRARY).forEach((c, i) => {
    const to = copyCentres(wide, LIBRARY)[i]!;
    near(to.x, c.x * 2); near(to.y, c.y * 0.5);
  });
  const out = (root: ArrangementRoot) => Math.max(...guideOf(root, LIBRARY).flat().map((p) => p.x));
  near(out(wide), 2 * out(plain));
  const [a, b] = [arrange("ring", plain, LIBRARY), arrange("ring", wide, LIBRARY)];
  near(b["ring 2 dot"]!.properties!.x!.rest!, a["ring 2 dot"]!.properties!.x!.rest! * 2);
  assert.equal(b["ring 2 dot"]!.properties!.angle!.rest, a["ring 2 dot"]!.properties!.angle!.rest);
  assert.equal(b["ring 2 dot"]!.properties!.scale!.rest, 1);
});

test("a path's width is its control's, kept with the group, on a nested path too", () => {
  const nested: ArrangementRoot = { count: 3, steps: [{ use: "ring" }], each: { small: { count: 4, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { dot: { use: "circle" } } } } } as ArrangementRoot;
  const definition = run({ ...BASE, arrangements: { ring: nested } }).definition;
  const next = withProperty(definition, `${controlName.path("ring", ["small"])}.wide`, { rest: 3 }, LIBRARY);
  const root = next.arrangements!.ring as unknown as { each: { small: { path: { wide: number } } } };
  assert.equal(root.each.small.path.wide, 3);
  const span = (r: ArrangementRoot) => Math.max(...slotsOf(r, LIBRARY).paths[0]!.lines.flat().map((p) => p.x)) - slotsOf(r, LIBRARY).paths[0]!.frame.x;
  near(span(next.arrangements!.ring!), 3 * span(definition.arrangements!.ring!), "its guide", 0.5);
  assert.equal(controlsOf("ring", next.arrangements!.ring!, LIBRARY)[1]!.slots.find((s) => s.property === "wide")!.kind.rest, 3);
});

test("a wide shape is touched along its width, and a line along its length", () => {
  const oval = ovalOf({ left: -90, right: 90, top: -30, bottom: 30 }, { x: 0, y: 0, angle: 90, scale: 1, reach: 30 });
  const wide = { entity: "a", component: "wide", label: "a", kind: "disc", x: 0, y: 0, reach: 30, oval };
  assert.equal(spotsAt(0, 80, [wide]).length, 1);
  assert.equal(spotsAt(80, 0, [wide]).length, 0);
  const line = ovalOf({ left: 0, right: 200, top: -1, bottom: 1 }, { x: 0, y: 0, angle: 0, scale: 1, reach: 200 });
  const spot = { ...wide, component: "line", kind: "line", reach: 200, oval: line };
  assert.equal(spotsAt(190, 4, [spot]).length, 1);
  assert.equal(spotsAt(-60, 0, [spot]).length, 0);
  assert.equal(spotsAt(100, 40, [spot]).length, 0);
});

test("a turn stops at eighths of a turn", () => {
  assert.equal(snapped(87), 90);
  assert.equal(snapped(-43), -45);
  assert.equal(snapped(20.4), 20);
  assert.equal(evaluate("deg(atan2(1, 1))", {}), 45);
});

test("a free polygon's corner goes to the finger, stretched or not; its box sizes it whole, its corners kept", () => {
  const { drag, definition } = shapes("free", { radius: 100, corners: 4, stretch: 2 });
  const use = definition.components!.it!;
  const of = componentKind(use, LIBRARY);
  assert.equal(of.handles!.filter((h) => h.name.startsWith("corner") && evaluate(h.when!, { corners: 4 }) > 0).length, 4, "a handle for each corner there is");
  const side = 100 * Math.SQRT1_2;
  // Its third corner is the upper right.
  let v = drag("corner 3", 180, -120).next.values;
  near(v["it.x3"]!, 180 / 200 - Math.SQRT1_2, "across", 0.002);
  near(v["it.y3"]!, -120 / 100 + Math.SQRT1_2, "down", 0.002);
  assert.equal(v["it.radius"], 100);
  v = drag("right", side * 3, 0).next.values;
  near(v["it.stretch"]!, 3); near(v["it.radius"]!, 100);
  v = drag("bottom", 0, side * 2).next.values;
  near(v["it.radius"]!, 100); near(v["it.stretch"]!, 2); near(v["it.tall"]!, 2);
  v = drag("bottom right", side * 4, side * 2).next.values;
  near(v["it.radius"]!, 200); near(v["it.stretch"]!, 2);
});

test("the room a shape takes is its box's, turned; an oval's is its own, not its box's corners", () => {
  const near = (a: object, b: object) => assert.deepEqual(Object.values(a).map((v: number) => +v.toFixed(3)), Object.values(b));
  const tall = { left: -10, right: 10, top: -40, bottom: 40 };
  near(boundsOf(tall, { x: 5, y: 0, angle: 0, scale: 2 }), { left: -15, right: 25, top: -80, bottom: 80 });
  near(boundsOf(tall, { x: 0, y: 0, angle: 90, scale: 1 }), { left: -40, right: 40, top: -10, bottom: 10 });
  const even = { left: -10, right: 10, top: -10, bottom: 10 };
  near(boundsOf(even, { x: 0, y: 0, angle: 45, scale: 1 }), { left: -14.142, right: 14.142, top: -14.142, bottom: 14.142 });
  near(boundsOf(even, { x: 0, y: 0, angle: 45, scale: 1 }, true), { left: -10, right: 10, top: -10, bottom: 10 });
  // A line lies along its turn from its place.
  near(boundsOf({ left: 0, right: 20, top: -1, bottom: 1 }, { x: 0, y: 0, angle: 90, scale: 1 }), { left: -1, right: 1, top: 0, bottom: 20 });
});

test("a drawn path's box is round its line and how thick it is, wherever it is put", () => {
  const lines = guideOf({ count: 3, steps: [{ use: "ring", knobs: { radius: 50 } }], each: {} } as unknown as ArrangementRoot, LIBRARY);
  // Three copies on it reach only half as far to one side; the line goes all the way round.
  const box = linedBounds(lines, 6, { x: 10, y: -20, angle: 0, scale: 2 })!;
  for (const [side, at] of Object.entries({ left: 10 - 106, right: 10 + 106, top: -20 - 106, bottom: -20 + 106 })) near(box[side as keyof typeof box], at, side, 0.5);
  const upright = linedBounds([[{ x: -30, y: 0 }, { x: 30, y: 0 }]], 0, { x: 0, y: 0, angle: 90, scale: 1 })!;
  for (const [side, at] of Object.entries({ left: 0, right: 0, top: -30, bottom: 30 })) near(upright[side as keyof typeof upright], at, side);
  assert.equal(linedBounds([], 6, { x: 0, y: 0, angle: 0, scale: 1 }), undefined);
});
