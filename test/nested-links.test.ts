// Links on what is nested in a group (docs/path-plan.md, stage 2): every path,
// every held shape and every group of copies over one has properties of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { controlName, controlsOf, createScene, expandRepeats, exposedValues, layout, replaceEntity, slotsOf, stepScene, withProperty, type ArrangementRoot, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import { openAsComponents, partLabel, pruned, unmade, withArrangement } from "../web/ui/compose.ts";
import { goesRound, startingAmount, suits } from "../web/ui/links.ts";
import { steppedInto, steppedOut } from "../web/ui/focus-places.ts";
import type { Focus } from "../web/ui/focus.ts";
import type { Knob } from "../web/ui/entity-graph.ts";

const RINGS: ArrangementRoot = {
  count: 12,
  steps: [{ use: "ring", knobs: { radius: 100 } }],
  each: { ring: { count: 6, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { dot: { kind: "disc", properties: { radius: 4 }, over: [{ name: "every 2nd", where: "i % 2 == 0", set: {} }] } } } },
};
const inner = controlName.path("ring", ["ring"]);
const dot = controlName.each("ring", ["ring"], "dot");
const second = controlName.over("ring", ["ring"], "dot", { name: "every 2nd", where: "0", set: {} });
const entityOf = (moves: Record<string, BehaviourUse> = {}): EntityDefinition => ({ arrangements: { ring: RINGS }, properties: {}, nodes: {}, links: [], racks: moves, exposes: { properties: [], events: {} } });
const spins = (component: string, property: string, scale: number, behaviour = "spins"): BehaviourUse => ({ behaviour, on: component, moves: [{ to: `${component}.${property}`, scale }] });

/** The scene's group after `seconds`, with these links running: where every shape is. */
function after(seconds: number, moves: Record<string, BehaviourUse>) {
  const world = createScene({ entities: { e: { definition: entityOf(moves), racks: Object.keys(moves), position: { x: 0, y: 0 } } }, routes: [] } as never, LIBRARY);
  for (let i = 0; i < Math.round(seconds * 120); i++) stepScene(world, [], 1 / 120);
  const live = world.entities.e!;
  return { live, places: layout(live.definition, exposedValues(live.entity, live.state), LIBRARY), values: live.state.values };
}
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.05, `${what}: ${a}, not ${b}`);

test("every level of a nest has a control, with its place and its own properties", () => {
  const controls = controlsOf("ring", RINGS, LIBRARY);
  assert.deepEqual(controls.map((c) => c.component), ["ring (path)", inner, dot, second]);
  assert.deepEqual(controls[1]!.slots.map((s) => s.property).sort(), ["along", "angle", "fillAmount", "inside.c", "inside.h", "inside.l", "opacity", "ring.radius", "ring.start", "scale", "stroke.c", "stroke.h", "stroke.l", "strokeEnd", "strokeShift", "strokeStart", "strokeTaper", "strokeWidth", "tall", "wide", "x", "y"], "its place, its layout's knobs, and its stroke and fill");
  const definition = expandRepeats(entityOf(), LIBRARY);
  assert.deepEqual([inner, dot, second].map((c) => partLabel(definition, c)), ["ring › ring", "ring › ring › dot", "ring › ring › dot · every 2nd"]);
});

test("a control nothing drives costs nothing: no nodes, no links", () => {
  const definition = expandRepeats(entityOf(), LIBRARY);
  assert.equal(Object.keys(definition.nodes).length, 0);
  assert.equal(definition.links.length, 0);
});

test("a link on the outer path's turn carries every inner ring round; on the inner, each turns where it is", () => {
  const rest = after(0, {}).places;
  const outer = after(1, { a: spins("ring (path)", "angle", 90) }).places;
  // A quarter turn: copy 1's dot 1 goes from the right to the bottom.
  near(outer["ring 1 ring 1 dot"]!.x, 0, "x");
  near(outer["ring 1 ring 1 dot"]!.y, 120, "y");
  const each = after(1, { a: spins(inner, "angle", 90) }).places;
  near(each["ring 1 ring 1 dot"]!.x, 100, "about its own ring's middle, x");
  near(each["ring 1 ring 1 dot"]!.y, 20, "and y");
  near(rest["ring 1 ring 1 dot"]!.x, 120, "at rest");
});

