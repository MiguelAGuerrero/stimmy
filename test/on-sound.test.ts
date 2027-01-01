// Curves that land on a sound's hits (web/sources/on-sound.ts, docs/beat-plan.md): when each leaves, the motion built on that, how far into a sound the scene is, and the editor's model (web/ui/hit-curve.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, stepScene, type BehaviourUse, type EntityDefinition, type Json, type Registry, type SoundLanding } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { AT_REST, createSoundClock, farOn, landedOn, landingsOn, muchOf, overAt, placesOf, secondsInto, timingOf, type Heard, type Timing } from "../web/sources/on-sound.ts";
import type { SoundPart } from "../web/sources/parts.ts";
import { begun, fittedTo, longer, momentsOn, movedHit, onHitsOf, overSound, saidOn, stretchedTo, toggledHit, type OnHits } from "../web/ui/hit-curve.ts";
import { callOfUse } from "../web/ui/expression-edits.ts";
import { ownExpression } from "../web/library.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const definition = LIBRARY.expressions!.beatCurve!;
const STARTS = definition.lands!.starts;
const ID = "11111111-2222-4333-8444-555555555555";
const WHOOSH: Timing = { start: 0, end: 2.9, loop: false, hits: [{ at: 1.2, strength: 1, build: 0, end: 2.7 }] };
const BOUNCE: Timing = { start: 0, end: 2.7, loop: false, hits: [0.3, 1, 1.5, 1.85, 2.09, 2.25].map((at, i, all) => ({ at, strength: [1, 0.8, 0.64, 0.5, 0.4, 0.3][i]!, end: all[i + 1] ?? 2.55 })) };
const PICKUP: Timing = { start: 0, end: 1.4, loop: false, hits: [{ at: 0, strength: 0.7, end: 0.12 }, { at: 0.12, strength: 1, end: 1.15 }] };
const LOOP: Timing = { start: 0, end: 2, loop: true, hits: [0, 0.5, 1, 1.5].map((at) => ({ at, strength: 1, end: at + 0.5 })) };
const ALL = { WHOOSH, BOUNCE, PICKUP, LOOP };
const FIRST = onHitsOf({}, definition);
const knobs = (it: OnHits) => it as unknown as Record<string, Json>;
const registry = (timing: Timing): Registry => ({ ...LIBRARY, landsOn: (id, set) => ({ beat: secondsInto(id), tempo: muchOf(id), landings: [...landingsOn(set, timing), AT_REST] }) });

test("every curve, by any moment, natural or fitted, lands on its hit, and never leaves before the sound or is late by more than a twentieth", () => {
  for (const [name, timing] of Object.entries(ALL)) for (const [start, its] of Object.entries(STARTS)) for (const fits of [0, 1]) for (const [moment, lands] of Object.entries(momentsOn(begun(FIRST, its)))) {
    const all = landingsOn(knobs({ ...begun(FIRST, its), fits, lands }), timing);
    timing.hits.forEach(({ at }, i) => {
      const { from, up, home, on } = all[i]!;
      const say = `${name}, ${start}, ${moment}, ${fits}, hit ${i}: ${JSON.stringify(all[i])}`;
      assert.ok(from >= -1e-9 && up > 0 && home > 0, say);
      assert.ok(on > at - 1e-6, say);
      assert.ok(on - at < 0.0501, say);
      if (at >= 0.1) assert.ok(Math.abs(on - at) < 1e-6 || timing.loop, say);
      if (timing.loop) assert.ok(from + up + home < timing.end + 0.02, say);
    });
  }
});

test("fitted, its way up is the build-up and its way home the tail", () => {
  const [it] = landingsOn(knobs(fittedTo(begun(FIRST, STARTS.fliesOff!))), WHOOSH);
  assert.deepEqual([it!.from, it!.up, +it!.home.toFixed(6)], [0, 1.2, 1.5]);
});

