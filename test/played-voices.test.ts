// A voice played by touch on a stand-in for Web Audio: every touch is heard, however long its sound and however many came before.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlayedVoices, type VoiceNow, type VoiceSound } from "../web/audio/played.ts";
import { TOUCHUPS, type Blend } from "../web/sources/blend.ts";
import { BEHAVIOURS, type Touch } from "../web/sources/voice.ts";

class Param { value = 1; changes = 0; goes?: number; setValueAtTime() {} linearRampToValueAtTime() {} setTargetAtTime(to: number) { this.changes++; this.goes = to; } }
class Node { context?: unknown; connect<T>(next: T): T { return next; } disconnect() {} addEventListener() {} start() {} }
class Source extends Node {
  playbackRate = new Param();
  detune = new Param();
  buffer: unknown;
  at = 0;
  ends = Infinity;
  override start(at = 0) { this.at = at; }
  stop(at: number) { this.ends = at; }
}
class Context {
  state = "running";
  currentTime = 0;
  sampleRate = 100;
  destination = new Node();
  sources: Source[] = [];
  params: Param[] = [];
  param() { const it = new Param(); this.params.push(it); return it; }
  createGain() { return Object.assign(new Node(), { context: this, gain: this.param() }); }
  createOscillator() { return Object.assign(new Node(), { frequency: this.param(), stop() {} }); }
  createBiquadFilter() { return Object.assign(new Node(), { type: "", frequency: this.param(), Q: this.param(), gain: this.param() }); }
  createConvolver() { return Object.assign(new Node(), { buffer: undefined }); }
  createDelay() { return Object.assign(new Node(), { delayTime: this.param() }); }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
  createAnalyser() { return Object.assign(new Node(), { fftSize: 0, getFloatTimeDomainData: (into: Float32Array) => void into.fill(0.1) }); }
  createDynamicsCompressor() { return Object.assign(new Node(), { threshold: this.param(), knee: this.param(), ratio: this.param(), attack: this.param(), release: this.param() }); }
  createBufferSource() { const it = new Source(); this.sources.push(it); return it; }
  /** How many sound now. */
  get sounding() { return this.sources.filter((it) => it.at <= this.currentTime && it.ends > this.currentTime).length; }
}
/** A sound half a minute long that starts at once, as an imported one may. */
const LONG: VoiceSound = {
  buffer: { duration: 30, length: 3000, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(3000).fill(0.5) } as unknown as AudioBuffer,
  part: { start: 0, end: 30 }, parts: [{ id: "attack", role: "attack", start: 0, end: 1 }, { id: "release", role: "release", start: 1, end: 30 }], gain: 1,
};
const TOUCH: Touch = { strength: 1, across: 0, up: 0, speed: 0 };
const DOWN = new Map([["finger", TOUCH]]);
const UP = new Map<string, Touch>();
const settled = () => new Promise((done) => setTimeout(done, 0));

function voice(behaviour: string, load: () => Promise<VoiceSound>, blend?: Blend) {
  const ctx = new Context();
  const record = {};
  const played = createPlayedVoices(() => ctx as unknown as AudioContext, () => ({ key: record, load }), () => 0.5);
  const now: VoiceNow = { key: "v", play: { sound: "long", ...BEHAVIOURS[behaviour]!, ...(blend === undefined ? {} : { blend }) }, own: { level: 1 }, rests: false };
  const step = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.02) {
      ctx.currentTime += 0.02;
      played.sync([now]);
      played.touch("v", held ? DOWN : UP);
      played.given("v");
    }
  };
  let held = false;
  const touch = (on: boolean) => played.touch("v", (held = on) ? DOWN : UP);
  return { ctx, played, touch, step, end: () => played.sync([]) };
}

for (const behaviour of ["Pluck", "Echo", "Arp"]) for (const [name, blend] of [["as it is", undefined], ...Object.entries(TOUCHUPS)] as const) {
  test(`${behaviour}, ${name}, on a long sound, touched a hundred times: each is heard, and what is cut off is stopped`, async () => {
    const it = voice(behaviour, () => Promise.resolve(LONG), blend);
    it.step(0.02);
    await settled();
    for (let k = 0; k < 100; k++) {
      const before = it.ctx.sources.length;
      it.touch(true);
      assert.ok(it.ctx.sources.length > before, `touch ${k + 1} sounds`);
      it.step(0.06);
      it.touch(false);
      it.step(0.12);
      assert.ok(it.ctx.sounding <= 42, `${it.ctx.sounding} at once after ${k + 1}`);
    }
    it.end();
    it.ctx.currentTime += 0.2;
    assert.equal(it.ctx.sounding, 0, "a voice taken away leaves nothing playing");
  });
}

