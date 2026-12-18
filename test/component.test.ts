import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble, checkComponent, eventRules, exposedValues, type Component } from "../src/component.ts";
import { collectEvents } from "../src/events.ts";
import { createState, step } from "../src/step.ts";
import { gate } from "../src/presets/index.ts";
import { circleWith } from "../web/circle.ts";

const lamp: Component = {
  patch: {
    properties: { brightness: { rest: 0 }, warmth: { rest: 0.5 } },
    nodes: { ...gate("switch", "on") },
    links: [{ from: "switch", to: "brightness", scale: 1 }],
  },
  exposes: { properties: ["brightness"], events: { lit: { when: "switch.on", carry: { level: "brightness" } } } },
};

test("assemble adds a behaviour's nodes, links and events to the component", () => {
  const flicker = { nodes: { ...gate("flick", "spark") }, links: [], events: { flicked: { when: "flick.on" } } };
  const lit = assemble(lamp, [flicker]);
  assert.ok("flick" in (lit.patch.nodes ?? {}));
  assert.deepEqual(Object.keys(lit.exposes.events), ["lit", "flicked"]);
  assert.deepEqual(lit.exposes.properties, ["brightness"]);
});

test("assemble refuses an event announced twice", () => {
  assert.throws(() => assemble(lamp, [{ nodes: {}, links: [], events: { lit: { when: "switch" } } }]), /"lit" is announced twice/);
});

test("checkComponent refuses an exposed property or event the patch does not have", () => {
  checkComponent(lamp);
  assert.throws(() => checkComponent({ ...lamp, exposes: { ...lamp.exposes, properties: ["colour"] } }), /"colour" is not a property/);
  assert.throws(() => checkComponent({ ...lamp, exposes: { ...lamp.exposes, events: { gone: { when: "nothing" } } } }), /"nothing"/);
});

test("only exposed properties are visible from outside", () => {
  const state = createState(lamp.patch);
  step(lamp.patch, state, { on: 1 }, 0.1);
  assert.deepEqual(exposedValues(lamp, state), { brightness: 1 });
});

test("the component's events are rules for the events module", () => {
  const state = createState(lamp.patch);
  step(lamp.patch, state, { on: 1 }, 0.1);
  assert.deepEqual(collectEvents(state, eventRules(lamp)), [{ name: "lit", time: 0.1, values: { level: 1 } }]);
});

test("the circle announces excitement: excited on a steady bar, calming 3 s after the last", () => {
  const circle = circleWith(["excitement"]);
  checkComponent(circle);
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