test("a link on an inner radius, on what is held and on some of it, moves those copies and no others", () => {
  const wide = after(1, { a: spins(inner, "ring.radius", 10) }).places;
  near(wide["ring 1 ring 1 dot"]!.x, 130, "ten farther out");
  const big = after(1, { a: spins(dot, "radius", 3) }).values;
  near(big["ring 1 ring 1 dot.radius"]!, 7, "every dot");
  near(big["ring 12 ring 6 dot.radius"]!, 7, "of every ring");
  const some = after(1, { a: spins(second, "radius", 3) }).values;
  near(some["ring 1 ring 1 dot.radius"]!, 7, "copy 1 is picked");
  near(some["ring 1 ring 2 dot.radius"]!, 4, "copy 2 is not");
});

test("links on several levels add up as they nest", () => {
  const both = after(1, { a: spins("ring (path)", "angle", 90), b: spins(inner, "angle", 90), c: spins(dot, "radius", 2) });
  near(both.places["ring 1 ring 1 dot"]!.x, -20, "carried a quarter round and turned a quarter more");
  near(both.places["ring 1 ring 1 dot"]!.y, 100, "y");
  near(both.values["ring 1 ring 1 dot.radius"]!, 6, "and bigger");
});

test("a control's rest is written where the group keeps it, and an edit elsewhere leaves its links", () => {
  const start = expandRepeats(entityOf({ a: spins(inner, "angle", 90) }), LIBRARY);
  const turned = withProperty(start, `${inner}.angle`, { rest: 30 }, LIBRARY).arrangements!.ring as { each: Record<string, { path?: { angle?: number }; steps?: { knobs: Record<string, number> }[] }> };
  assert.equal(turned.each.ring!.path!.angle, 30);
  const wider = withProperty(start, `${inner}.ring.radius`, { rest: 33 }, LIBRARY).arrangements!.ring as typeof turned;
  assert.equal(wider.each.ring!.steps![0]!.knobs.radius, 33);
  assert.equal(pruned(start, ["a"], LIBRARY).definition, start);
});

test("taking a step away takes the links on its knobs with it, and nothing else", () => {
  const start = entityOf({ a: spins(inner, "ring.radius", 5), b: { ...spins(inner, "angle", 5), moves: [{ to: `${inner}.angle`, scale: 5 }, { to: `${inner}.ring.start`, scale: 1 }] } });
  const level = (RINGS as unknown as { each: Record<string, { count: number; each: object }> }).each.ring!;
  const without = withArrangement(start, "ring", { ...RINGS, each: { ring: { ...level, steps: [] } } } as unknown as ArrangementRoot);
  const left = pruned(without, ["a", "b"], LIBRARY);
  assert.deepEqual(left.racks, ["b"]);
  assert.deepEqual((left.definition.racks!.b as BehaviourUse).moves.map((m) => m.to), [`${inner}.angle`]);
  assert.equal(left.definition.racks!.a, undefined);
});

test("every nested path is found where its copy put it", () => {
  const { paths } = slotsOf(RINGS, LIBRARY);
  assert.equal(paths.length, 12);
  assert.deepEqual(paths[3]!.inner, ["ring"]);
  assert.deepEqual(paths[3]!.chain, [4]);
  near(paths[3]!.frame.y, 100, "copy 4 at the bottom");
});

test("the guide of a nested path is the same drawn for every copy alike, and its own where the copies differ", () => {
  const ringAt = (radius: string | number): ArrangementRoot => ({ ...RINGS, each: { ring: { ...(RINGS.each.ring as object), steps: [{ use: "ring", knobs: { radius } }] } } }) as unknown as ArrangementRoot;
  // How far each inner ring's line keeps from its own centre.
  const radii = (root: ArrangementRoot) => slotsOf(root, LIBRARY).paths.map(({ frame, lines }) => lines.flat().map((p) => Math.hypot(p.x - frame.x, p.y - frame.y)));
  for (const all of radii(ringAt(20))) {
    assert.ok(all.length > 20);
    for (const r of all) near(r, 20, "every ring alike");
  }
  radii(ringAt("20 + parent.i")).forEach((all, i) => all.forEach((r) => near(r, 20 + i, `ring ${i + 1}, by its own number`)));
});

