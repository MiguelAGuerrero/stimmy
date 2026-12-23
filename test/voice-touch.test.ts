import assert from "node:assert/strict";
import { test } from "node:test";
import { createScene, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { BEHAVIOURS, behaviourOf, bentBy, checkPlay, createPerformer, HOWS, sketch, SKETCHED, UNBENT, voiceStep, type Behaviour, type Ground, type Pulls, type Shaped, type Touch, type VoiceStep } from "../web/sources/voice.ts";
import { groundOf, toneSamples } from "../web/audio/played.ts";
import { targetIn } from "../web/voice-touch.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import { idleIn, playOf, voiceInput, voiceOf, voiceOn, withPlay, withVoice } from "../web/ui/voices.ts";

const GROUND: Ground = { part: { start: 0.1, end: 2 }, phases: { attack: 0.8, release: 1 }, peak: () => 1 };
/** A sound that starts with its attack, as a drum does. */
const DRUM: Ground = { part: { start: 0, end: 0.5 }, phases: { attack: 0, release: 0.08 }, peak: () => 0.1 };
const TOUCH: Touch = { strength: 1, across: 0, up: 0, speed: 0 };
const PULLS: Pulls = { held: 0, across: 0, up: 0, speed: 0, strength: 1 };

/** A performer of `play` run for `seconds`, `act` told each moment. */
function run(play: Behaviour, seconds: number, act: (performer: ReturnType<typeof createPerformer>, t: number) => void, own: Shaped = UNBENT, ground = GROUND): VoiceStep[] {
  const performer = createPerformer({ play: () => play, ground: () => ground, period: () => 0.5, own: () => own });
  const steps: VoiceStep[] = [];
  for (let k = 0; k * 0.01 < seconds; k++) {
    act(performer, k);
    steps.push(...performer.pump(k * 0.01, 0.05).steps);
  }
  return steps;
}

test("every behaviour plays something, all of it within the sound, whatever the sound is", () => {
  for (const [name, play] of Object.entries(BEHAVIOURS)) for (const ground of [GROUND, DRUM]) {
    const steps = sketch(play, ground, 0.5);
    assert.ok(steps.length > 0, name);
    for (const step of steps) {
      assert.ok(Number.isFinite(step.at + step.lasts + step.rate + step.strength + step.gap) && step.lasts > 0 && step.gap > 0, name);
      assert.ok(step.from >= ground.part.start - 1e-9 && step.from + step.lasts * step.rate <= ground.part.end + 0.05, `${name} reads ${step.from} to ${step.from + step.lasts * step.rate}`);
      assert.ok(step.brightness >= 0 && step.brightness <= 1);
    }
  }
});

test("a touch plays its slot at once, a hold a little after, and letting go once", () => {
  const steps = run(BEHAVIOURS.Arp!, 3, (p, k) => {
    if (k === 50) p.down(0.5, TOUCH);
    if (k === 150) p.lift(1.5);
  });
  const of = (slot: string) => steps.filter((step) => step.slot === slot);
  assert.equal(of("touch").length, 1);
  assert.ok(Math.abs(of("touch")[0]!.at - 0.5) < 0.011);
  assert.ok(Math.abs(of("hold")[0]!.at - 0.7) < 0.011);
  assert.ok(of("hold").every((step) => step.at < 1.56));
  assert.equal(of("go").length, 1);
  assert.ok(Math.abs(of("go")[0]!.at - 1.5) < 0.011);
});

test("what is held goes on past its last step for as long as it is held", () => {
  const steps = run(BEHAVIOURS["Wind up"]!, 9, (p, k) => k === 0 && p.down(0, TOUCH));
  assert.ok(steps.length > HOWS.Rise!.block.steps * 2);
  const last = steps.at(-1)!;
  assert.ok(last.at > 8.8);
  // It stays wound: as high as its slope ends.
  assert.equal(last.semitones, 12);
});

test("a beat that lands and lifts in one step is still a touch", () => {
  const steps = run(BEHAVIOURS.Roll!, 2, (p, k) => {
    if (k === 10) p.down(0.1, TOUCH);
    if (k === 11) p.lift(0.11);
  });
  assert.ok(steps.some((step) => step.slot === "hold") && steps.some((step) => step.slot === "go"));
});

test("only a voice that rests plays by itself, and it stops for a touch that is held", () => {
  assert.equal(run(BEHAVIOURS.Heartbeat!, 1, () => {}).length, 0);
  const steps = run(BEHAVIOURS.Heartbeat!, 4, (p, k) => {
    p.resting(true, k * 0.01);
    if (k === 200) p.down(2, TOUCH);
  });
  assert.ok(steps.some((step) => step.slot === "rest" && step.at < 2));
  assert.ok(!steps.some((step) => step.slot === "rest" && step.at > 2.1));
  assert.ok(steps.some((step) => step.slot === "hold"));
});

test("a flick keeps the wheel turning, and dies away", () => {
  const steps = run(BEHAVIOURS.Wheel!, 8, (p, k) => {
    p.resting(true, k * 0.01);
    if (k === 10) p.down(0.1, { ...TOUCH, speed: 1 });
    if (k > 10 && k < 50) p.move({ ...TOUCH, speed: 1 });
    if (k === 50) p.lift(0.5);
  });
  const loud = (from: number, to: number) => Math.max(0, ...steps.filter((step) => step.at >= from && step.at < to).map((step) => step.strength));
  assert.ok(loud(1, 2) > 0.2);
  assert.ok(loud(1, 2) > loud(3, 4));
  assert.ok(loud(7, 8) < 0.02);
});

test("a touch bends what it is linked to: louder as it is held, a scale across, darker for less", () => {
  const { bends } = BEHAVIOURS["Wind up"]!;
  assert.ok(bentBy(bends, { ...PULLS, held: 1 }).loudness > bentBy(bends, PULLS).loudness);
  assert.ok(bentBy(bends, { ...PULLS, up: 1 }).brightness > bentBy(bends, { ...PULLS, up: -1 }).brightness);
  const scale = new Set([0, 3, 5, 7, 10]);
  for (let x = -1; x <= 1; x += 0.05) assert.ok(scale.has(((bentBy(BEHAVIOURS.Pluck!.bends, { ...PULLS, across: x }).pitch % 12) + 12) % 12));
  assert.deepEqual(bentBy({}, PULLS), UNBENT);
});

test("a voice's own properties shape each step: its pitch, place, tempo and length", () => {
  const step = (own: Partial<Shaped>, how = "Roll") => voiceStep("hold", { how, spot: "all" }, 0, 0, UNBENT, { ...UNBENT, ...own }, GROUND, 0.5);
  assert.equal(step({ pitch: 12 }).rate, 2);
  assert.ok(step({ place: 0.5 }).from > step({}).from + 0.5);
  assert.ok(Math.abs(step({ tempo: 2 }).gap - step({}).gap / 2) < 1e-9);
  assert.ok(Math.abs(step({ length: 0.5 }).lasts - step({}).lasts / 2) < 1e-9);
});

test("what a voice plays is read back safely, and as it was", () => {
  const play = { sound: "a", on: "disc", ...BEHAVIOURS.Wheel! };
  assert.deepEqual(checkPlay(JSON.parse(JSON.stringify(play))), play);
  assert.equal(behaviourOf(checkPlay(play)!), "Wheel");
  assert.equal(checkPlay(undefined), undefined);
  assert.deepEqual(checkPlay({ slots: { hold: { how: "constructor", spot: "all" }, go: { how: "Once", spot: "nowhere" } }, bends: { up: [{ to: "pitch", amount: 9 }, { to: "x", amount: 1 }], held: 4 } }),
    { slots: { go: { how: "Once", spot: "hit" } }, bends: { up: [{ to: "pitch", amount: 1 }] } });
});

test("the tone has the parts a sound has", () => {
  for (const wave of ["sine", "triangle", "square", "sawtooth", "noise"] as const) {
    const samples = toneSamples(wave);
    assert.ok(samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.2), wave);
    const ground = groundOf([samples], 44100, { start: 0, end: samples.length / 44100 });
    assert.ok(Math.abs(ground.phases.attack - 0.8) < 0.1, `${wave}: ${ground.phases.attack}`);
  }
});

