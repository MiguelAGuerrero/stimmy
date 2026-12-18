// The device chain: the circle's presets as devices, and edits as paths.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { instantiate } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { deviceChain, setAt } from "../web/ui/devices.ts";

const chain = deviceChain("circle", CIRCLE, ["breathing"], LIBRARY);
const find = (id: string) => chain.frames.flatMap((f) => f.devices).find((d) => d.id === id)!;

test("frames: the entity's own, then each rack it offers, assigned or not", () => {
  assert.deepEqual(chain.frames.map((f) => [f.name, f.from, f.assigned]), [["circle", "own", true], ["breathing", "library", true], ["excitement", "rack", false]]);
});

test("each device has its kind, what it is, what it reads, and its settings", () => {
  const pulse = find("pulse");
  assert.equal(pulse.kind, "response");
  assert.equal(pulse.what, "adsr");
  assert.deepEqual(pulse.reads, ["hitGate"]);
  assert.deepEqual(pulse.settings.map((s) => s.label), ["attack.duration", "decay.duration", "sustain", "release.duration"]);
  assert.equal(find("hitGate").kind, "detector");
  assert.deepEqual(find("hitGate").reads, ["hit"]);
  assert.equal(find("hits").kind, "primitive");
  const mood = find("mood");
  assert.equal(mood.kind, "state machine");
  assert.deepEqual(mood.states, ["calm", "excited", "settle"]);
  assert.ok(mood.reads.includes("mood.detected") && mood.reads.includes("mood.swing"));
  assert.ok(mood.settings.some((s) => s.label === "excited.depth" && s.value === 60));
});

test("outputs carry their amounts, and devices list who reads them", () => {
  assert.deepEqual(find("pulse").outputs.map((o) => [o.to, o.amount]), [["radius", 28], ["glow", 0.4]]);
  assert.ok(find("pulse").feeds.includes("burst"));
  const breath = find("breath");
  assert.equal(breath.kind, "generator");
  assert.deepEqual(breath.outputs.map((o) => [o.to, o.amount]), [["radius", 6.4], ["glow", 0.12]]);
  assert.deepEqual(breath.settings.map((s) => [s.label, s.value]), [["period", 4.5]]);
  assert.deepEqual(chain.inputs.find((i) => i.input === "hit")!.feeds, ["hitGate"]);
  assert.deepEqual(chain.inputs.find((i) => i.input === "expression")!.outputs.map((o) => o.amount), [40, 1]);
});

test("every path sets that number; an edit that makes no sense is refused when it is built", () => {
  let refused = 0;
  for (const device of chain.frames.flatMap((f) => f.devices)) {
    for (const item of [...device.settings, ...device.outputs]) {
      const value = "value" in item ? item.value : item.amount;
      const edited = setAt(CIRCLE, item.path, value + 1);
      assert.notDeepEqual(edited, CIRCLE, item.path.join("."));
      try {
        instantiate(edited, ["breathing", "excitement"], LIBRARY);
      } catch (error) {
        assert.ok(error instanceof Error);
        refused++;
      }
    }
  }
  // Only the count the flurry asks of the hits' history: 5 of a history of 4.
  assert.equal(refused, 1);
  const slower = setAt(CIRCLE, find("breath").settings[0]!.path, 6);
  assert.equal((slower.racks!.breathing as unknown as { period: number }).period, 6);
  assert.equal(CIRCLE.racks.breathing.period, 4.5, "the original is untouched");
});
