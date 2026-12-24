// The device chain: the circle's presets as devices, and edits as paths.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, instantiate } from "../src/scene/index.ts";
import { CIRCLE } from "./circle.ts";
import { deviceChain, setAt } from "../web/ui/devices.ts";
import { PELT } from "../web/scenes/textures.ts";

const chain = deviceChain("circle", CIRCLE, ["breathing"], LIBRARY, ["hit", "note"]);
const find = (id: string) => chain.frames.flatMap((f) => f.devices).find((d) => d.id === id)!;

test("frames: the entity's own, then each rack it offers, assigned or not", () => {
  assert.deepEqual(chain.frames.map((f) => [f.name, f.from, f.assigned]), [["circle", "own", true], ["pulse", "library", false], ["squeeze", "library", false], ["rise", "library", false], ["breathing", "library", true], ["redness", "library", false], ["shake", "library", false], ["count", "library", false], ["hug", "library", false], ["excitement", "library", false]]);
});

test("each device has its kind, what it is, what it reads, and its settings", () => {
  // A behaviour is one device: its expression, what drives it, its knobs.
  const redness = find("redness");
  assert.equal(redness.kind, "behaviour");
  assert.equal(redness.what, "tint");
  assert.deepEqual(redness.reads, ["disc.radius"]);
  assert.deepEqual(redness.settings.map((s) => s.label), ["line", "duration"]);
  assert.equal(find("beatGate").kind, "detector");
  assert.deepEqual(find("beatGate").reads, ["hit"]);
  const mood = find("excitement");
  assert.equal(mood.what, "swing");
  assert.deepEqual(mood.reads, ["hit"]);
  assert.ok(mood.settings.some((s) => s.label === "depth" && s.value === 60));
});

test("outputs carry their amounts, and devices list who reads them", () => {
  assert.deepEqual(find("shake").outputs.map((o) => [o.to, o.amount]), [["disc.radius", 4]]);
  assert.deepEqual(find("shake").reads, ["squeeze"]);
  const breath = find("breathing");
  assert.equal(breath.kind, "behaviour");
  assert.deepEqual(breath.outputs.map((o) => [o.to, o.amount]), [["disc.radius", 6.4], ["glow.strength", 0.12]]);
  assert.deepEqual(breath.settings.map((s) => [s.label, s.value]), [["period", 4.5]]);
  assert.deepEqual(chain.inputs.find((i) => i.input === "hit")!.feeds, ["beatGate", "pulse", "count", "excitement"]);
  assert.deepEqual(find("pulse").outputs.map((o) => o.amount), [40, 1, 0.6]);
  assert.deepEqual(find("squeeze").feeds, ["shake"]);
});

test("every path sets that number; an edit that makes no sense is refused when it is built", () => {
  let refused = 0;
  for (const device of chain.frames.flatMap((f) => f.devices)) {
    for (const item of [...device.settings, ...device.outputs]) {
      const value = "value" in item ? item.value : item.amount;
      const edited = setAt(CIRCLE, item.path, value + 1);
      assert.notDeepEqual(edited, CIRCLE, item.path.join("."));
      try {
        instantiate(edited, ["breathing", "redness", "shake", "excitement"], LIBRARY);
      } catch (error) {
        assert.ok(error instanceof Error);
        refused++;
      }
    }
  }
  // Every number the circle's own devices hold can be changed by one.
  assert.equal(refused, 0);
  const slower = setAt(CIRCLE, find("breathing").settings[0]!.path, 6);
  assert.equal((slower.racks!.breathing as unknown as { knobs: { period: number } }).knobs.period, 6);
  assert.equal(CIRCLE.racks.breathing.knobs.period, 4.5, "the original is untouched");
});

test("a field of hundreds of copies is read in well under a second, as its page opens", () => {
  const { definition, racks, hears } = createScene(PELT, LIBRARY).entities.pelt!;
  const from = performance.now();
  const { frames } = deviceChain("pelt", definition, racks, LIBRARY, hears);
  const took = performance.now() - from;
  assert.ok(frames[0]!.devices.length > 10000, `${frames[0]!.devices.length} devices`);
  // About 0.06 s; it took over ten while each node was looked for in what every other reads.
  assert.ok(took < 2000, `${Math.round(took)} ms`);
});
