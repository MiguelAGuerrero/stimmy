import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, SOUND_GROUPS, soundNumber, soundOfNumber, SOUNDS } from "../src/library/index.ts";
import { HELD, isPlain, PHASES, RATE, timbreOf, timbreSoon, withLoop } from "../web/audio/timbres.ts";
import { groundOf, ROOT, toneHeld, toneSamples } from "../web/audio/played.ts";
import { partsFrom } from "../web/sources/parts.ts";
import { BEHAVIOURS, UNBENT, voiceStep, type Ground } from "../web/sources/voice.ts";
import { createMeasures, pitched } from "../web/sources/blended.ts";
import { loudnessOf, peakOf } from "../web/sources/loudness.ts";

const made = SOUNDS.filter((sound) => !isPlain(sound)) as Parameters<typeof timbreOf>[0][];

test("every sound a voice has of its own is in one group, and is named by its number, the first five as they were", () => {
  assert.deepEqual(Object.values(SOUND_GROUPS).flat().sort(), [...SOUNDS].sort());
  assert.deepEqual(SOUNDS.slice(0, 5), ["sine", "triangle", "square", "sawtooth", "noise"]);
  for (const sound of SOUNDS) assert.equal(soundOfNumber(soundNumber(sound)), sound);
  assert.equal(soundOfNumber(undefined), "triangle");
  assert.equal(soundOfNumber(999), SOUNDS.at(-1));
  assert.equal(COMPONENTS.voice!.properties.wave!.range!.max, SOUNDS.length - 1);
});

/** The largest step from one sample to the next, and the one from its end to its start. */
function seam(held: Float32Array): { readonly most: number; readonly turn: number } {
  let most = 0;
  for (let i = 1; i < held.length; i++) most = Math.max(most, Math.abs(held[i]! - held[i - 1]!));
  return { most, turn: Math.abs(held[0]! - held.at(-1)!) };
}

test("each is as loud as the rest, never clips, is the same every time, and held has no seam", () => {
  for (const sound of made) {
    const { struck, held, whole, loop } = timbreOf(sound);
    assert.ok([struck, held, whole].every((it) => it.every(Number.isFinite)), sound);
    assert.ok(peakOf([struck, held]) <= 0.951, sound);
    const [hit, on] = [loudnessOf([struck.subarray(0, RATE / 2)], RATE), loudnessOf([held], RATE)];
    assert.ok(hit > -22 && hit < -15, `${sound} struck: ${hit}`);
    assert.ok(on > -23 && on < -16, `${sound} held: ${on}`);
    const { most, turn } = seam(held);
    assert.ok(turn <= most, `${sound}: ${turn} at its turn, ${most} at most`);
    assert.ok(loop.start > PHASES.end);
    assert.equal(whole[Math.round(loop.start * RATE)], held[0]);
    assert.equal(whole[Math.round((loop.start + loop.long) * RATE)], held[0]);
  }
  for (const wave of ["sine", "triangle", "square", "sawtooth", "noise"] as const) {
    const held = toneHeld(wave);
    const { most, turn } = seam(held);
    assert.ok(turn <= most, wave);
    assert.ok(Math.abs(loudnessOf([held], RATE) - HELD) < 2, wave);
  }
});

test("the notes are at the note a voice starts with, or an octave of it", () => {
  for (const sound of ["hum", "choir", "strings", "organ", "flute", "kalimba", "marimba", "harp", "keys"] as const) {
    const heard = pitched(timbreOf(sound).struck.subarray(RATE / 10, RATE / 2), RATE);
    assert.ok(heard !== undefined, sound);
    const off = ((heard.note % 12) + 18) % 12 - 6;
    assert.ok(Math.abs(off) < 0.35, `${sound}: ${heard.note} semitones from A3`);
  }
  assert.equal(ROOT, 57);
});

const groundFor = (sound: (typeof made)[number]): Ground => {
  const { whole, loop } = timbreOf(sound);
  return { ...groundOf([whole], RATE, { start: 0, end: PHASES.end }, partsFrom(PHASES, { start: 0, end: PHASES.end })), loop };
};

test("sustained, a voice goes round the held sound, on from where it was, at any pitch", () => {
  const ground = groundFor("choir");
  const { start, long } = ground.loop!;
  for (const pitch of [-24, 0, 7, 24, 40]) {
    let read = 0;
    for (let i = 0; i < 200; i++) {
      const step = voiceStep("hold", BEHAVIOURS.Sustain!.slots.hold!, i, 0, UNBENT, { ...UNBENT, pitch }, ground, 0.5, read);
      assert.ok(Math.abs(step.from - start - (read % long)) < 1e-9);
      assert.ok(step.from + step.lasts * step.rate <= ground.end + 1e-6, "never past its end");
      assert.ok(Math.abs(step.lasts - 2 * step.gap) < 1e-9, "each fades out as the next comes in");
      read += step.gap * step.rate;
    }
  }
  // Without a loop, as before: round its tail.
  const { loop: _none, ...plain } = ground;
  assert.ok(voiceStep("hold", BEHAVIOURS.Sustain!.slots.hold!, 0, 0, UNBENT, UNBENT, plain, 0.5).from < PHASES.end);
});

test("held, a plain wave is as loud all the way through", () => {
  const { whole, loop } = withLoop(toneSamples("triangle"), toneHeld("triangle"));
  const ground = { ...groundOf([whole], RATE, { start: 0, end: PHASES.end }, partsFrom(PHASES, { start: 0, end: PHASES.end })), loop };
  const env = createMeasures({ channel: whole, rate: RATE, ground, gain: 1, period: 0.5 })("hold", BEHAVIOURS.Sustain!)!.env.slice(5, 75);
  const ripple = 20 * Math.log10(Math.max(...env) / Math.min(...env));
  assert.ok(ripple < 1, `${ripple} dB`);
});

test("a sound not yet made is made soon, and whoever asked is told", async () => {
  // A copy of its own, which has made nothing.
  const fresh = "../web/audio/timbres.ts?fresh";
  const { timbreSoon: soon } = (await import(fresh)) as { timbreSoon: typeof timbreSoon };
  let told = 0;
  assert.equal(soon("wood", () => told++), undefined);
  assert.equal(soon("wood", () => told++), undefined);
  await new Promise((done) => setTimeout(done, 400));
  assert.equal(told, 2);
  assert.ok(soon("wood") !== undefined);
});
