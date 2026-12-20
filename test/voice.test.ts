import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, stepScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { HUM } from "../web/scenes/hum.ts";
import { heard, MAX_GAIN, voicesOf } from "../web/audio/voices.ts";

const voiceOf = (scene: ReturnType<typeof createScene>): Record<string, number> => {
  const v = scene.entities.circle!.entity;
  const values = scene.entities.circle!.state.values;
  const own: Record<string, number> = {};
  for (const p of v.exposes.properties) if (p.startsWith("voice.")) own[p.slice(6)] = values[p]!;
  return own;
};

test("a voice is a component: heard, reaching nowhere, exposed as properties", () => {
  const scene = createScene(HUM, LIBRARY);
  assert.deepEqual(voicesOf(scene.entities.circle!.definition, scene), ["voice"]);
  const own = voiceOf(scene);
  for (const p of ["level", "note", "bright", "edge", "wobble", "rate", "wave"]) assert.ok(p in own, p);
});

test("what a voice's properties sound like", () => {
  const h = heard({ level: 1, note: 69, bright: 900, edge: 2, wobble: 0.5, rate: 4, wave: 3.4 });
  assert.equal(h.frequency, 440);
  assert.equal(h.gain, MAX_GAIN);
  assert.equal(h.wave, "sawtooth");
  assert.equal(h.wobble, 50);
  assert.equal(heard({ level: 0 }).gain, 0, "silent at rest");
  assert.equal(heard({ level: 9, wave: -3 }).gain, MAX_GAIN, "clamped");
  assert.equal(heard({ level: Number.NaN }).gain, 0);
});

test("one state shapes the sound and the picture: a hold lowers the hum as it shrinks the disc", () => {
  const scene = createScene(HUM, LIBRARY);
  for (let i = 0; i < 120; i++) stepScene(scene, [], 1 / 120);
  const calm: Record<string, number> = { ...voiceOf(scene), radius: scene.entities.circle!.state.values["disc.radius"]! };
  for (let i = 0; i < 360; i++) stepScene(scene, [{ input: "note", value: 1 }], 1 / 120);
  const held: Record<string, number> = { ...voiceOf(scene), radius: scene.entities.circle!.state.values["disc.radius"]! };
  assert.ok(held.radius! < calm.radius!, "the disc shrank");
  assert.ok(held.note! < calm.note!, "the pitch dropped");
  assert.ok(held.wobble! > calm.wobble!, "the pitch wobbles");
});
