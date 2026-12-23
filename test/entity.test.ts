import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble, checkEntity, colourOf, coloursOf, glyphOf, layout, reachOf, eventRules, exposedValues, instantiate, buildNodes, lookOf, withProperty, type Entity, type EntityDefinition, collectEvents } from "../src/scene/index.ts";
import { compile, createState, step, type Link } from "../src/core/index.ts";
import { gate, LIBRARY } from "../src/library/index.ts";
import { readFileSync } from "node:fs";
import { CIRCLE } from "../web/entities/circle.ts";
import { colourChange, hexToOklch } from "../web/render/colour.ts";

const circleWith = (names: readonly string[]) => instantiate(CIRCLE, names, LIBRARY);

const lamp: Entity = {
  patch: {
    properties: { brightness: { rest: 0 }, warmth: { rest: 0.5 } },
    nodes: { ...gate("switch", "on") },
    links: [{ from: "switch", to: "brightness", scale: 1 }],
  },
  exposes: { properties: ["brightness"], events: { lit: { when: "switch.on", carry: { level: "brightness" } } } },
};

test("assemble adds a rack's nodes, links and events to the entity", () => {
  const flicker = { nodes: { ...gate("flick", "spark") }, links: [], events: { flicked: { when: "flick.on" } } };
  const lit = assemble(lamp, { flicker });
  assert.ok("flick" in (lit.patch.nodes ?? {}));
  assert.deepEqual(Object.keys(lit.exposes.events), ["lit", "flicked"]);
  assert.deepEqual(lit.exposes.properties, ["brightness"]);
});

test("assemble refuses an event announced twice", () => {
  assert.throws(() => assemble(lamp, { twice: { nodes: {}, links: [], events: { lit: { when: "switch" } } } }), /"lit" is announced twice/);
});

test("checkEntity refuses an exposed property or event the patch does not have", () => {
  checkEntity(lamp);
  assert.throws(() => checkEntity({ ...lamp, exposes: { ...lamp.exposes, properties: ["colour"] } }), /"colour" is not a property/);
  assert.throws(() => checkEntity({ ...lamp, exposes: { ...lamp.exposes, events: { gone: { when: "nothing" } } } }), /"nothing"/);
});

test("only exposed properties are visible from outside", () => {
  const state = createState(lamp.patch);
  step(lamp.patch, state, { on: 1 }, 0.1);
  assert.deepEqual(exposedValues(lamp, state), { brightness: 1 });
});

test("the entity's events are rules for the events module", () => {
  const state = createState(lamp.patch);
  step(lamp.patch, state, { on: 1 }, 0.1);
  assert.deepEqual(collectEvents(state, eventRules(lamp)), [{ name: "lit", time: 0.1, values: { level: 1 } }]);
});

test("the circle announces excitement: excited on a steady bar, calming 3 s after the last", () => {
  const circle = circleWith(["excitement"]);
  const rules = eventRules(circle);
  const state = createState(circle.patch);
  const heard: { name: string; time: number }[] = [];
  const run = (hit: number) => {
    step(circle.patch, state, { hit }, 0.01);
    for (const e of collectEvents(state, rules)) heard.push({ name: e.name, time: e.time });
  };
  for (let t = 0; t < 4; t++) { run(1); for (let i = 0; i < 49; i++) run(0); }
  for (let i = 0; i < 500; i++) run(0);
  const names = (n: string) => heard.filter((e) => e.name === n);
  assert.equal(names("hit").length, 4);
  assert.equal(names("beat").length, 1);
  assert.equal(names("excited").length, 1);
  assert.equal(names("excited hit").length, 1, "the hit that excites it is already an excited hit");
  assert.equal(names("calming").length, 1);
  assert.ok(Math.abs(names("calming")[0]!.time - names("excited")[0]!.time - 3) < 0.02);
});

test("without excitement the circle announces only hits", () => {
  assert.deepEqual(Object.keys(circleWith(["breathing"]).exposes.events), ["hit"]);
});

// ---------------------------------------------------------------- definitions as data

test("the circle is plain data: it survives a JSON round trip unchanged", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(CIRCLE)), CIRCLE);
});

