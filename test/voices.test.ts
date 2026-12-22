import { test } from "node:test";
import assert from "node:assert/strict";

// A stand-in for Web Audio, enough for the player: nodes that start, stop and end when told.
const started: FakeSource[] = [];
class FakeParam { value = 1; setValueAtTime() {} linearRampToValueAtTime() {} }
class FakeSource {
  buffer: unknown;
  loop = false;
  playbackRate = { value: 1 };
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | null = null;
  stopped = false;
  connect(next: unknown) { return next; }
  start() { started.push(this); }
  stoppedAt?: number;
  stop(at?: number) { this.stopped = true; this.stoppedAt = at; }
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
  /** What each node made connects to, so a test can follow a sound to the speakers. */
  wires = new Map<object, object>();
  node<T extends object>(made: T): T & { connect(next: object): object } {
    const wires = this.wires;
    return Object.assign(made, { connect(next: object) { wires.set(made, next); return next; } });
  }
  createGain() { return this.node({ gain: new FakeParam() }); }
  createDynamicsCompressor() { return this.node({ threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam() }); }
  createBuffer() { return {}; }
  readonly destination = {};
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}
class FakeAudioBuffer {
  readonly length: number; readonly numberOfChannels: number; readonly sampleRate: number; readonly duration: number;
  copied: Float32Array[] = [];
  constructor(o: { length: number; numberOfChannels: number; sampleRate: number }) {
    this.length = o.length; this.numberOfChannels = o.numberOfChannels; this.sampleRate = o.sampleRate; this.duration = o.length / o.sampleRate;
  }
  copyToChannel(data: Float32Array, c: number) { this.copied[c] = data; }
}
Object.assign(globalThis, {
  AudioContext: FakeContext,
  AudioBuffer: FakeAudioBuffer,
  document: { addEventListener() {}, hidden: false },
});

const { createPlayer, VOICES_PER_SOUND, VOICES } = await import("../web/audio/player.ts");
const buffer = {} as AudioBuffer;
const TWO = { start: 0, end: 2 };

test("played with overlap, a sound plays over itself, each voice to its own end", () => {
  const player = createPlayer();
  started.length = 0;
  const ended: number[] = [];
  player.play("a", buffer, TWO, () => ended.push(1), 0, true);
  player.play("a", buffer, TWO, () => ended.push(2), 0, true);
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
  player.play("a", buffer, TWO, () => ended.push("old"));
  player.play("a", buffer, TWO, () => ended.push("new"));
  assert.equal(player.voices("a").length, 1);
  assert.ok(started[0]!.stopped);
  started[0]!.end();
  assert.deepEqual(ended, []);
});

test("the pool: at most VOICES_PER_SOUND of one sound and VOICES in all, the oldest making room", () => {
  const player = createPlayer();
  started.length = 0;
  for (let i = 0; i < VOICES_PER_SOUND + 2; i++) player.play("a", buffer, TWO, () => {}, 0, true);
  assert.equal(player.voices("a").length, VOICES_PER_SOUND);
  assert.ok(started[0]!.stopped && started[1]!.stopped && !started[2]!.stopped, "the two oldest made room");
  for (let i = 0; i < VOICES; i++) player.play(`s${i % 10}`, buffer, TWO, () => {}, 0, true);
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
  const playing = player.play("a", whole, TWO, () => ended.push(1), 0.5, false, true);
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
  const once = player.play("b", { duration: 5 } as AudioBuffer, TWO, () => undefined);
  ctx.currentTime += 9;
  assert.equal(once.loop, false);
  assert.equal(once.position(), 2, "a one-shot stops at its length");
});