test("the motion draws what is worked out, as far as each hit is hard", () => {
  const it = begun(FIRST, STARTS.fliesOff!);
  const values = overSound(it, ID, "beatCurve", registry(BOUNCE), 0, 2.7, 271);
  const landings = landingsOn(knobs(it), BOUNCE);
  values.forEach((v, i) => assert.ok(Math.abs(v - farOn(landings, it.up, it.home, i / 100)) < 1e-6, `${i}`));
  BOUNCE.hits.forEach(({ at, strength }) => assert.ok(Math.abs(values[Math.round(at * 100)]! - strength) < 0.02));
});

const DISC: EntityDefinition = { components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const lands = (behaviour: string, more: Record<string, Json>): BehaviourUse => ({ behaviour, on: "disc", in: { beat: "beats gone by", tempo: "beats a minute" }, knobs: more, moves: [{ to: "disc.scale", scale: 1 }] });
const played = (library: Registry, use: BehaviourUse, give: (t: number) => { readonly input: string; readonly value: number }[]) => {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition: { ...DISC, racks: { lands: use } }, racks: ["lands"], position: { x: 0, y: 0 } } } }, library);
  const rest = scene.entities.it!.state.values["disc.scale"] ?? 1;
  return Array.from({ length: 360 }, (_, i) => {
    stepScene(scene, give(i / 120), 1 / 120);
    return scene.entities.it!.state.values["disc.scale"]! - (rest || 1);
  });
};

test("in a scene it moves as the sound plays, is at rest while it does not, and where nobody knows the sound", () => {
  const give = (t: number) => [{ input: secondsInto(ID), value: t }, { input: muchOf(ID), value: 1 }];
  const use = lands("beatCurve", { sound: ID });
  const seen = played(registry(WHOOSH), use, give);
  assert.ok(Math.abs(seen.indexOf(Math.max(...seen)) / 120 - 1.2) < 0.02);
  assert.ok(played(registry(WHOOSH), use, () => []).every((v) => Math.abs(v) < 1e-9));
  assert.ok(played(LIBRARY, use, give).every((v) => Math.abs(v) < 1e-9));
});

test("kept as a motion of one's own it lands on the sound still; and it is no call in a formula", () => {
  const use = lands("beatCurve", { sound: ID });
  assert.equal(callOfUse(use, LIBRARY), undefined);
  const own = ownExpression({ ...DISC, racks: { it: use } }, "it", "mine", LIBRARY, () => undefined);
  const library = registry(WHOOSH);
  const seen = played({ ...library, expressions: { ...library.expressions, mine: own.definition } }, lands("mine", {}), (t) => [{ input: secondsInto(ID), value: t }, { input: muchOf(ID), value: 1 }]);
  assert.ok(Math.max(...seen) > 0.9 && Math.abs(seen.indexOf(Math.max(...seen)) / 120 - 1.2) < 0.02);
});

const part = (id: string, role: SoundPart["role"], start: number, end: number): SoundPart => ({ id, role, start, end });
test("hits are those marked, with their build-up and tail; with none marked, those found", () => {
  const loud = Array.from({ length: 300 }, (_, i) => (i < 100 ? i / 400 : i < 110 ? 1 : i < 200 ? 0.2 : i < 210 ? 0.5 : i < 240 ? 0.1 : 0));
  const whole = { start: 0, end: 3 };
  const found = { hits: [{ at: 0, strength: 0.1 }, { at: 1.01, strength: 1 }, { at: 2, strength: 0.6 }], phases: { attack: 1, release: 1.1 } };
  const marked = timingOf([part("a", "windup", 0.2, 1), part("b", "attack", 1, 1.1), part("c", "release", 1.1, 1.9), part("d", "attack", 2, 2.1)], undefined, loud, whole, false)!;
  assert.deepEqual(marked.hits, [{ at: 1, strength: 1, build: 0.2, end: 1.9 }, { at: 2, strength: 0.5, end: 2.1 }]);
  const its = timingOf(undefined, found, loud, whole, false)!;
  assert.deepEqual(its.hits.map(({ at, build }) => [at, build]), [[1, 0], [2, undefined]], "one beside the other is one, and what is too soft is none");
  assert.ok(Math.abs(its.hits[1]!.end - 2.4) < 0.02, "until it has died away");
  assert.equal(timingOf([part("c", "region", 1, 2)], undefined, loud, whole, false), undefined, "still to be found");
  // Trimmed: only what plays.
  assert.deepEqual(timingOf(undefined, { ...found, phases: { attack: 2, release: 2.1 } }, loud, { start: 1.5, end: 3 }, false)!.hits.map(({ at }) => at), [2]);
});

