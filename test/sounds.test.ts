import { test } from "node:test";
import assert from "node:assert/strict";
import { easedLevels, numberedNames, soundName } from "../web/ui/sounds.ts";

test("repeated names are numbered, and no two labels collide", () => {
  const sounds = [
    { id: "a", name: "knock" },
    { id: "b", name: "knock" },
    { id: "c", name: "knock 2" },
    { id: "d", name: "knock" },
  ];
  const labels = numberedNames(sounds);
  assert.deepEqual([...labels.values()], ["knock", "knock 3", "knock 2", "knock 4"]);
  assert.equal(new Set(labels.values()).size, sounds.length);
});

test("a file's name, without its extension", () => {
  assert.equal(soundName("knock.mp3"), "knock");
  assert.equal(soundName("two.parts.wav"), "two.parts");
  assert.equal(soundName(".mp3"), "sound");
  assert.equal(soundName("plain"), "plain");
});

test("a stopped sound's levels ease back to rest", () => {
  assert.deepEqual(easedLevels({ expression: 0.8, bend: -0.5 }, 0), { expression: 0.8, bend: -0.5 });
  const half = easedLevels({ expression: 0.8, bend: -0.5 }, 0.15)!;
  assert.ok(Math.abs(half.expression! - 0.4) < 1e-9);
  assert.ok(Math.abs(half.bend! + 0.25) < 1e-9);
  assert.equal(easedLevels({ expression: 0.8 }, 0.3), undefined);
  assert.equal(easedLevels({ expression: 0.8 }, 5), undefined);
});
