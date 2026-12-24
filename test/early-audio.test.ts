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
  voices.hush(true);
  assert.equal(strike(), 0);
  voices.hush(false);
  const before = oscillators;
  voices.sync(scene);
  assert.equal(oscillators, before);
  assert.ok(strike() > 0);
});

test("a scene is known to have a voice, or none", () => {
  assert.ok(sounds(SCENES.lotus!.scene) && sounds(SCENES.mandala!.scene));
  assert.ok(!sounds(SCENES.circle!.scene) && !sounds(undefined));
});