test("the clock follows what plays, lets what is on its way go home, and goes back to rest where it was stopped", () => {
  const followed = () => ({ hits: [0.5, 2], over: 3 });
  const run = (plays: (t: number) => Heard | undefined, seconds = 4) => {
    const clock = createSoundClock();
    return Array.from({ length: Math.round(seconds * 100) }, (_, i) => {
      const heard = plays(i / 100);
      const out = clock.step(0.01, new Map(heard === undefined ? [] : [[ID, heard]]), followed);
      return [out[0]?.value, out[1]?.value ?? 0] as const;
    });
  };
  const through = run((t) => (t < 2.5 ? { at: t, from: 0, to: 2.5 } : undefined));
  assert.deepEqual([through[290]![1], through[310]![1]], [1, 0], "home, then over");
  assert.ok(Math.abs(through[290]![0]! - 2.9) < 0.02);
  const stopped = run((t) => (t < 1 ? { at: t, from: 0, to: 2.5 } : undefined));
  assert.ok(stopped[110]![1] < 0.7 && stopped[110]![1] > 0.3 && stopped[130]![1] === 0);
  // A voice's steps: the hit alone, then grains of the tail, which do not take it back; and no second hit that did not sound.
  const voice = run((t) => (t < 0.2 ? { at: 0.5 + t, from: 0.5, to: 0.7, step: true } : t < 2 ? { at: 0.8, from: 0.8, to: 0.9, step: true } : undefined));
  assert.ok(Math.abs(voice[10]![0]! - 0.6) < 0.02 && voice[100]![1] === 0);
  const clock = createSoundClock();
  assert.deepEqual(clock.step(0.01, new Map([["other", { at: 0, from: 0, to: 1 }]]), () => undefined), []);
});

test("the editor: hits pressed, moved and told; ways stretched on a way fitted until then", () => {
  const places = placesOf(BOUNCE);
  assert.deepEqual(places.map(({ which }) => which), [0, 0.5, 1, 1.5, 2, 3, 4, 5]);
  assert.equal(saidOn(FIRST, places), "Peaks on every hit");
  const less = toggledHit(FIRST, places, 2);
  assert.deepEqual(less.hits, [0, 1, 3, 4, 5]);
  assert.equal(toggledHit(less, places, 2).hits, 0, "every one again");
  const one = { ...FIRST, hits: [1] };
  assert.equal(toggledHit(one, places, 1), one, "always one");
  assert.deepEqual(movedHit(one, places, 1, 1.2).hits, [1.5]);
  assert.equal(saidOn({ ...FIRST, hits: [0, 1.5] }, places), "Peaks on hits 1 and 2&");
  assert.equal(saidOn(FIRST, placesOf(WHOOSH)), "Peaks on the hit");
  assert.deepEqual(landedOn(placesOf(WHOOSH), [4]).map(({ which }) => which), [0], "a hit that is gone: every one there is");
  const fits = fittedTo(begun(FIRST, STARTS.fliesOff!));
  const [now] = landingsOn(knobs(fits), WHOOSH) as [SoundLanding];
  const pulled = stretchedTo(fits, "leaves", now, 0.6);
  assert.deepEqual([pulled.fits, pulled.upLong, pulled.homeLong], [0, 0.6, 1.5]);
  assert.equal(stretchedTo(fits, "leaves", now, 1.5), fits, "not past what lands");
  assert.equal(longer(begun(FIRST, STARTS.fliesOff!), "up", 1)!.upLong, 0.4);
  assert.ok(overAt(landingsOn(knobs(begun(FIRST, STARTS.drives!)), WHOOSH)) > 8);
});
