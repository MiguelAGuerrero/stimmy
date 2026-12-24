import assert from "node:assert/strict";
import { test } from "node:test";
import { createScene, expandRepeats, exposedValues, layout, type BehaviourUse, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { BEHAVIOURS, behaviourOf, bentBy, checkPlay, createPerformer, gestureAt, GESTURES, HOWS, joinedOf, PART_GESTURES, partsPlayed, placeOf, proposed, sketch, SKETCHED, slotAlone, SLOTS, stretchOf, UNBENT, voiceStep, type Behaviour, type Ground, type Pulls, type Shaped, type Touch, type VoiceStep } from "../web/sources/voice.ts";
import { groundOf, laidTogether, toneSamples } from "../web/audio/played.ts";
import { partsFrom, type SoundPart } from "../web/sources/parts.ts";
import { targetIn } from "../web/voice-touch.ts";
import { byItself, pruned, rootFor, takenOffAt, withArrangement, withoutComponent } from "../web/ui/compose.ts";
import { duplicated } from "../web/ui/duplicate.ts";
import { grouped, movedLayer } from "../web/ui/layer-edits.ts";
import { idleIn, playedVoicesOf, playOf, voiceInput, voiceOf, voiceOn, withPlay, withVoice } from "../web/ui/voices.ts";

const GROUND: Ground = { part: { start: 0.1, end: 2 }, end: 2, parts: partsFrom({ attack: 0.8, release: 1 }, { start: 0.1, end: 2 }), peak: () => 1 };
/** A sound that starts with its attack, as a drum does. */
const DRUM: Ground = { part: { start: 0, end: 0.5 }, end: 0.5, parts: partsFrom({ attack: 0, release: 0.08 }, { start: 0, end: 0.5 }), peak: () => 0.1 };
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
      assert.ok(step.from >= ground.part.start - 1e-9 && (step.round === undefined ? step.from + step.lasts * step.rate : step.round[1]) <= ground.part.end + 0.05, `${name} reads ${step.from} to ${step.from + step.lasts * step.rate}`);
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
    assert.ok(Math.abs(ground.parts.find(({ role }) => role === "attack")!.start - 0.8) < 0.1, `${wave}: ${ground.parts.find(({ role }) => role === "attack")!.start}`);
  }
});

// ---- As a component -------------------------------------------------------------

const DISC: EntityDefinition = { components: { disc: { kind: "disc" }, ring: { kind: "ring", properties: { x: { rest: 200 } } } }, nodes: {}, properties: {}, links: [], exposes: { properties: [], events: {} } } as unknown as EntityDefinition;
const HEARS = ["hit", "note", "drag"];
const sceneOf = (definition: EntityDefinition, racks: readonly string[]): SceneDefinition => ({ inputs: {}, entities: { a: { definition, racks: [...racks], position: { x: 0, y: 0 } } } }) as unknown as SceneDefinition;

test("a voice added to a shape runs, makes its entity listen, and moves that shape", () => {
  const made = withVoice(DISC, [], "disc", "boom", HEARS, LIBRARY);
  assert.equal(voiceOn(made.definition, "disc"), "disc voice");
  assert.equal(playOf(made.definition, "disc voice")!.sound, "boom");
  const live = createScene(sceneOf(made.definition, made.racks), LIBRARY).entities.a!;
  for (const input of [...HEARS, voiceInput("disc voice", "level")]) assert.ok(live.hears.includes(input), input);
  assert.deepEqual(voiceOf(voiceInput("voice 2", "pitch")), { voice: "voice 2", gives: "pitch" });
  const again = withVoice(made.definition, made.racks, "ring", undefined, HEARS, LIBRARY);
  assert.equal(again.name, "ring voice");
  assert.equal(voiceOn(again.definition, "ring"), "ring voice");
});

test("taken away it takes its link with it, and goes with the shape it is on", () => {
  const made = withVoice(DISC, [], "disc", undefined, HEARS, LIBRARY);
  const without = withoutComponent(made.definition, made.racks, "disc voice", LIBRARY);
  assert.deepEqual([Object.keys(without.definition.components!), Object.keys(without.definition.racks ?? {}), without.racks], [["disc", "ring"], [], []]);
  const shapeGone = withoutComponent(made.definition, made.racks, "disc", LIBRARY);
  assert.deepEqual([Object.keys(shapeGone.definition.components!), shapeGone.racks], [["ring"], []]);
  createScene(sceneOf(shapeGone.definition, shapeGone.racks), LIBRARY);
});