test("a voice plays its part of the buffer: from its start, to its end; looping, round a buffer of that part alone", () => {
  const player = createPlayer();
  started.length = 0;
  const ctx = FakeContext.last ?? new FakeContext();
  const samples = new Float32Array(400).map((_, i) => i);
  const buffer = { duration: 4, length: 400, sampleRate: 100, numberOfChannels: 1, getChannelData: () => samples } as unknown as AudioBuffer;
  const once = player.play("a", buffer, { start: 1, end: 3 }, () => undefined, 0);
  assert.equal(once.from, 1, "a start before the part is its start");
  const base = FakeContext.last!.currentTime;
  FakeContext.last!.currentTime = base + 0.5;
  assert.ok(Math.abs(once.position() - 1.5) < 1e-9);
  FakeContext.last!.currentTime = base + 9;
  assert.equal(once.position(), 3, "it stops at the part's end");
  const round = player.play("b", buffer, { start: 1, end: 3 }, () => undefined, 2.5, false, true);
  const node = started.at(-1)!;
  const part = node.buffer as FakeAudioBuffer;
  assert.equal(part.length, 200, "a buffer of the part alone, no loop points");
  assert.equal(part.copied[0]![0], 100, "from the part's first sample");
  FakeContext.last!.currentTime += 1;
  assert.ok(Math.abs(round.position() - 1.5) < 1e-9, "2.5 + 1 s goes round to 1.5");
  assert.ok(Math.abs(round.travelled() - 2.5) < 1e-9, "2.5 s into its part");
  void ctx;
});

test("a voice at half speed moves through its sound half as fast, its source told so", () => {
  const player = createPlayer();
  started.length = 0;
  const slow = player.play("a", { duration: 4 } as AudioBuffer, { start: 0, end: 4 }, () => undefined, 1, false, false, 1, 0.5);
  assert.equal(started.at(-1)!.playbackRate.value, 0.5);
  const t0 = FakeContext.last!.currentTime;
  FakeContext.last!.currentTime = t0 + 2;
  assert.ok(Math.abs(slow.position() - 2) < 1e-9, "2 s at half speed is 1 s of sound");
  assert.equal(slow.rate, 0.5);
});

test("the reverb's impulse: the same every time, wide, dying away to silence", async () => {
  const { impulse } = await import("../web/audio/player.ts");
  const [left, right] = impulse(8000);
  assert.deepEqual(impulse(8000)[0], left);
  assert.notDeepEqual(left, right);
  assert.equal(left!.length, Math.round(8000 * 1.8));
  const energy = (from: number, to: number) => left!.slice(from, to).reduce((sum, v) => sum + v * v, 0);
  assert.ok(energy(100, 2000) > 10 * energy(8000, 9900));
  assert.ok(Math.abs(left!.at(-1)!) < 1e-4);
  assert.equal(left![0], 0);
});

test("every voice reaches the speakers through the master bus: a gain under full scale, then a limiter", async () => {
  const { MASTER_GAIN } = await import("../web/audio/master.ts");
  const player = createPlayer();
  player.play("m", buffer, TWO, () => {}, 0, true);
  const ctx = FakeContext.last!;
  // The limiter is what the speakers hear, and the master gain is what feeds it.
  const limiter = [...ctx.wires.entries()].find(([, next]) => next === ctx.destination)![0] as { ratio: { value: number } };
  assert.ok(limiter.ratio.value >= 10);
  const master = [...ctx.wires.entries()].find(([, next]) => next === limiter)![0] as { gain: { value: number } };
  assert.equal(master.gain.value, MASTER_GAIN);
  assert.equal([...ctx.wires.values()].filter((next) => next === ctx.destination).length, 1, "nothing else goes straight out");
});

test("stopped with a fade, a looping voice fades over that long, then ends; one started after is not touched", () => {
  const player = createPlayer();
  started.length = 0;
  player.play("a", { duration: 2 } as AudioBuffer, TWO, () => {}, 0, true, true);
  player.stop("a", 1.5);
  assert.equal(started[0]!.stoppedAt, 1.5);
  assert.equal(player.playing("a"), undefined);
  player.play("a", buffer, TWO, () => {}, 0, true);
  assert.equal(started[1]!.stopped, false);
});
