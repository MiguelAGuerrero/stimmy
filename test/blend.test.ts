// How a voice's moments meet: measured as they are played, brought together, and handed over one to the next.
import assert from "node:assert/strict";
import { test } from "node:test";
import { groundOf } from "../web/audio/played.ts";
import { windUpSamples } from "../web/audio/example.ts";
import { checkBlend, FIRST_TOUCHUP, TOUCHUPS, touchupOf, UNBLENDED } from "../web/sources/blend.ts";
import { createMeasures, dressed, enters, isHit, JUMP, jumpsIn, pitchOf, remixes, trusted, whole } from "../web/sources/blended.ts";
import { flatness } from "../web/sources/hits.ts";
import { BEHAVIOURS, checkPlay, createPerformer, UNBENT, voiceStep, type Hush, type Play, type VoiceStep } from "../web/sources/voice.ts";

const RATE = 22050;
const channel = windUpSamples(RATE);
const long = channel.length / RATE;
const ground = groundOf([channel], RATE, { start: 0, end: long });
const measures = createMeasures({ channel, rate: RATE, ground, gain: 1, period: 0.5 });
const far = (play: Play, tap = false) => Math.max(...whole(play, play.blend, measures, tap).joins.map(({ jump }) => Math.abs(jump)));

test("a blend is read from a scene made safe, and known by its name until it is changed", () => {
  assert.equal(checkBlend(undefined), undefined);
  assert.deepEqual(checkBlend({ match: 7, fade: "x", joins: { hold: 0.4, rest: 1, what: 2 } }), { ...UNBLENDED, match: 1, joins: { hold: 0.4 } });
  assert.equal(touchupOf(FIRST_TOUCHUP), "Smooth");
  assert.equal(touchupOf({ ...FIRST_TOUCHUP, joins: { go: 0.5 } }), undefined);
  assert.equal(checkPlay({ ...BEHAVIOURS.Arp })!.blend, undefined, "a voice made before there was any stays as it is");
  assert.deepEqual(checkPlay(JSON.parse(JSON.stringify({ ...BEHAVIOURS.Arp, blend: TOUCHUPS.Melt })))!.blend, TOUCHUPS.Melt);
});

test("a touch-up closes the jumps between a voice's moments", () => {
  const plain = BEHAVIOURS.Arp!;
  assert.ok(far(plain) >= JUMP, `${far(plain)} dB as it is`);
  for (const [name, blend] of Object.entries(TOUCHUPS)) {
    assert.ok(far({ ...plain, blend }) < JUMP, `${name}: ${far({ ...plain, blend })} dB`);
    assert.equal(jumpsIn(whole(plain, blend, measures)), 0);
  }
});

test("no gain takes a moment past full scale, and none is given where there is no blend", () => {
  for (const [name, play] of Object.entries(BEHAVIOURS)) {
    const by = dressed(play, TOUCHUPS.Even, measures);
    for (const slot of ["rest", "touch", "hold", "go"] as const) {
      const it = measures(slot, play);
      if (it !== undefined && by[slot].gain > 0) assert.ok(it.peak + by[slot].gain <= -0.99, `${name}, ${slot}`);
    }
    assert.ok(Object.values(dressed(play, undefined, measures)).every(({ gain, pitch, shelf }) => gain === 0 && pitch === 0 && shelf === 0));
  }
});

test("a pitch is heard where there is one", () => {
  const tone = (hz: number) => Float32Array.from({ length: RATE / 2 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE));
  assert.ok(Math.abs(pitchOf(tone(220), RATE)!) < 0.2);
  assert.ok(Math.abs(pitchOf(tone(247), RATE)! - 2) < 0.2);
  let seed = 1;
  assert.equal(pitchOf(Float32Array.from({ length: RATE / 2 }, () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1), RATE), undefined);
});

/** Everything a touch of `lasts` seconds plays, and what gives way. */
function played(play: Play, lasts: number, until = 2.5) {
  const performer = createPerformer({ play: () => play, ground: () => ground, period: () => 0.5, own: () => UNBENT });
  const [steps, hushes]: [VoiceStep[], (Hush & { at: number })[]] = [[], []];
  performer.down(0, { strength: 1, across: 0, up: 0, speed: 0 });
  let down = true;
  for (let t = 0; t < until; t += 0.015) {
    if (down && t >= lasts) {
      down = false;
      performer.lift(t);
    }
    const made = performer.pump(t, 0.05);
    steps.push(...made.steps);
    hushes.push(...made.hush.map((it) => ({ ...it, at: t })));
  }
  return { steps, hushes, busy: performer.busy };
}

test("a hit that outlasts its touch goes under what is held, or out; without a blend it is cut as before", () => {
  const under = (play: Play) => played(play, 0.5).hushes.filter(({ slot }) => slot === "touch").slice(0, 1);
  assert.deepEqual(under(BEHAVIOURS.Arp!).map(({ over, under }) => [over, under]), [[0.05, undefined]]);
  assert.deepEqual(under({ ...BEHAVIOURS.Arp!, blend: TOUCHUPS.Smooth }).map(({ over, under }) => [over, under]), [[0.3, 0.4]]);
  assert.deepEqual(under({ ...BEHAVIOURS.Arp!, blend: { ...TOUCHUPS.Smooth, over: 0 } }).map(({ over, under }) => [over, under]), [[0.3, undefined]]);
});

