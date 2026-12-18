import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble, checkEntity, eventRules, exposedValues, instantiate, buildNodes, type Entity, type EntityDefinition, collectEvents } from "../src/scene/index.ts";
import { createState, step } from "../src/core/index.ts";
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

test("assemble adds a behaviour's nodes, links and events to the entity", () => {
  const flicker = { nodes: { ...gate("flick", "spark") }, links: [], events: { flicked: { when: "flick.on" } } };
  const lit = assemble(lamp, [flicker]);
  assert.ok("flick" in (lit.patch.nodes ?? {}));
  assert.deepEqual(Object.keys(lit.exposes.events), ["lit", "flicked"]);
  assert.deepEqual(lit.exposes.properties, ["brightness"]);
});

test("assemble refuses an event announced twice", () => {
  assert.throws(() => assemble(lamp, [{ nodes: {}, links: [], events: { lit: { when: "switch" } } }]), /"lit" is announced twice/);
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
  const run = (tap: number) => {
    step(circle.patch, state, { tap }, 0.01);
    for (const e of collectEvents(state, rules)) heard.push({ name: e.name, time: e.time });
  };
  for (let t = 0; t < 4; t++) { run(1); for (let i = 0; i < 49; i++) run(0); }
  for (let i = 0; i < 500; i++) run(0);
  const names = (n: string) => heard.filter((e) => e.name === n);
  assert.equal(names("tap").length, 4);
  assert.equal(names("beat").length, 1);
  assert.equal(names("excited").length, 1);
  assert.equal(names("excited tap").length, 1, "the tap that excites it is already an excited tap");
  assert.equal(names("calming").length, 1);
  assert.ok(Math.abs(names("calming")[0]!.time - names("excited")[0]!.time - 3) < 0.02);
});

test("without excitement the circle announces only taps", () => {
  assert.deepEqual(Object.keys(circleWith(["breathing"]).exposes.events), ["tap"]);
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
  const { properties: p, links } = CIRCLE;
  const change = colourChange({ l: p["fill.l"].rest, c: p["fill.c"].rest, h: p["fill.h"].rest }, hexToOklch("#ff0000"));
  for (const channel of ["l", "c", "h"] as const) {
    const link = links.find((l) => l.from === "redness" && l.to === `fill.${channel}`)!;
    assert.ok(Math.abs(link.scale - change[channel]) < 1e-9, channel);
  }
});

test("a preset is expanded under the key it is written with", () => {
  assert.deepEqual(buildNodes({ g: { preset: "gate", input: "press" } }, LIBRARY), gate("g", "press"));
});

test("an unknown preset, phase, behaviour or setting is refused", () => {
  assert.throws(() => buildNodes({ g: { preset: "gait", input: "press" } }, LIBRARY), /no preset is called "gait"/);
  assert.throws(() => buildNodes({ g: { preset: "gate", inptu: "press" } }, LIBRARY), /"gate" has no setting "inptu"/);
  const states = (phase: string) => ({ s: { initial: "a", states: { a: { phase: { phase } } } } });
  assert.throws(() => buildNodes(states("hodl"), LIBRARY), /no phase is called "hodl"/);
  const bare: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
  assert.throws(() => instantiate({ ...bare, behaviours: { x: { behaviour: "sleeping" } } }, ["x"], LIBRARY), /no behaviour is called "sleeping"/);
  assert.throws(() => instantiate(bare, ["breathing"], LIBRARY), /no behaviour "breathing"/);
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
