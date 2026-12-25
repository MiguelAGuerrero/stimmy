// Audio started by the touch on a scene's card, and the scene's own voices struck before sound is allowed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createScene, stepScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENES } from "../web/scenes/index.ts";
import { sounds } from "../web/scenes/heard.ts";

/** Any node, whatever is asked of it. */
let oscillators = 0;
let made = 0;
const anything = (): any => new Proxy(function () {}, { get: (_, key) => (key === "getChannelData" ? () => new Float32Array(4) : key === Symbol.toPrimitive ? () => 0 : anything()), set: () => true, apply: () => anything() });
class Audio {
  constructor() { made++; }
  state = "running";
  currentTime = 1;
  sampleRate = 100;
  destination = anything();
  addEventListener() {}
  resume() { return Promise.resolve(); }
}
const audio = (): AudioContext => new Proxy(new Audio(), { get: (it, key) => (key in it ? (it as any)[key] : key === "createOscillator" ? () => (oscillators++, anything()) : anything()), set: (it, key, v) => ((it as any)[key] = v, true) }) as unknown as AudioContext;
Object.assign(globalThis, { OscillatorNode: class {}, AudioContext: function () { return audio(); }, document: { addEventListener() {}, hidden: false } });

test("the audio started on the launcher is the player's, and it makes no other", async () => {
  const { startEarly } = await import("../web/audio/early.ts");
  const { createPlayer } = await import("../web/audio/player.ts");
  assert.equal(createPlayer().current(), undefined, "none until a touch");
  startEarly();
  const player = createPlayer();
  assert.ok(player.current() !== undefined);
  player.unlock();
  assert.equal(made, 1);
});

test("a scene's note struck before sound is allowed is heard once it is, unless long past", async (t) => {
  let page = 0;
  t.mock.method(performance, "now", () => page);
  const { createVoices } = await import("../web/audio/voices.ts");
  for (const [after, heard] of [[100, true], [3000, false]] as const) {
    page = 0;
    const scene = createScene(SCENES.hum!.scene, LIBRARY);
    const ctx = audio();
    (ctx as any).state = "suspended";
    const voices = createVoices(() => ctx);
    voices.sync(scene);
    let struck = 0;
    for (let k = 0; k < 6; k++) for (const event of stepScene(scene, [{ input: "hit", value: k < 3 ? 1 : 0 }], 1 / 120).events) struck++, voices.strike(scene, event);
    assert.ok(struck > 0);
    const before = oscillators;
    (ctx as any).state = "running";
    page = after;
    voices.sync(scene);
    assert.equal(oscillators > before, heard, `${after} ms`);
  }
});

test("a scene hushed strikes nothing, then or once it is heard again", async () => {
  const { createVoices } = await import("../web/audio/voices.ts");
  const scene = createScene(SCENES.hum!.scene, LIBRARY);
  const ctx = audio();
  const voices = createVoices(() => ctx);
  voices.sync(scene);
  const strike = () => {
    const before = oscillators;
    voices.strike(scene, { entity: Object.keys(scene.entities).find((name) => scene.entities[name]!.definition.components?.voice !== undefined)!, name: "hit", time: 0, values: {} });
    return oscillators - before;
  };
  voices.loud(0);
  assert.equal(strike(), 0);
  voices.loud(1);
  const before = oscillators;
  voices.sync(scene);
  assert.equal(oscillators, before);
  assert.ok(strike() > 0);
});

test("a scene is known to have a voice, or none", () => {
  assert.ok(sounds(SCENES.lotus!.scene) && sounds(SCENES.mandala!.scene));
  assert.ok(!sounds(SCENES.circle!.scene) && !sounds(undefined));
});

test("what a scene strikes by itself sounds as evenly as its steps are, however its frames fall; what a touch strikes, at once", async (t) => {
  let page = 0;
  t.mock.method(performance, "now", () => page);
  const { createVoices } = await import("../web/audio/voices.ts");
  const scene = createScene(SCENES.hum!.scene, LIBRARY);
  const started: number[] = [];
  const ctx = audio();
  (ctx as any).createOscillator = () => new Proxy(function () {}, { get: (_, key) => (key === "start" ? (at?: number) => at !== undefined && started.push(at) : anything()), set: () => true });
  const voices = createVoices(() => ctx);
  const entity = Object.keys(scene.entities).find((name) => scene.entities[name]!.definition.components?.voice !== undefined)!;
  const event = { entity, name: "hit", time: 0, values: {} };
  /** A frame at `at` ms, the audio telling its time in blocks of 128 samples. */
  const frame = (at: number, does?: () => void) => {
    page = at;
    (ctx as any).currentTime = Math.floor((at / 1000) * 375) / 375;
    does?.();
    voices.sync(scene);
  };
  for (let k = 0; k < 30; k++) frame((k * 1000) / 60);
  started.length = 0;
  // A note every 100 ms, each struck by the first frame to come after it, which are 60 a second and late by turns.
  let next = 600;
  for (let k = 36; k < 160; k++) {
    const at = (k * 1000) / 60 + (k % 3) * 1.5;
    frame(at, () => {
      if (next > at) return;
      voices.strike(scene, event, undefined, next);
      next += 100;
    });
  }
  assert.ok(started.length > 15);
  const gaps = started.slice(1).map((at, i) => at - started[i]!);
  assert.ok(Math.max(...gaps.map((gap) => Math.abs(gap - 0.1))) < 0.001, gaps.join(" "));
  started.length = 0;
  frame(4000, () => voices.strike(scene, event));
  assert.equal(started[0], (ctx as any).currentTime);
});