// ---- As a component -------------------------------------------------------------

const DISC: EntityDefinition = { components: { disc: { kind: "disc" }, ring: { kind: "ring", properties: { x: { rest: 200 } } } }, nodes: {}, properties: {}, links: [], exposes: { properties: [], events: {} } } as unknown as EntityDefinition;
const HEARS = ["hit", "note", "drag"];
const sceneOf = (definition: EntityDefinition, racks: readonly string[]): SceneDefinition => ({ inputs: {}, entities: { a: { definition, racks: [...racks], position: { x: 0, y: 0 } } } }) as unknown as SceneDefinition;

test("a voice added to a shape runs, makes its entity listen, and moves that shape", () => {
  const made = withVoice(DISC, [], "disc", "boom", HEARS);
  assert.equal(voiceOn(made.definition, "disc"), "voice");
  assert.equal(playOf(made.definition, "voice")!.sound, "boom");
  const live = createScene(sceneOf(made.definition, made.racks), LIBRARY).entities.a!;
  for (const input of [...HEARS, voiceInput("voice", "level")]) assert.ok(live.hears.includes(input), input);
  assert.deepEqual(voiceOf(voiceInput("voice 2", "pitch")), { voice: "voice 2", gives: "pitch" });
  const again = withVoice(made.definition, made.racks, "ring", undefined, HEARS);
  assert.equal(again.name, "voice 2");
  assert.equal(voiceOn(again.definition, "ring"), "voice 2");
});