test("what is held plays on as it fades under what follows, for as long as its fade and no longer", () => {
  const { steps, hushes, busy } = played({ ...BEHAVIOURS.Arp!, blend: TOUCHUPS.Melt }, 1);
  const left = steps.filter((step) => step.leaving);
  assert.ok(left.length >= 2 && left.every(({ slot, at }) => slot === "hold" && at >= 1 && at < 1.75), left.map(({ at }) => at).join());
  assert.ok(hushes.some(({ slot, over, under }) => slot === "hold" && over === 0.7 && under === 0));
  assert.equal(busy, false);
  assert.ok(played(BEHAVIOURS.Arp!, 1).steps.every((step) => step.leaving === undefined));
});

test("remixes are heard in every moment, each held another way, and the same for the same draw", () => {
  const random = () => { let seed = 5; return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; };
  const spots = ["attack", "release", "all"] as const;
  const pool = (hows: string[]) => hows.flatMap((how) => spots.map((spot) => ({ how, spot })));
  const pools = { touch: pool(["Once", "Roll"]), hold: pool(["Arp", "Roll", "Freeze", "Pulse"]), go: pool(["Once", "Echo"]) };
  const draw = () => remixes(BEHAVIOURS.Arp!, pools, measures, random());
  const found = draw();
  assert.ok(found.length >= 3);
  assert.equal(new Set(found.map(({ hold }) => hold!.how)).size, found.length);
  assert.deepEqual(draw(), found);
});

test("a moment that plays the hit is a hit, a tail cut from the ringing is not, and a hit comes in whole", () => {
  const arp = BEHAVIOURS.Arp!;
  assert.ok(isHit(measures("touch", arp)!), "the hit");
  assert.ok(!isHit(measures("go", arp)!), "its tail starts at once, and begins nothing");
  assert.ok(!isHit(measures("hold", BEHAVIOURS.Freeze!)!), "a frozen stretch");
  assert.equal(enters("go", -20, -6, true), 0);
  assert.ok(enters("go", -20, -6) < 0, "what is no hit still comes in under what it meets");
});

test("a pitch is matched only as far as it is sure, and noise not at all", () => {
  const rate = 22050;
  const tone = Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 220 * i) / rate));
  let seed = 3;
  const hiss = Float32Array.from({ length: rate }, () => 0.5 * ((seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1));
  assert.ok(flatness(tone, rate) < 0.05);
  assert.ok(flatness(hiss, rate) > 0.3);
  const it = measures("hold", BEHAVIOURS.Freeze!)!;
  assert.equal(trusted({ ...it, note: 0, sure: 1, noisy: 0 }), 1);
  assert.equal(trusted({ ...it, note: 0, sure: 0.75, noisy: 0 }), 0);
  assert.equal(trusted({ ...it, note: 0, sure: 1, noisy: 0.5 }), 0);
  const { note: _none, ...unpitched } = it;
  assert.equal(trusted(unpitched), 0);
});

test("a sustain is one unbroken sound for as long as it is held, and grains of a pitched sound are a held tone", () => {
  const rate = 22050;
  const sound = Float32Array.from({ length: rate * 3 }, (_, i) => {
    const t = i / rate;
    return t < 0.2 ? 0.9 * Math.exp(-t * 20) * Math.sin(2 * Math.PI * 330 * t) : 0.5 * Math.exp(-(t - 0.2) * 0.8) * Math.sin(2 * Math.PI * 220 * t);
  });
  const parts = [{ id: "a", role: "attack" as const, start: 0, end: 0.2 }, { id: "r", role: "release" as const, start: 0.2, end: 3 }];
  const held = createMeasures({ channel: sound, rate, ground: groundOf([sound], rate, { start: 0, end: 3 }, parts), gain: 1, period: 0.5 });
  const ripple = (name: string) => {
    const env = held("hold", BEHAVIOURS[name]!)!.env.slice(5, 75);
    return 20 * Math.log10(Math.max(...env) / Math.max(Math.min(...env), 1e-6));
  };
  assert.ok(ripple("Sustain") < 1, `${ripple("Sustain")} dB`);
  assert.ok(ripple("Arp") > 6);
  // Grains of a sound with a pitch are read in step with one another, so they add up: held still, and as the pitch glides.
  assert.ok(ripple("Freeze") < 2, `Freeze ${ripple("Freeze")} dB`);
  assert.ok(ripple("Hum") < 2, `Hum ${ripple("Hum")} dB`);
  let seed = 11;
  const hiss = Float32Array.from({ length: rate * 2 }, () => 0.4 * ((seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1));
  const noisy = groundOf([hiss], rate, { start: 0, end: 2 });
  assert.equal(noisy.cycle?.(1), undefined, "noise has no cycle to keep in step with");
});

test("a tap plays its touch and nothing after it: letting go is heard only after a hold", () => {
  for (const play of [BEHAVIOURS.Arp!, BEHAVIOURS.Echo!, BEHAVIOURS.Sustain!, { ...BEHAVIOURS.Arp!, blend: TOUCHUPS.Smooth }]) {
    const tapped = played(play, 0.08);
    assert.ok(tapped.steps.length > 0 && tapped.steps.every(({ slot }) => slot === "touch"), tapped.steps.map(({ slot }) => slot).join());
    assert.ok(!tapped.hushes.some(({ slot, at }) => slot === "touch" && at > 0.05), "what it struck rings out");
    assert.ok(played(play, 0.4).steps.some(({ slot }) => slot === "go"));
  }
});

test("played higher, a step still lasts until the next: it goes round the later part of its stretch", () => {
  const up = (pitch: number) => voiceStep("hold", BEHAVIOURS.Arp!.slots.hold!, 0, 0, UNBENT, { ...UNBENT, pitch }, ground, 0.5);
  assert.equal(up(0).round, undefined);
  const high = up(24);
  assert.ok(high.lasts >= high.gap, `${high.lasts} of ${high.gap}`);
  assert.ok(high.round !== undefined && high.round[0] >= high.from && high.round[1] > high.round[0]);
});