test("only the properties that do something for a voice as it is are shown", () => {
  const { definition, name } = withVoice(DISC, [], "disc", undefined, HEARS, LIBRARY);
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

// ---- Made, moved and lost with what it is on -------------------------------------

const shapeOf = (name: string) => byItself(rootFor(name, LIBRARY.entries![name]!), LIBRARY);
/** As the page keeps it: what its groups make, made. */
const TWO = expandRepeats({ ...DISC, components: {}, arrangements: { circle: shapeOf("circle"), star: shapeOf("star") }, racks: {} } as unknown as EntityDefinition, LIBRARY);
const voicedTwo = () => {
  const one = withVoice(TWO, [], "circle", "boom", HEARS, LIBRARY);
  return withVoice(one.definition, one.racks, "star", undefined, HEARS, LIBRARY);
};
const ons = (definition: EntityDefinition) => Object.fromEntries(playedVoicesOf(definition).map(({ name, play }) => [name, play.on]));
/** It runs, and each voice's shape is found where it is laid out. */
const runs = (definition: EntityDefinition, racks: readonly string[]) => {
  const live = createScene(sceneOf(definition, racks), LIBRARY).entities.a!;
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  for (const [voice, on] of Object.entries(ons(definition))) assert.ok(on === undefined || targetIn(live.definition, on, places) !== undefined, `${voice} on ${on}`);
};

test("a voice is called by what it is on", () => {
  assert.deepEqual(ons(voicedTwo().definition), { "circle voice": "circle", "star voice": "star" });
});

test("a shape made again has a voice of its own, moved by that one", () => {
  const { definition, racks } = voicedTwo();
  const made = duplicated(definition, racks, { key: "circle" }, LIBRARY)!;
  assert.deepEqual(ons(made.definition), { "circle voice": "circle", "star voice": "star", "circle voice 2": "circle 2" });
  const copy = made.definition.racks!["circle voice moves 2"] as BehaviourUse;
  assert.equal(copy.in!.value, voiceInput("circle voice 2", "level"));
  assert.equal(copy.moves[0]!.to, "circle 2.scale");
  runs(made.definition, made.racks);
});

test("put in a group and taken out again, a shape keeps its voice", () => {
  const { definition, racks } = voicedTwo();
  const inside = grouped(definition, { key: "circle" }, LIBRARY);
  assert.equal(ons(inside.definition)["circle voice"], "group › circle");
  runs(inside.definition, racks);
  // Beside it there, another voice of its own.
  const both = movedLayer(inside.definition, { key: "star" }, { group: "group", inner: [] }, 0, LIBRARY);
  runs(both.definition, racks);
  const twice = duplicated(both.definition, racks, { in: { group: "group", inner: [] }, key: "circle" }, LIBRARY)!;
  assert.equal(ons(twice.definition)["circle voice 2"], "group › circle 2");
  runs(twice.definition, twice.racks);
  const out = movedLayer(both.definition, { in: { group: "group", inner: [] }, key: "circle" }, undefined, 0, LIBRARY);
  assert.equal(ons(out.definition)["circle voice"], "circle");
  runs(out.definition, racks);
});

test("a voice added on a shape in a group moves that shape alone", () => {
  const inside = { definition: expandRepeats(grouped(TWO, { key: "circle" }, LIBRARY).definition, LIBRARY) };
  const made = withVoice(inside.definition, [], "group › circle", undefined, HEARS, LIBRARY);
  assert.equal(made.name, "circle voice");
  assert.deepEqual((made.definition.racks!["circle voice moves"] as BehaviourUse).moves.map(({ to }) => to), ["group › circle (each).scale"]);
  runs(made.definition, made.racks);
  const group = withVoice(inside.definition, [], "group", undefined, HEARS, LIBRARY);
  runs(group.definition, group.racks);
});

test("what a voice is on taken away takes it, and what it moved, however it went", () => {
  const { definition, racks } = voicedTwo();
  const inside = grouped(definition, { key: "circle" }, LIBRARY);
  const root = inside.definition.arrangements!.group!;
  const emptied = pruned(withArrangement(inside.definition, "group", takenOffAt(root, [], "circle")), racks, LIBRARY);
  const group = withoutComponent(inside.definition, racks, "group", LIBRARY);
  const shape = withoutComponent(definition, racks, "circle", LIBRARY);
  for (const left of [emptied, group, shape]) {
    assert.deepEqual(ons(left.definition), { "star voice": "star" });
    assert.deepEqual(Object.keys(left.definition.racks!), ["star voice moves"]);
    assert.deepEqual(left.racks, ["star voice moves"]);
  }
  // Nothing is lost by an edit of anything else.
  assert.equal(pruned(definition, racks, LIBRARY).definition, definition);
});

// ---- Tried without a finger ------------------------------------------------------

test("each part of a behaviour can be heard alone, and a gesture lets go in the end", () => {
  for (const [name, it] of Object.entries(BEHAVIOURS)) for (const slot of SLOTS) {
    const alone = slotAlone(it, slot);
    const steps = sketch(alone, GROUND, 0.5);
    assert.ok(steps.every((step) => step.slot === slot), `${name} ${slot}`);
    assert.equal(steps.length > 0, it.slots[slot] !== undefined, `${name} ${slot}`);
  }
  for (const gesture of [...Object.values(GESTURES), PART_GESTURES.hold]) {
    assert.ok(gestureAt(gesture, 0) !== undefined);
    assert.equal(gestureAt(gesture, gesture.lasts), undefined);
  }
  assert.equal(gestureAt(GESTURES.Across, 0)!.across, -1);
  assert.ok(Math.abs(gestureAt(GESTURES.Across, 0.9)!.across) < 1e-9);
});

test("a part of a touch is proposed every sequence, those that suit it first, on the stretch each is best on", () => {
  for (const slot of SLOTS) assert.deepEqual(proposed(slot).map(({ how }) => how).sort(), Object.keys(HOWS).sort());
  assert.deepEqual(proposed("hold")[0], { how: "Sustain", spot: "release" });
  assert.deepEqual(proposed("go")[0], { how: "Once", spot: "hit" });
  // What it plays stays, whatever is done to it.
  assert.ok(proposed("hold", { how: "Arp", spot: "attack", part: "p1" }).every(({ spot, part }) => spot === "attack" && part === "p1"));
});

/** A spliced sample: its tail first, then a hit, its build-up, and another hit. */
const SPLICED: readonly SoundPart[] = [
  { id: "t", role: "release", start: 0, end: 0.5 },
  { id: "h1", role: "attack", start: 0.6, end: 0.8 },
  { id: "w", role: "windup", start: 0.9, end: 1.5 },
  { id: "h2", role: "attack", start: 1.6, end: 1.8 },
];
const PIECES: Ground = { part: { start: 0, end: 2 }, end: 2, parts: SPLICED, peak: (t) => t / 2 };

test("a slot plays the part picked for it, and the first of its kind once that is gone", () => {
  const from = (slotted: { readonly how: string; readonly spot: "attack" | "hit" | "all"; readonly part?: string }, ground = PIECES) => voiceStep("touch", slotted, 0, 0, UNBENT, UNBENT, ground, 0.5).from;
  assert.equal(from({ how: "Once", spot: "attack" }), 0.6);
  assert.equal(from({ how: "Once", spot: "attack", part: "h2" }), 1.6);
  assert.equal(from({ how: "Once", spot: "attack", part: "h2" }, { ...PIECES, parts: SPLICED.slice(0, 3) }), 0.6);
  // Kept with a scene, and still the behaviour it was: that says only the kind.
  const plays = { slots: { touch: { how: "Once", spot: "hit", part: "h2" } }, bends: BEHAVIOURS.Pluck!.bends };
  assert.deepEqual(checkPlay(plays), plays);
  assert.equal(behaviourOf(checkPlay(plays)!), "Pluck");
});

test("a slot plays a region of the person's own, whatever else is there", () => {
  const ground: Ground = { ...PIECES, parts: [...SPLICED, { id: "mine", role: "region", name: "Breath", start: 0.3, end: 0.9 }] };
  const slotted = { how: "Once", spot: "region", part: "mine" } as const;
  assert.deepEqual(partsPlayed(slotted, ground).map(({ id }) => id), ["mine"]);
  assert.equal(voiceStep("go", slotted, 0, 0, UNBENT, UNBENT, ground, 0.5).from, 0.3);
  const plays = { slots: { go: slotted }, bends: {} };
  assert.deepEqual(checkPlay(plays)?.slots, plays.slots);
});

test("a hit and a tail apart in the sound are read as one, laid together after its end", () => {
  assert.deepEqual(partsPlayed({ spot: "hit" }, PIECES).map(({ id }) => id), ["h1", "t"]);
  assert.deepEqual(partsPlayed({ spot: "all" }, PIECES), []);
  const { start, end } = stretchOf({ spot: "hit" }, PIECES);
  assert.deepEqual([start, +end.toFixed(6)], [2, 2.7]);
  assert.ok(Math.abs(placeOf(PIECES, 2.1) - 0.7) < 1e-9 && Math.abs(placeOf(PIECES, 2.3) - 0.1) < 1e-9 && placeOf(PIECES, 1) === 1);
  const rate = 1000;
  const samples = Float32Array.from({ length: 2000 }, (_, i) => i);
  const [laid] = laidTogether([samples], rate, PIECES);
  assert.equal(laid!.length, 2700);
  assert.deepEqual([laid![1999], laid![2100], laid![2300]], [1999, 700, 100]);
  // One after the other already, there is nothing to lay.
  assert.equal(joinedOf(GROUND), undefined);
  const channels = [samples];
  assert.equal(laidTogether(channels, rate, { ...GROUND, end: 2 }), channels);
});

test("a tone's overtones, each worked out from its last two samples, stay in tune to its end", () => {
  const samples = toneSamples("sawtooth");
  const step = (2 * Math.PI * 220) / 44100;
  // Late in it, where a drift would be largest: how loud it is there, taken from its first overtones as they should be.
  const from = Math.round(2 * 44100);
  let [up, own] = [0, 0];
  let across = 0;
  for (let i = from; i < from + 4410; i++) {
    let v = 0;
    for (let n = 1; n <= 20; n++) v += (0.5 / n) * Math.sin(step * n * i);
    [up, own, across] = [up + v * v, own + samples[i]! ** 2, across + v * samples[i]!];
  }
  assert.ok(across / Math.sqrt(up * own) > 0.99, String(across / Math.sqrt(up * own)));
});