test("a spin suits only what goes round, and starts at a tenth of a turn a second", () => {
  const knob = (property: string, type: Knob["type"], more: Partial<Knob> = {}): Knob => ({ property, component: "c", label: property, type, rest: 0, ...more });
  assert.ok(goesRound(knob("c.angle", "angle")) && goesRound(knob("c.ring.start", "number", { wraps: true })));
  assert.equal(suits("spins", knob("c.radius", "length")), false);
  assert.equal(startingAmount("spins", knob("c.angle", "angle")), 36);
  assert.equal(startingAmount("breathes", knob("c.scale", "number", { rest: 1, min: 0, max: 10 })), 0.2);
  assert.ok(startingAmount("breathes", knob("c.x", "length")) > 1, "a place at 0 still moves enough to see");
});

test("touches go in a level at a time, wherever they land, and one outside goes back out the same way", () => {
  const touchDot = (from: Focus) => steppedInto(from, "ring", ["ring", "dot"], true);
  const outer: Focus = { at: "group", group: "ring" };
  const middle: Focus = { at: "group", group: "ring", inner: ["ring"] };
  const held: Focus = { at: "held", group: "ring", inner: ["ring"], key: "dot" };
  assert.deepEqual(touchDot({ at: "none" }), outer);
  assert.deepEqual(touchDot({ at: "group", group: "another" }), outer);
  assert.deepEqual(touchDot(outer), middle);
  assert.deepEqual(touchDot(middle), held);
  assert.deepEqual(touchDot(held), held);
  assert.deepEqual(steppedInto(held, "ring", ["ring"], false), middle, "a ring's line, from its dot");
  assert.deepEqual(steppedInto({ at: "group", group: "ring", inner: ["spiral"] }, "ring", ["ring", "dot"], true), middle, "in another branch, where they part");
  assert.deepEqual([held, middle, outer].map(steppedOut), [middle, { ...outer, inner: [] }, { at: "none" }]);
  assert.deepEqual(steppedOut({ at: "step", group: "ring", inner: ["ring"], step: 0 }), middle);
});

test("editing a group with links again and again leaves nothing behind", () => {
  const moves = { a: spins(dot, "radius", 3), b: spins(inner, "ring.radius", 10), c: spins(second, "radius", 1) };
  const world = createScene({ entities: { e: { definition: entityOf(moves), racks: Object.keys(moves), position: { x: 0, y: 0 } } }, routes: [] } as never, LIBRARY);
  const size = () => [world.entities.e!.definition.links.length, Object.keys(world.entities.e!.definition.nodes).length, world.entities.e!.entity.patch.links.length];
  const first = size();
  assert.ok(first[0]! > 0, "its copies follow their controls by links");
  for (let k = 1; k <= 5; k++) {
    const live = world.entities.e!;
    const spec = live.entity.patch.properties[`${dot}.fill.l`]!;
    replaceEntity(world, "e", { definition: withProperty(live.definition, `${dot}.fill.l`, { ...spec, rest: k / 10 }, LIBRARY) });
    assert.deepEqual(size(), first, `after edit ${k}`);
  }
  assert.deepEqual(unmade(world.entities.e!.definition).links, [], "and none of them is kept");
});

test("a scene kept with links left behind by earlier edits opens without them", () => {
  const moves = { a: spins(dot, "radius", 3) };
  const clean = expandRepeats(entityOf(moves), LIBRARY);
  const heavy = expandRepeats({ ...entityOf(moves), links: [...clean.links, ...clean.links, ...clean.links] }, LIBRARY);
  assert.deepEqual(heavy.links, clean.links);
});

test("links of the entity's own stay, and those of a group opened as components, beside another group", () => {
  const moves = { a: spins(dot, "radius", 3) };
  const own = { from: "one", to: "ring 1 ring 1 dot.alpha", scale: 1, blend: "set" as const };
  const followed = { from: `${dot}.radius`, to: "mine.radius", scale: 1, blend: "set" as const };
  const written: EntityDefinition = { ...entityOf(moves), components: { mine: { kind: "disc" } }, nodes: { one: { op: "constant", value: 1 } }, links: [own, followed] };
  const made = expandRepeats(written, LIBRARY);
  assert.deepEqual(unmade(made).links, [own, followed]);
  const both = expandRepeats({ ...written, links: [], arrangements: { ring: RINGS, other: RINGS } }, LIBRARY);
  const opened = expandRepeats(openAsComponents(both, "ring"), LIBRARY);
  const follow = (d: EntityDefinition) => d.links.filter((link) => link.from === `${dot}.radius`).length;
  assert.ok(follow(both) > 0);
  assert.equal(follow(opened), follow(both), "its copies follow their control still");
  assert.equal(follow(expandRepeats(unmade(opened), LIBRARY)), follow(both), "kept and opened again too");
});