test("taken away it takes its link with it, and goes with the shape it is on", () => {
  const made = withVoice(DISC, [], "disc", undefined, HEARS);
  const without = withoutComponent(made.definition, made.racks, "voice", LIBRARY);
  assert.deepEqual([Object.keys(without.definition.components!), Object.keys(without.definition.racks ?? {}), without.racks], [["disc", "ring"], [], []]);
  const shapeGone = withoutComponent(made.definition, made.racks, "disc", LIBRARY);
  assert.deepEqual([Object.keys(shapeGone.definition.components!), shapeGone.racks], [["ring"], []]);
  createScene(sceneOf(shapeGone.definition, shapeGone.racks), LIBRARY);
});

test("only the properties that do something for a voice as it is are shown", () => {
  const { definition, name } = withVoice(DISC, [], "disc", undefined, HEARS);
  assert.ok(idleIn(definition, name).has("strike") && !idleIn(definition, name).has("wave"));
  assert.ok(idleIn(withPlay(definition, name, { ...playOf(definition, name)!, sound: "boom" }), name).has("wave"));
  assert.equal(idleIn(definition, "disc").size, 0);
});

test("a target is all a shape holds, and a touch is measured from its nearest edge", () => {
  const definition = { ...DISC, components: { group: { kind: "pivot" }, disc: { kind: "disc", parent: "group" }, ring: { kind: "ring" } } } as EntityDefinition;
  const at = (x: number, reach: number) => ({ x, y: 0, reach, scale: 1, angle: 0 });
  const places = { group: at(0, 0), disc: at(-50, 30), ring: at(100, 20) } as unknown as Parameters<typeof targetIn>[2];
  const target = targetIn(definition, "group", places)!;
  assert.deepEqual([target.x, target.reach, target.from(0, 0)], [-50, 30, 20]);
  assert.equal(targetIn(definition, "gone", places), undefined);
});
