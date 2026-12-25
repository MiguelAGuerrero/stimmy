// What Edit shows by itself (web/ui/alone.ts): which components, which copy
// stands for them, and how they are framed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedValues, layout, pathName, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { aloneOf, atFullest, between, framed, onto, outgrown, within, isWithin, wholeOf } from "../web/ui/alone.ts";
import type { Focus } from "../web/ui/focus.ts";

const RINGS: ArrangementRoot = {
  count: 3,
  steps: [{ use: "ring", knobs: { radius: 100 } }],
  each: { ring: { count: 4, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { dot: { kind: "disc", properties: { radius: 4 } } } }, star: { kind: "disc", properties: { radius: 6 } } },
};
const written: EntityDefinition = { components: { body: { kind: "disc", properties: { radius: 30 } } }, arrangements: { rings: RINGS }, properties: {}, nodes: {}, links: [], racks: {}, exposes: { properties: [], events: {} } } as never;
const live = createScene({ entities: { e: { definition: written, racks: [], position: { x: 0, y: 0 } } }, routes: [] } as never, LIBRARY).entities.e!;
const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
const alone = (focus: Focus, touched: readonly number[] = []) => aloneOf(live.definition, focus, touched, places, LIBRARY);
const names = (focus: Focus, touched?: readonly number[]) => [...(alone(focus, touched)?.members ?? [])].sort();

test("a part is that component; the scene and an effect on it are the whole scene", () => {
  assert.deepEqual(names({ at: "part", component: "body" }), ["body"]);
  assert.equal(alone({ at: "none" }), undefined);
  assert.equal(alone({ at: "effect", effect: "bloom" }), undefined);
});

test("a part that draws nothing itself shows what it holds, and is the scene if it holds nothing", () => {
  const definition = { ...written, arrangements: {}, components: { hub: { kind: "ring", properties: { alpha: { rest: 0 } } }, dot: { kind: "disc", properties: {}, parent: "hub" }, other: { kind: "disc", properties: {} }, hum: { kind: "voice", properties: {} } } } as EntityDefinition;
  const of = (component: string) => aloneOf(definition, { at: "part", component }, [], {}, LIBRARY);
  assert.deepEqual([...of("hub")!.members], ["hub", "dot"]);
  assert.deepEqual([...of("dot")!.members], ["dot"]);
  assert.equal(of("hum"), undefined);
});

test("what a path holds is one copy, the one touched last", () => {
  assert.deepEqual(names({ at: "held", group: "rings", key: "star" }), ["rings 1 star"]);
  assert.deepEqual(names({ at: "held", group: "rings", key: "star" }, [3]), ["rings 3 star"]);
  assert.deepEqual(names({ at: "held", group: "rings", inner: ["ring"], key: "dot" }, [2, 4]), ["rings 2 ring 4 dot"]);
});

test("a group of the copies shows all of them, to choose among", () => {
  assert.equal(names({ at: "held", group: "rings", inner: ["ring"], key: "dot", over: 0 }, [2]).length, 4);
});

test("a nested path is one copy of it, with what is on it; a group, all of it and nothing else", () => {
  assert.deepEqual(names({ at: "group", group: "rings", inner: ["ring"] }, [2]), [1, 2, 3, 4].map((n) => `rings 2 ring ${n} dot`));
  assert.equal(names({ at: "group", group: "rings" }).length, 15);
});

test("a copy is the same part as what it is a copy of, and a group's steps as the group", () => {
  const held = alone({ at: "held", group: "rings", key: "star" });
  assert.equal(alone({ at: "part", component: "rings 2 star" })!.id, held!.id);
  assert.equal(alone({ at: "step", group: "rings", step: 0 })!.id, alone({ at: "group", group: "rings" })!.id);
  assert.notEqual(held!.id, alone({ at: "group", group: "rings" })!.id);
});

test("a shape goes along with what holds it; a group, with what holds the group", () => {
  assert.equal(alone({ at: "held", group: "rings", key: "star" })!.holder, live.definition.components!["rings 1 star"]!.parent);
  assert.equal(alone({ at: "group", group: "rings", inner: ["ring"] })!.holder, pathName("rings"));
  assert.equal(alone({ at: "group", group: "rings" })!.holder, undefined);
});

test("fitted, a box fills the room, in its middle, and a tiny one is not enlarged without end", () => {
  const room = { left: 20, right: 220, top: 40, bottom: 140 };
  const view = framed({ left: 90, right: 110, top: -10, bottom: 10 }, room);
  assert.equal(view.scale, 5);
  assert.deepEqual([view.x + 100 * view.scale, view.y], [120, 90]);
  assert.equal(framed({ left: 0, right: 1, top: 0, bottom: 1 }, room).scale, 32);
  assert.equal(framed({ left: -200, right: 200, top: 0, bottom: 1 }, room).scale, 0.5);
});

