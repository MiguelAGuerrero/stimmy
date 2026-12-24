// The simple textures (web/scenes/simple-textures.ts): each moves by itself, answers a tap, a hold and a drag, and stays small enough to make by hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices } from "../web/ui/voices.ts";

const DT = 1 / 120;
const NAMES = ["fur", "lace", "warp"];
/** What `name` looks like after `rest` seconds left alone and `seconds` played by `signals`. */
const after = (name: string, seconds: number, signals: readonly Omit<Signal, "to">[] = [], rest = 1) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const sent = signals.map((signal) => ({ ...signal, to: [name] }));
  for (let k = 0; k < Math.round(rest / DT); k++) stepScene(world, [], DT);
  for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, sent, DT);
  return { ...exposedInto(world, name, {}) } as Record<string, number>;
};
const differs = (a: Record<string, number>, b: Record<string, number>, by: number) => Object.keys(a).filter((key) => !key.startsWith("voice") && Math.abs(a[key]! - b[key]!) > by).length;

for (const name of NAMES) {
  test(`${name}: it moves when left alone, and answers a tap, a hold and a drag`, () => {
    const still = after(name, 1.2);
    assert.ok(Object.values(still).every((value) => typeof value !== "number" || Number.isFinite(value)));
    assert.ok(differs(still, after(name, 3), 1) > 5, "left alone");
    assert.ok(differs(still, after(name, 1.2, [{ input: "hit", value: 1 }]), 1) > 1, "a tap");
    assert.ok(differs(still, after(name, 1.2, [{ input: "note", value: 1 }]), 0.05) > 5, "a hold");
    assert.ok(differs(still, after(name, 1.2, [{ input: "drag", value: 1 }, { input: "dragAcross", value: 1 }, { input: "dragUp", value: 0.5 }]), 5) > 0, "a drag");
  });

  test(`${name}: a voice played by touch, and few numbers to it`, () => {
    const entity = BUILT_IN[name]!.scene.entities[name]!;
    assert.ok(playedVoicesOf(entity.definition).length > 0);
    assert.deepEqual(strayVoices(entity.definition), []);
    for (const root of Object.values(entity.definition.arrangements ?? {})) assert.ok(((root as { steps?: readonly object[] }).steps ?? []).every((step) => "use" in step), "every step is one of the library's");
  });
}