test("circle.ts defines no functions", () => {
  const source = readFileSync(new URL("../web/entities/circle.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(source, /\bfunction\b|=>|\bclass\b/);
});

test("the circle built from JSON runs exactly as the circle built from its definition", () => {
  const loaded = JSON.parse(JSON.stringify(CIRCLE)) as EntityDefinition;
  const a = circleWith(["breathing", "excitement"]);
  const b = instantiate(loaded, ["breathing", "excitement"], LIBRARY);
  assert.deepEqual(b, a);
});

test("the circle's red is blue turned the short way to #ff0000", () => {
  const p = instantiate(CIRCLE, [], LIBRARY).patch.properties;
  const blue = { l: p["disc.fill.l"]!.rest, c: p["disc.fill.c"]!.rest, h: p["disc.fill.h"]!.rest };
  const change = colourChange(blue, hexToOklch("#ff0000"));
  for (const part of ["disc", "halo"]) {
    for (const channel of ["l", "c", "h"] as const) {
      const link = CIRCLE.racks.redness.moves.find((m) => m.to === `${part}.fill.${channel}`)!;
      assert.equal(link.blend, "mix", `${part} ${channel}`);
      assert.ok(Math.abs(link.toward! - (blue[channel] + change[channel])) < 1e-9, `${part} ${channel}`);
    }
  }
});

test("a preset is expanded under the key it is written with", () => {
  assert.deepEqual(buildNodes({ g: { preset: "gate", input: "note" } }, LIBRARY), gate("g", "note"));
});

test("a behaviour is on one of the entity's components, and may move any of its properties (a shared motion)", () => {
  const on = (component: string, to: string) => ({ ...CIRCLE, racks: { b: { behaviour: "breathes", on: component, moves: [{ to }] } } }) as EntityDefinition;
  assert.doesNotThrow(() => instantiate(on("disc", "halo.alpha"), ["b"], LIBRARY), "the halo hangs off the disc");
  assert.throws(() => instantiate(on("square", "disc.radius"), ["b"], LIBRARY), /not one of its components/);
  assert.doesNotThrow(() => instantiate(on("halo", "disc.radius"), ["b"], LIBRARY), "one motion, shared by the halo and the disc");
  const named = { ...CIRCLE, racks: { b: { behaviour: "breathes", on: "disc", moves: [{ to: "disc.radius", from: "nothing" }] } } } as EntityDefinition;
  assert.throws(() => instantiate(named, ["b"], LIBRARY), /has no output "nothing"/);
});

test("an unknown preset, phase, rack or setting is refused", () => {
  assert.throws(() => buildNodes({ g: { preset: "gait", input: "note" } }, LIBRARY), /no preset is called "gait"/);
  assert.throws(() => buildNodes({ g: { preset: "gate", inptu: "note" } }, LIBRARY), /"gate" has no setting "inptu"/);
  const states = (phase: string) => ({ s: { initial: "a", states: { a: { phase: { phase } } } } });
  assert.throws(() => buildNodes(states("hodl"), LIBRARY), /no phase is called "hodl"/);
  const bare: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
  assert.throws(() => instantiate({ ...bare, racks: { x: { rack: "sleeping" } } }, ["x"], LIBRARY), /no rack is called "sleeping"/);
  assert.throws(() => instantiate(bare, ["breathing"], LIBRARY), /no rack "breathing"/);
});

test("states compile into a group: each state's phase, a switch for each of its on", () => {
  const nodes = buildNodes({
    light: {
      initial: "off",
      states: {
        off: { phase: { phase: "hold", value: 0 }, on: { flick: "on" } },
        on: { phase: { phase: "ramp", to: 1, duration: 0.5, curve: "linear" }, on: { flick: "off", done: "off" } },
      },
    },
  }, LIBRARY);
  const group = nodes.light;
  assert.ok(group !== undefined && group.op === "group");
  assert.equal(group.start, "off");
  assert.deepEqual(group.switches, [
    { from: "off", when: "flick", to: "on" },
    { from: "on", when: "flick", to: "off" },
    { from: "on", when: "done", to: "off" },
  ]);
  assert.throws(() => buildNodes({ l: { initial: "nowhere", states: {} } }, LIBRARY), /initial state "nowhere"/);
  assert.throws(() => buildNodes({ l: { initial: "a", states: { a: { phase: { phase: "hold", value: 0 }, on: { x: "b" } } } } }, LIBRARY), /"b", which is not a state/);
});

test("an entity records which rack brought each of its links, in the order compile keeps them (34.M5)", () => {
  const circle = circleWith(["excitement", "breathing"]);
  const links = compile(circle.patch).links;
  assert.equal(circle.linkRacks?.length, links.length);
  const own = CIRCLE.links.length;
  assert.ok(circle.linkRacks!.slice(0, own).every((r) => r === null), "the entity's own links first");
  // Racks are assigned in the definition's order, whatever order they are named in.
  const order = Object.keys(CIRCLE.racks).filter((r) => r === "excitement" || r === "breathing");
  assert.deepEqual([...new Set(circle.linkRacks!.slice(own))], order);
  const flicker = { nodes: { ...gate("flick", "spark") }, links: [{ from: "flick", to: "warmth", scale: 1 }] };
  assert.deepEqual(assemble(lamp, { flicker }).linkRacks, [null, "flicker"]);
});

// ---------------------------------------------------------------- components (docs/model-review.md, point 7)

test("components give an entity their kind's properties, named under the component, with the rests it changes", () => {
  const entity = instantiate(CIRCLE, [], LIBRARY);
  const p = entity.patch.properties;
  assert.deepEqual(p["disc.radius"], { rest: 80, range: { min: 20, max: 160 } });
  assert.equal(p["disc.fill.h"]!.rest, 258.2, "from the kind");
  assert.deepEqual(p["halo.scale"], { rest: 1, range: { min: 0, max: 10 } }, "every component has a place");
  assert.equal(p["halo.x"]!.rest, 0);
  assert.ok(entity.exposes.properties.includes("halo.alpha"), "exposed for the renderer");
  assert.equal(lookOf(CIRCLE), "disc + glow + ring");
  assert.deepEqual(coloursOf(CIRCLE, LIBRARY), ["disc.fill", "disc.stroke", "disc.shadow", "glow.fill", "halo.fill"]);
  assert.equal(glyphOf(CIRCLE, LIBRARY), "●");
});

test("every kind's roles name its own properties: its reach a length, each colour three channels", () => {
  for (const [name, kind] of Object.entries(LIBRARY.components ?? {})) {
    if (kind.heard === true || kind.unseen === true) assert.equal(kind.reach, undefined, `${name} is heard or unseen, and reaches nowhere`);
    else assert.equal(kind.properties[kind.reach!]?.type, "length", `${name}'s reach`);
    for (const colour of kind.colours ?? []) for (const channel of ["l", "c", "h"]) assert.ok(kind.properties[`${colour}.${channel}`], `${name}'s ${colour}.${channel}`);
  }
});

test("layout, reach and colour are read from the kinds, never from a property's name", () => {
  const at = layout(CIRCLE, {}, LIBRARY);
  assert.deepEqual(at.disc, { x: 0, y: 0, scale: 1, angle: 0, reach: 80 }, "at rest");
  assert.equal(reachOf(CIRCLE, {}, LIBRARY), 104, "the halo reaches farthest");
  assert.equal(reachOf(CIRCLE, { "halo.radius": 0, "disc.radius": 90, "disc.x": 30, "disc.y": 40, "disc.scale": 2 }, LIBRARY), 50 + 180);
  assert.deepEqual(colourOf(CIRCLE, { "disc.fill.l": 0.5, "disc.fill.c": 0.1, "disc.fill.h": 20 }, LIBRARY), { l: 0.5, c: 0.1, h: 20 });
  assert.equal(colourOf(CIRCLE, {}, LIBRARY), undefined, "no values, no colour");
});

test("a nested component moves and scales with its parent; anchored at the edge, its reach starts there", () => {
  const nested: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, components: {
    body: { kind: "disc", properties: { radius: { rest: 50 } } },
    moon: { kind: "disc", parent: "body", properties: { radius: { rest: 10 }, x: { rest: 100 } } },
    rim: { kind: "ring", parent: "body", anchor: "edge", properties: { radius: { rest: 5 } } },
  } };
  const at = layout(nested, { "body.x": 20, "body.scale": 2 }, LIBRARY);
  assert.deepEqual(at.moon, { x: 220, y: 0, scale: 2, angle: 0, reach: 20 }, "moved and scaled with the body");
  assert.deepEqual(at.rim, { x: 20, y: 0, scale: 2, angle: 0, reach: 110 }, "5 px beyond the body's edge, scaled");
  assert.doesNotThrow(() => instantiate(nested, [], LIBRARY));
  assert.throws(() => instantiate({ ...nested, components: { rim: { kind: "ring", parent: "body" }, body: { kind: "disc" } } }, [], LIBRARY), /not an earlier component/);
  assert.throws(() => instantiate({ ...nested, components: { body: { kind: "disc", anchor: "edge" } } }, [], LIBRARY), /nested in nothing/);
});

test("a component with an unknown kind or property, or a property named twice, is refused", () => {
  const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } satisfies EntityDefinition;
  assert.throws(() => instantiate({ ...base, components: { a: { kind: "blob" } } }, [], LIBRARY), /no component kind is called "blob"/);
  assert.throws(() => instantiate({ ...base, components: { a: { kind: "disc", properties: { width: { rest: 1 } } } } }, [], LIBRARY), /no property "width"/);
  assert.throws(() => instantiate({ ...base, components: { a: { kind: "disc" } }, properties: { "a.radius": { rest: 1 } } }, [], LIBRARY), /both its own and its component's/);
});

test("an edit to a component's property goes to that component; any other to the entity's own", () => {
  const edited = withProperty(CIRCLE, "disc.radius", { rest: 90 });
  assert.deepEqual(edited.components!.disc!.properties!.radius, { rest: 90 });
  assert.equal(edited.components!.halo, CIRCLE.components.halo);
  assert.deepEqual(withProperty(CIRCLE, "spin", { rest: 0 }).properties, { spin: { rest: 0 } });
});