test("between two views, what is looked at goes straight from one to the other, its size never past either", () => {
  const [from, to, point] = [{ x: 200, y: 240, scale: 0.8 }, { x: -900, y: 1500, scale: 12 }, { x: 90, y: -120 }];
  assert.deepEqual(between(from, to, point, 0), from);
  assert.deepEqual(between(from, to, point, 1), to);
  const at = (t: number) => {
    const view = between(from, to, point, t);
    return { scale: view.scale, x: view.x + point.x * view.scale, y: view.y + point.y * view.scale };
  };
  const steps = Array.from({ length: 21 }, (_, k) => at(k / 20));
  steps.slice(1).forEach((step, k) => assert.ok(step.scale > steps[k]!.scale));
  assert.ok(Math.abs(at(0.5).x - (at(0).x + at(1).x) / 2) < 1e-9 && Math.abs(at(0.5).y - (at(0).y + at(1).y) / 2) < 1e-9);
});

test("tried from its list, a shape is tried with all it holds, and an entity whole", () => {
  const definition = { ...written, arrangements: {}, components: { body: { kind: "disc", properties: {} }, eye: { kind: "disc", properties: {}, parent: "body" }, glint: { kind: "disc", properties: {}, parent: "eye" }, other: { kind: "disc", properties: {} } } } as EntityDefinition;
  const tried = (focus: Focus) => wholeOf(definition, focus, { id: "it", members: new Set(["body"]) }, LIBRARY) as { members?: ReadonlySet<string> };
  assert.deepEqual([...tried({ at: "part", component: "body" }).members!].sort(), ["body", "eye", "glint"]);
  assert.deepEqual([...tried({ at: "part", component: "body", own: true }).members!], ["body"]);
  assert.equal(tried({ at: "none" }).members, undefined);
});

test("the component editor stays on what is in the thing it opened on, and on nothing else", () => {
  const rings = alone({ at: "group", group: "rings" })!;
  const star = alone({ at: "held", group: "rings", key: "star" })!;
  assert.equal(isWithin(star, rings), true);
  assert.equal(isWithin(rings, star), false);
  assert.equal(isWithin(alone({ at: "part", component: "body" })!, rings), false);
  // A whole entity has all of its own in it, and is in none of its parts.
  assert.equal(isWithin(star, { id: "e" }), true);
  assert.equal(isWithin({ id: "e" }, star), false);
});

test("at its fullest, a length has all that is added to it, and a turn, a place or a colour is as it is", () => {
  const values = { "a.radius": 3, "a.angle": 0, "a.fill.l": 0.5, "a.width": 9 };
  const rests = { "a.radius": 0, "a.angle": 0, "a.fill.l": 0.5, "a.width": 2 };
  const links = [{ to: "a.radius", scale: 248 }, { to: "a.radius", scale: -20 }, { to: "a.angle", scale: 90 }, { to: "a.fill.l", scale: 0.3 }, { to: "a.width", scale: 4 }, { to: "gone.radius", scale: 5 }];
  assert.deepEqual(atFullest(values, rests, links), { "a.radius": 248, "a.angle": 0, "a.fill.l": 0.5, "a.width": 9 });
  assert.equal(atFullest(values, rests, [{ to: "a.radius", scale: 50, blend: "mix" }])["a.radius"], 3);
});

test("a frame stays while what is in it fits, and is made anew once that is past the view, or lost in it after an edit", () => {
  const about = (w: number, h = w) => ({ left: -w, right: w, top: -h, bottom: h });
  const spare = { x: 20, y: 5 };
  assert.equal(outgrown(about(100), about(104), spare, false), false);
  assert.equal(outgrown(about(100), about(104, 106), spare, false), true);
  assert.equal(outgrown(about(100), about(10), spare, false), false, "between two pulses it is small");
  assert.equal(outgrown(about(100), about(10), spare, true), true);
  assert.equal(outgrown(about(100), about(60), spare, true), false);
  assert.deepEqual(within({ left: 0, right: 100, top: 0, bottom: 10 }, { width: 40, height: 40 }), { left: 30, right: 70, top: 0, bottom: 10 });
});

test("what is chosen is framed with what it lies on, but not with a background or what is beside it", () => {
  const about = (r: number, x = 0) => ({ left: x - r, right: x + r, top: -r, bottom: r });
  const canvas = { width: 430, height: 600 };
  assert.deepEqual(onto(about(3), [about(60)], canvas), about(60));
  assert.deepEqual(onto(about(3), [about(300)], canvas), about(3));
  assert.deepEqual(onto(about(3), [about(60, 100)], canvas), about(3));
  assert.deepEqual(onto(about(80), [about(60)], canvas), about(80));
});
