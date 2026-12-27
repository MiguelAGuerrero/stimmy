// What plays a motion's inputs, chosen where it is linked (web/ui/link-rows.ts): which are played, by what, and the edit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type BehaviourUse, type SceneDefinition } from "../src/scene/index.ts";
import { canPlay, MOTIONS, playedOnly, playPorts, useOf } from "../web/ui/links.ts";

const drives: BehaviourUse = { behaviour: "drives", on: "disc", in: { by: "note", tap: "hit" }, moves: [{ to: "disc.radius", from: "speed", scale: 10 }] };

test("the inputs to choose are those something plays: both of a drive's, none of a breath's nor of what follows the finger", () => {
  assert.deepEqual(playPorts("drives"), ["by", "tap"]);
  assert.deepEqual(playPorts("pulse"), ["beat"]);
  assert.deepEqual(playPorts("swell"), ["hold"]);
  assert.deepEqual(playPorts("tremble"), ["by"]);
  assert.deepEqual(playPorts("spins"), ["speed"]);
  assert.deepEqual(playPorts("breathes"), []);
  assert.deepEqual(playPorts("followsFinger"), []);
});

test("a beat is struck by a beat or a hold; what lasts is played by all but a beat", () => {
  assert.deepEqual((["moment", "span", "level", "direction"] as const).map((shape) => [canPlay("moment", shape), canPlay("level", shape)]), [[true, false], [true, true], [false, true], [false, true]]);
});

test("one input is played by something else and the other stays; by nothing, it is left out or still", () => {
  assert.deepEqual(playedOnly(drives, "by", "drag").in, { by: "drag", tap: "hit" });
  assert.deepEqual(playedOnly(drives, "tap", undefined).in, { by: "note" });
  assert.deepEqual(playedOnly({ ...drives, adds: { by: [{ from: "breathes.amount", amount: 2 }], push: [{ from: "mod", amount: 1 }] } }, "by", "drag").adds, { push: [{ from: "mod", amount: 1 }] });
  assert.deepEqual(playedOnly({ behaviour: "swell", on: "disc", in: { hold: "note" }, moves: [] }, "hold", undefined).in, { hold: 0 });
  assert.deepEqual(playedOnly({ behaviour: "tremble", on: "disc", in: { by: "note" }, moves: [] }, "by", undefined).in, { by: 1 }, "it trembles by itself");
});

test("a drive with its tap taken away is pushed by a hold and not by a tap", () => {
  const speed = (use: BehaviourUse, input: string) => {
    const scene: SceneDefinition = { inputs: { note: { shape: "span" }, hit: { shape: "moment" } }, entities: { e: { definition: { properties: {}, components: { disc: { kind: "disc" } }, exposes: { properties: [], events: {} }, nodes: {}, links: [], racks: { drive: use } }, racks: ["drive"], position: { x: 0, y: 0 } } } };
    const made = createScene(scene, LIBRARY);
    for (let i = 0; i < 60; i++) stepScene(made, i < 20 ? [{ input, value: 1 }] : [], 1 / 120);
    return made.entities.e!.state.nodes["drive.speed"]!.output;
  };
  assert.ok(speed(drives, "hit") > 0.01);
  assert.equal(speed(playedOnly(drives, "tap", undefined), "hit"), 0);
  assert.ok(speed(playedOnly(drives, "tap", undefined), "note") > 0);
});

test("every motion that is played can have each input played by what can play it", () => {
  for (const motion of MOTIONS) {
    const use = useOf({ kind: "motion", motion }, { moment: "hit", span: "note" });
    if (use === undefined) continue;
    for (const port of playPorts(motion)) assert.equal(playedOnly({ ...use, on: "disc", moves: [] }, port, "drag").in?.[port], "drag", `${motion} ${port}`);
  }
});
