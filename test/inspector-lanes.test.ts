// The Inspector as lanes in sections (web/ui/lanes.ts, docs/mockups/lanes.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { withProperty, type ComponentUse, type EntityDefinition } from "../src/scene/index.ts";
import { brief, changed, placeLine, planLanes, sectionLine, shows, Trace } from "../web/ui/lanes.ts";
import type { Knob } from "../web/ui/entity-graph.ts";

const knob = (component: string, key: string, label = key): Knob => ({ property: `${component}.${key}`, component, label, type: "number", rest: 0 });
const colour = (component: string): Knob => ({ property: `${component}.fill.l`, channels: ["l", "c", "h"].map((c) => `${component}.fill.${c}`), component, label: "colour", type: "colour", rest: 0.8, rests: [0.8, 0.09, 258] });
const place = (component: string) => ["x", "y", "scale", "angle"].map((key) => knob(component, key));

const components: Record<string, ComponentUse> = { disc: { kind: "disc" }, voice: { kind: "voice" }, glow: { kind: "glow", parent: "disc" } };
const knobs: Knob[] = [
  knob("disc", "radius", "size"), colour("disc"), ...place("disc"),
  knob("voice", "level", "loudness"), knob("voice", "edge"), ...place("voice"),
  knob("glow", "radius", "starts at"), knob("glow", "strength", "brightness"), knob("glow", "spread"), colour("glow"), ...place("glow"),
];

test("every property of a kind says its section; place is Transform, colour is Appearance", () => {
  for (const [kind, spec] of Object.entries(COMPONENTS)) {
    for (const [key, property] of Object.entries(spec.properties)) {
      if (key.startsWith("fill.")) assert.equal(property.section, "appearance", `${kind}.${key}`);
      if (spec.heard === true) assert.equal(property.section, "sound", `${kind}.${key}`);
    }
  }
  for (const [key, property] of Object.entries(LIBRARY.place ?? {})) assert.equal(property.section, key === "opacity" ? "appearance" : "transform");
});

test("components become folders in the order they hang, their lanes in sections in the Inspector's order", () => {
  const plan = planLanes(components, knobs, LIBRARY);
  assert.deepEqual(plan.map((f) => [f.component, f.depth]), [["disc", 0], ["glow", 1], ["voice", 0]], "a nested component follows its parent");
  const disc = plan[0]!;
  assert.deepEqual(disc.sections.map((s) => s.section), ["transform", "shape", "appearance"]);
  assert.deepEqual(disc.sections[1]!.lanes.map((l) => l.knob.label), ["size"]);
  assert.deepEqual(disc.sections[2]!.lanes.map((l) => l.knob.label), ["colour"]);
  const glow = plan[1]!;
  const shape = glow.sections.find((s) => s.section === "shape")!;
  assert.deepEqual(shape.lanes.map((l) => [l.knob.label, l.advanced]), [["starts at", true], ["spread", false]], "a glow's start is rare: under Advanced");
  assert.deepEqual(glow.sections.find((s) => s.section === "appearance")!.lanes.map((l) => l.knob.label), ["brightness", "colour"]);
});

test("a kind heard, not seen, has no Transform; its rarer knobs fold under Advanced", () => {
  const voice = planLanes(components, knobs, LIBRARY).find((f) => f.component === "voice")!;
  assert.deepEqual(voice.sections.map((s) => s.section), ["sound"]);
  assert.deepEqual(voice.sections[0]!.lanes.map((l) => [l.knob.label, l.advanced]), [["loudness", false], ["edge", true]]);
});

test("a lane is changed when the definition writes it otherwise than it started", () => {
  const original: EntityDefinition = { properties: {}, components: { disc: { kind: "disc", properties: { radius: { rest: 80, range: { min: 20, max: 160 } } } } }, exposes: { properties: [], events: {} }, nodes: {}, links: [] };
  assert.equal(changed(original, original, ["disc.radius"]), false);
  const edited = withProperty(original, "disc.radius", { rest: 90, range: { min: 20, max: 160 } });
  assert.equal(changed(edited, original, ["disc.radius"]), true);
  assert.equal(changed(edited, original, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]), false, "its colour was not touched");
  assert.equal(changed(withProperty(original, "disc.fill.h", { rest: 20 }), original, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]), true, "a colour is changed by any channel");
});

test("the filters and the search", () => {
  const lane = { label: "size", component: "disc", moving: true, changed: false };
  assert.equal(shows(lane, "all", ""), true);
  assert.equal(shows(lane, "moving", ""), true);
  assert.equal(shows(lane, "changed", ""), false);
  assert.equal(shows(lane, "all", "siz"), true);
  assert.equal(shows(lane, "all", "disc"), true, "a component's name finds its lanes");
  assert.equal(shows(lane, "all", "colour"), false);
});

test("a folded section says what it holds in one line", () => {
  assert.equal(placeLine({ x: 0, y: -12.5, angle: 0, scale: 1 }), "x 0 · y −12.5 · 0° · ×1");
  assert.equal(placeLine({ x: 3, y: 4 }), "x 3 · y 4");
  assert.equal(sectionLine([{ label: "size", value: 80.04 }, { label: "colour" }]), "size 80 · colour");
  assert.equal(sectionLine([{ label: "a", value: 1 }, { label: "b", value: 2 }, { label: "c", value: 3 }, { label: "d", value: 4 }]), "a 1 · b 2 · c 3 +1");
  assert.equal(brief(0.6), "0.6");
  assert.equal(brief(123.4), "123");
});

test("a trace keeps the last samples, framed by their own low and high but never narrower than asked", () => {
  const trace = new Trace(4);
  for (const v of [1, 2, 3, 4, 5]) trace.push(v);
  assert.deepEqual(trace.values(), [2, 3, 4, 5], "the oldest dropped");
  assert.deepEqual(trace.heights(0), [0, 1 / 3, 2 / 3, 1]);
  const still = new Trace(3);
  for (const v of [10, 10, 10]) still.push(v);
  assert.deepEqual(still.heights(2), [0.5, 0.5, 0.5], "a still value lies in the middle");
});
