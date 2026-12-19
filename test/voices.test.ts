import { test } from "node:test";
import assert from "node:assert/strict";

// A stand-in for Web Audio, enough for the player: nodes that start, stop and end when told.
const started: FakeSource[] = [];
class FakeParam { value = 1; setValueAtTime() {} linearRampToValueAtTime() {} }
class FakeSource {
  buffer: unknown;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | null = null;
  stopped = false;
  connect(next: unknown) { return next; }
  start() { started.push(this); }
  stop() { this.stopped = true; }
  /** The sound reached its end by itself. */
  end() { this.onended?.(); }
}
class FakeContext {
  static last: FakeContext | undefined;
  constructor() { FakeContext.last = this; }
  state = "running";
  currentTime = 0;
  sampleRate = 44100;
  addEventListener() {}
  createBufferSource() { return new FakeSource(); }
  createGain() { return { gain: new FakeParam(), connect: (next: unknown) => next }; }
  createBuffer() { return {}; }
  get destination() { return {}; }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}
Object.assign(globalThis, {
  AudioContext: FakeContext,
  document: { addEventListener() {}, hidden: false },
});

const { createPlayer, VOICES_PER_SOUND, VOICES } = await import("../web/audio/player.ts");
const buffer = {} as AudioBuffer;

test("played with overlap, a sound plays over itself, each voice to its own end", () => {
  const player = createPlayer();
  started.length = 0;
  const ended: number[] = [];
  player.play("a", buffer, 2, () => ended.push(1), 0, true);
  player.play("a", buffer, 2, () => ended.push(2), 0, true);
  assert.equal(player.voices("a").length, 2);
  assert.equal(started.filter((s) => s.stopped).length, 0, "neither cut");
  started[0]!.end();
  assert.deepEqual(ended, [1]);
  assert.equal(player.voices("a").length, 1);
  assert.ok(player.playing("a"), "the other plays on");
});

test("played without overlap, it starts again: the old voice fades out and does not tell it ended", () => {
  const player = createPlayer();
  started.length = 0;
  const ended: string[] = [];
  player.play("a", buffer, 2, () => ended.push("old"));
  player.play("a", buffer, 2, () => ended.push("new"));
  assert.equal(player.voices("a").length, 1);
  assert.ok(started[0]!.stopped);
  started[0]!.end();
  assert.deepEqual(ended, []);
});

test("the pool: at most VOICES_PER_SOUND of one sound and VOICES in all, the oldest making room", () => {
  const player = createPlayer();
  started.length = 0;
  for (let i = 0; i < VOICES_PER_SOUND + 2; i++) player.play("a", buffer, 2, () => {}, 0, true);
  assert.equal(player.voices("a").length, VOICES_PER_SOUND);
  assert.ok(started[0]!.stopped && started[1]!.stopped && !started[2]!.stopped, "the two oldest made room");
  for (let i = 0; i < VOICES; i++) player.play(`s${i % 10}`, buffer, 2, () => {}, 0, true);
  const playing = ["a", ...Array.from({ length: 10 }, (_, i) => `s${i}`)].reduce((n, id) => n + player.voices(id).length, 0);
  assert.equal(playing, VOICES);
  player.stop("s1");
  assert.equal(player.voices("s1").length, 0, "stop stops every voice of a sound");
});

test("a looping voice plays round its length without end, its position wrapping and its travel counting on", () => {
  const player = createPlayer();
  started.length = 0;
  const ended: number[] = [];
  const whole = { duration: 2 } as AudioBuffer;
  const playing = player.play("a", whole, 2, () => ended.push(1), 0.5, false, true);
  const node = started.at(-1)!;
  assert.equal(node.loop, true);
  assert.equal(node.buffer, whole);
  assert.deepEqual([node.loopStart, node.loopEnd], [0, 0], "round its whole buffer: no loop points, which iOS Safari played as silence");
  assert.equal(playing.loop, true);
  const ctx = FakeContext.last!;
  ctx.currentTime += 3;
  assert.ok(Math.abs(playing.travelled() - 3.5) < 1e-9);
  assert.ok(Math.abs(playing.position() - 1.5) < 1e-9, "3.5 s in is 1.5 s into the second pass");
  player.stop("a");
  assert.ok(node.stopped);
  assert.deepEqual(ended, [], "stopped, it does not say it ended");
  const once = player.play("b", { duration: 5 } as AudioBuffer, 2, () => undefined);
  ctx.currentTime += 9;
  assert.equal(once.loop, false);
  assert.equal(once.position(), 2, "a one-shot stops at its length");
});
