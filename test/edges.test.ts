// A body's stroke, corner radius and shadow (src/library/components.ts, EDGED):
// what the row holds, what a shadow adds to the drawing, and how a free
// polygon is drawn in for its corners to be rounded.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { COMPONENTS, LIBRARY, roundedCorners } from "../src/library/index.ts";
import { arrange, createScene, stepScene, type ComponentUse, type EntityDefinition } from "../src/scene/index.ts";
import { drawScene, isLaid } from "../web/render/draw.ts";
import { ROW } from "../web/render/shapes.ts";
import { shapeOf, shapeRowsOf } from "../web/ui/components.ts";
import { planLanes } from "../web/ui/lanes.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const near = (a: number, b: number, what = "", by = 1e-3) => assert.ok(Math.abs(a - b) < by, `${what} ${a}, not ${b}`);
const entity = (components: EntityDefinition["components"], more: Partial<EntityDefinition> = {}): EntityDefinition => ({ components, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...more });
const world = (definition: EntityDefinition, racks: string[] = []) => createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition, racks, position: { x: 0, y: 0 } } } }, LIBRARY);
const use = (kind: string, rests: Record<string, number>, more: Partial<ComponentUse> = {}): ComponentUse => ({ kind, properties: Object.fromEntries(Object.entries(rests).map(([name, rest]) => [name, { rest }])), ...more }) as ComponentUse;
function drawn(definition: EntityDefinition) {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(world(definition));
  const data = ((stage.children[0] as THREE.Mesh).geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array;
  return { drawing, row: (k: number) => Array.from(data.slice(k * ROW, (k + 1) * ROW)) };
}

test("every body has a stroke and a shadow, light has neither, and what has corners rounds them", () => {
  const having = (property: string) => Object.entries(COMPONENTS).filter(([, kind]) => kind.properties[property] !== undefined).map(([name]) => name);
  assert.deepEqual(having("strokeWidth"), ["disc", "polygon", "free", "ribbon", "form", "path"], "and a path, which is drawn by its stroke alone");
  assert.deepEqual(having("shadowAmount"), ["disc", "polygon", "free", "ribbon", "form"]);
  assert.deepEqual(having("fillAmount"), ["disc", "polygon", "free", "ribbon", "form", "path"], "and a path, whose fill is none until asked for");
  assert.deepEqual(having("rounding"), ["polygon", "free"]);
  assert.deepEqual(Object.entries(COMPONENTS).filter(([, kind]) => kind.properties.width?.label === "thickness").map(([name]) => name), ["ring", "line", "ribbon"], "what is a line says how thick it is");
  for (const kind of Object.values(COMPONENTS)) for (const [name, property] of Object.entries(kind.properties)) if (property.with !== undefined) assert.ok(kind.properties[property.with], `${name} goes with ${property.with}`);
});

test("a stroke is in the shape's own row; at rest there is none, and no shadow", () => {
  const plain = drawn(entity({ it: use("disc", {}) }));
  assert.equal(plain.drawing.count, 1);
  assert.deepEqual(plain.row(0).slice(16, 19), [0, 0, 0]);
  const { drawing, row } = drawn(entity({ it: use("polygon", { strokeWidth: 3, "stroke.h": 40, rounding: 5, scale: 2 }) }));
  assert.equal(drawing.count, 1);
  assert.deepEqual(row(0).slice(16, 19), [10, 6, 0], "lengths, so scaled with it");
  near(row(0)[22]!, 40);
});

test("a shadow is the shape once more, behind it, moved, blurred and in its own colour", () => {
  const { drawing, row } = drawn(entity({ it: use("disc", { radius: 50, shadowAmount: 0.5, shadowX: 10, shadowY: 20, shadowBlur: 7, strokeWidth: 4, "shadow.h": 30 }) }));
  assert.equal(drawing.count, 2);
  assert.equal(drawing.ops, undefined, "still one mesh");
  const [shadow, body] = [row(0), row(1)];
  assert.deepEqual([shadow[0], shadow[1], shadow[2]], [10, -20, 59]);
  assert.deepEqual([body[0]! + 0, body[1]! + 0, body[2]], [0, 0, 52]);
  near(shadow[6]!, 30);
  near(shadow[7]!, 0.5);
  assert.deepEqual([shadow[17], shadow[18]], [0, 7]);
  assert.deepEqual([body[17], body[18]], [4, 0]);
  near(drawing.lit.bottom, -79);
});

test("a shape with its fill taken away is its stroke, and so is its shadow", () => {
  assert.equal(drawn(entity({ it: use("disc", {}) })).row(0)[23], 0, "filled at rest");
  assert.ok(drawn(entity({ it: use("disc", { fillAmount: 0, strokeWidth: 6 }) })).row(0).every(Number.isFinite), "its own colour is not read, and none is written in its place");
  const { drawing, row } = drawn(entity({ it: use("disc", { fillAmount: 0, strokeWidth: 6, "stroke.h": 40, shadowAmount: 1, "shadow.h": 200 }) }));
  assert.equal(drawing.count, 2);
  const [shadow, body] = [row(0), row(1)];
  assert.deepEqual([body[17], body[23]], [6, 1]);
  near(body[22]!, 40);
  assert.deepEqual([shadow[17], shadow[23]], [6, 1], "the shadow of a ring is a ring");
  near(shadow[22]!, 200, "all in the shadow's colour");
});

test("a ring's line is as thick as it says, as it was drawn before at rest", () => {
  assert.deepEqual(drawn(entity({ it: use("ring", { radius: 50 }) })).row(0).slice(8, 10), [50, 2.5]);
  assert.deepEqual(drawn(entity({ it: use("ring", { radius: 50, width: 12, scale: 2 }) })).row(0).slice(8, 10), [100, 24]);
});

test("a shape fades with its shadow as one picture", () => {
  const { drawing } = drawn(entity({ it: use("disc", { shadowAmount: 1, opacity: 0.5 }) }));
  assert.equal(drawing.ops!.length, 1);
  const [laid] = drawing.ops!;
  assert.ok(isLaid(laid!) && laid.opacity === 0.5 && laid.ops.length === 1);
  assert.equal(drawing.count, 2);
});

test("what is clipped inside a shape is not on its shadow, which is drawn beneath them both", () => {
  const { drawing } = drawn(entity({ base: use("disc", { shadowAmount: 1 }), it: use("polygon", {}, { clip: "inside" }) }));
  const ops = drawing.ops!;
  assert.equal(ops.length, 2);
  assert.ok(!isLaid(ops[0]!) && isLaid(ops[1]!), "the shadow, then the picture");
  assert.equal(drawing.count, 3);
});

const values = (corners: number, rounding: number, more: Record<string, number> = {}): Record<string, number> => ({
  ...Object.fromEntries(Object.entries(COMPONENTS.free!.properties).map(([name, { rest }]) => [name, rest])), radius: 100, corners, rounding, ...more,
});

test("a free polygon with round corners is drawn in by as much, its sides staying where they were", () => {
  const side = 100 * Math.SQRT1_2;
  const { corners, rounding } = roundedCorners(values(4, 10));
  assert.equal(rounding, 10);
  for (const at of corners) {
    near(Math.abs(at.x), side - 10);
    near(Math.abs(at.y), side - 10);
  }
  const full = roundedCorners(values(4, 1000));
  near(full.rounding, side, "a square rounded all it can be is a circle", 0.1);
  const wide = roundedCorners(values(4, 1000, { stretch: 2 }));
  near(wide.rounding, side, "a rectangle, a pill", 0.1);
});

test("round sides stay the same arcs, and what cannot be rounded stays sharp", () => {
  const bent = roundedCorners(values(4, 10, { curve: 1, bend: 0.4 }));
  const radius = (half: number, bend: number) => (half * (1 + bend * bend)) / (2 * bend);
  const half = Math.hypot(bent.corners[1]!.x - bent.corners[0]!.x, bent.corners[1]!.y - bent.corners[0]!.y) / 2;
  near(radius(half, bent.sides[0]!.bend), radius(100 * Math.SQRT1_2, 0.4) - 10, "about the same centre");
  assert.equal(roundedCorners(values(4, 10, { x2: 1.8 })).rounding, 0, "it crosses itself");
  assert.equal(roundedCorners(values(4, 10, { curve: 4 })).rounding, 0, "its sides ease");
});

test("a link moves a stroke's width, a corner radius and a shadow", () => {
  const definition = entity({ it: use("polygon", {}) }, {
    racks: { move: { behaviour: "pulse", in: { beat: "hit" }, on: "it", moves: [{ to: "it.strokeWidth", scale: 10 }, { to: "it.rounding", scale: 20 }, { to: "it.shadowAmount", scale: 1 }] } },
  });
  const scene = world(definition, ["move"]);
  for (let k = 0; k < 20; k++) stepScene(scene, k === 0 ? [{ input: "hit", value: 1 }] : [], 1 / 120);
  const now = scene.entities.a!.state.values;
  assert.ok(now["it.strokeWidth"]! > 1 && now["it.rounding"]! > 2 && now["it.shadowAmount"]! > 0.1);
});

test("what only goes with a stroke or a shadow is folded away until there is one", () => {
  const folded = (rests: Record<string, number>) => {
    const components = { it: use("disc", rests) };
    const knob = (property: string) => ({ property: `it.${property}`, component: "it", label: property, type: "length" as const, rest: 0 });
    return planLanes(components, [knob("strokeWidth"), knob("stroke.l"), knob("shadowBlur")], LIBRARY)[0]!.sections.flatMap((s) => s.lanes).filter((lane) => lane.advanced).map((lane) => lane.knob.property);
  };
  assert.deepEqual(folded({}), ["it.stroke.l", "it.shadowBlur"]);
  assert.deepEqual(folded({ strokeWidth: 2 }), ["it.shadowBlur"]);
});

test("a shape a group's copies hold offers the same, and each copy is given it", () => {
  const keys = (properties: Record<string, number>) => shapeRowsOf(shapeOf({ kind: "polygon", properties }, LIBRARY)!).map((row) => row.key);
  assert.ok(["rounding", "strokeWidth", "shadowAmount"].every((key) => keys({}).includes(key)));
  assert.ok(keys({}).includes("fill.l") && !keys({ fillAmount: 0, strokeWidth: 2 }).includes("fill.l"), "with no fill, its colour is the stroke's");
  assert.ok(!keys({}).includes("stroke.l") && keys({ strokeWidth: 2 }).includes("stroke.l"));
  const made = arrange("g", { count: 3, steps: [{ use: "ring" }], each: { it: { kind: "polygon", properties: { strokeWidth: 2, shadowAmount: 1 } } } }, LIBRARY);
  assert.equal(drawn(entity(made)).drawing.count, 6, "three copies, a shadow each");
});