test("a voice's settings are given to the audio only as they change", async () => {
  const it = voice("Pluck", () => Promise.resolve(LONG));
  it.step(0.02);
  await settled();
  it.touch(true);
  it.step(4);
  assert.ok(Math.max(...it.ctx.params.map((param) => param.changes)) <= 1);
  it.end();
});

test("a tap while its sound is still being read is heard once it is, and a sound that could not be read is tried again", async (t) => {
  let give: (sound: VoiceSound) => void = () => {};
  const it = voice("Pluck", () => new Promise((done) => (give = done)));
  it.step(0.02);
  it.touch(true);
  it.step(0.04);
  it.touch(false);
  assert.equal(it.ctx.sources.length, 0);
  give(LONG);
  await settled();
  await new Promise((done) => setTimeout(done, 40));
  assert.equal(it.ctx.sources.length, 1);
  it.end();

  let page = 0;
  t.mock.method(performance, "now", () => page);
  let tries = 0;
  const other = voice("Pluck", () => (++tries === 1 ? Promise.reject(new Error("the device's storage was busy")) : Promise.resolve(LONG)));
  other.step(0.02);
  await settled();
  other.step(0.1);
  assert.equal(tries, 1);
  page = 3000;
  other.step(0.02);
  await settled();
  assert.equal(tries, 2);
  other.touch(true);
  assert.equal(other.ctx.sources.length, 1);
  other.end();
});

test("a part heard by itself sounds that part once, and a touch takes over from it", async () => {
  const it = voice("Pluck", () => Promise.resolve(LONG));
  it.step(0.02);
  await settled();
  it.played.hear("v", LONG.parts![1]!);
  assert.equal(it.ctx.sources.length, 1);
  const [step] = it.played.trace("v").steps;
  assert.deepEqual([step!.slot, step!.from], ["part", 1]);
  it.touch(true);
  it.step(0.1);
  assert.ok(it.ctx.sources[0]!.ends <= it.ctx.currentTime, "it is stopped");
  assert.equal(it.ctx.sources.length, 2);
  it.end();
});

test("the tap that lets a phone sound is heard as it lifts, and one held still is played afresh", async (t) => {
  let page = 0;
  t.mock.method(performance, "now", () => page);
  for (const [lifts, after, sounds] of [[true, 100, true], [false, 100, true], [true, 3000, false]] as const) {
    page = 0;
    const it = voice("Pluck", () => Promise.resolve(LONG));
    it.ctx.state = "suspended";
    it.step(0.02);
    await settled();
    it.played.touch("v", DOWN);
    assert.equal(it.ctx.sources.length, 0, "not allowed yet");
    page = after;
    // The lift starts the audio before the step that tells of it.
    it.ctx.state = "running";
    it.played.given("v");
    it.played.touch("v", lifts ? UP : DOWN);
    await new Promise((done) => setTimeout(done, 40));
    assert.equal(it.ctx.sources.length > 0, sounds, `lifts ${lifts}, after ${after} ms`);
    it.end();
  }
});

test("hushed, all of it goes on unheard, and is heard again after", async () => {
  const it = voice("Pluck", () => Promise.resolve(LONG));
  it.step(0.02);
  await settled();
  it.touch(true);
  it.step(0.1);
  /** The gain as loud as its level, once it has been told to go anywhere. */
  const silenced = () => it.ctx.params.some((param) => param.value > 0 && param.goes === 0);
  assert.equal(silenced(), false);
  const before = it.ctx.sources.length;
  it.played.hush(true);
  it.step(0.1);
  assert.equal(silenced(), true);
  it.touch(false);
  it.touch(true);
  assert.ok(it.ctx.sources.length > before);
  it.played.hush(false);
  it.step(0.1);
  assert.equal(silenced(), false);
  it.end();
});
