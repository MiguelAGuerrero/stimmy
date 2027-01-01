// A motion that lands on the scene's beat (`beatCurve`, src/library/expressions) and its editor's model (web/ui/beat-curve.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CURVES } from "../src/core/index.ts";
import { createScene, stepScene, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { comes, draggedBy, fitted, knobsOf, landing, lengths, MOMENTS, momentsOf, natural, onBeatOf, overBar, regridded, saidAt, saidBeats, started, stepped, toggledAt, type OnBeat } from "../web/ui/beat-curve.ts";
import { callOfUse, useOfCall } from "../web/ui/expression-edits.ts";
import { chainOf } from "../web/ui/behaviours.ts";
import { motionsByPlayer, useOf } from "../web/ui/links.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { ownExpression } from "../web/library.ts";

const definition = LIBRARY.expressions!.beatCurve!;
const FIRST = onBeatOf({}, definition, 4);
const STARTS = definition.lands!.starts;
const N = 960;
const over = (it: OnBeat, bpm = 90) => overBar(it, "beatCurve", LIBRARY, bpm, 4, N);
/** Where in the bar the highest value is, near `at`. */
const peakNear = (values: readonly number[], at: number) => {
  let best = 0;
  for (let k = -N / 8; k <= N / 8; k++) if (values[(at * N / 4 + k + N) % N]! > values[(at * N / 4 + best + N) % N]!) best = k;
  return at + (best * 4) / N;
};

test("the shapes a way can have begin at 0 and end at 1", () => {
  for (const [name, curve] of Object.entries(CURVES)) assert.ok(Math.abs(curve(0)) < 1e-9 && Math.abs(curve(1) - 1) < 1e-9, name);
  assert.ok(CURVES.snap(0.7) < -0.3, "a snap draws back first");
  assert.ok(CURVES.drop(0.8) === 0, "a drop holds");
});

test("its peak is on each beat it is told, at any tempo, and it left before it", () => {
  for (const bpm of [60, 90, 140]) {
    const it = { ...FIRST, up: "arc", home: "arc", upBeats: 0.75, homeBeats: 0.5, on: [0, 2.5] } as OnBeat;
    const values = over(it, bpm);
    for (const at of it.on) assert.ok(Math.abs(peakNear(values, at) - at) < 0.01, `${bpm}: ${peakNear(values, at)}`);
    assert.ok(values[Math.round(((2.5 - 0.3) * N) / 4)]! > 0.3, "on its way before the beat");
    assert.equal(values[Math.round((1.2 * N) / 4)], 0);
  }
});

test("whichever moment lands, it is on the beat", () => {
  const it = { ...FIRST, up: "arc", home: "arc", upBeats: 0.5, homeBeats: 1, on: [1] } as OnBeat;
  for (const moment of MOMENTS) {
    const lands = { ...it, lands: momentsOf(it, 90, 4)[moment] };
    assert.equal(landing(lands), moment);
    const peak = 1 - comes(lands.lands, lengths(lands, 90, 4)) + 0.5;
    assert.ok(Math.abs(peakNear(over(lands), 1) - peak) < 0.02 || Math.abs(peakNear(over(lands), 0.5) - peak) < 0.02, moment);
  }
});

test("at its natural speed it takes the same seconds at any tempo; in beats, the same beats", () => {
  const own = natural(started(FIRST, STARTS.fliesOff!, false, 90, 4), 90, 4);
  assert.ok(Math.abs(lengths(own, 60, 4).up / 1 - lengths(own, 120, 4).up / 2) < 1e-9);
  const told = { ...own, upBeats: 1 };
  assert.deepEqual([lengths(told, 60, 4).up, lengths(told, 120, 4).up], [1, 1]);
});

test("one still on its way home as the bar ends goes on into the next, with no jump", () => {
  for (const start of Object.values(STARTS)) for (const bpm of [70, 128]) {
    const it = { ...started(FIRST, start, false, bpm, 4), upBeats: 2, homeBeats: 4, shakes: 0, on: [0.5, 3] };
    const values = over(it, bpm);
    // A snap and a drop go most of the way in a sixteenth of theirs.
    values.forEach((v, i) => assert.ok(Math.abs(v - values[(i + 1) % N]!) < 0.08, `${it.up} ${it.home} at ${i}: ${v} to ${values[(i + 1) % N]}`));
  }
});

test("fitted, every moment is on the grid, but what is too quick to be", () => {
  for (const [name, start] of Object.entries(STARTS)) for (const unit of [1 / 2, 1 / 3]) {
    const it = fitted(regridded(started({ ...FIRST, on: [0, 2] }, start, false, 90, 4), unit, 4), 90, 4, unit);
    const long = lengths(it, 90, 4);
    for (const way of ["up", "home"] as const) {
      if (it[`${way}Beats`] === 0) assert.ok(long[way] < 0.25, `${name} ${way}`);
      else assert.ok(Math.abs((2 * long[way]) / unit - Math.round((2 * long[way]) / unit)) < 0.01, `${name} ${way} ${long[way]}`);
    }
    assert.ok(long.up + long.home <= 2.01, `${name} is home before it leaves again`);
  }
});

test("a point dragged: the one that lands takes its beat along, another stretches its way", () => {
  const it = { ...FIRST, up: "arc", home: "arc", upBeats: 0.5, homeBeats: 0.5, on: [0, 2] } as OnBeat;
  assert.deepEqual(draggedBy(it, "peak", 1, 0.9, 0.5, 90, 4).on, [0, 3]);
  assert.equal(draggedBy(it, "peak", 1, -2, 0.5, 90, 4), it, "not onto another");
  assert.equal(draggedBy(it, "leaves", 0, -0.6, 0.5, 90, 4).upBeats, 1);
  assert.equal(draggedBy(it, "home", 0, 1.1, 0.5, 90, 4).homeBeats, 1.5);
  assert.equal(draggedBy(it, "home", 0, -2, 0.5, 90, 4), it, "never past the one that lands");
});

test("its knobs are read back as they were written, and one beat at least is landed on", () => {
  const it = toggledAt(toggledAt(FIRST, 2), 1.5);
  assert.deepEqual(it.on, [0, 1.5]);
  assert.deepEqual(onBeatOf({ knobs: knobsOf(it, 4) }, definition, 4), it);
  assert.deepEqual(toggledAt({ ...it, on: [1] }, 1).on, [1]);
  assert.equal(stepped({ ...it, upBeats: 1 }, "up", 1, 90, 4)!.upBeats, 1.5);
  assert.equal(stepped({ ...it, upBeats: 4 }, "up", 1, 90, 4), undefined);
  assert.deepEqual([saidBeats(0.5), saidBeats(1.5), saidBeats(2), saidAt(0), saidAt(2.5), saidAt(1 / 3)], ["½ beat", "1½ beats", "2 beats", "1", "3&", "1⅓"]);
});

const DISC: EntityDefinition = { components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const linked = (more: Partial<BehaviourUse> = {}): BehaviourUse => ({ ...useOf({ kind: "motion", motion: "beatCurve" }, {})!, on: "disc", moves: [{ to: "disc.scale", scale: 1 }], ...more });

test("in a scene it goes by the scene's beat", () => {
  const it = { ...FIRST, up: "arc", home: "arc", upBeats: 0.5, homeBeats: 0.5, on: [1] } as OnBeat;
  const scene = createScene({ beat: { bpm: 120 }, inputs: DEFAULT_INPUTS, entities: { it: { definition: { ...DISC, racks: { lands: linked({ knobs: knobsOf(it, 4) }) } }, racks: ["lands"], position: { x: 0, y: 0 } } } }, LIBRARY);
  const seen: [number, number][] = [];
  for (let i = 0; i < 480; i++) {
    stepScene(scene, [], 1 / 120);
    seen.push([scene.beat.at, scene.entities.it!.state.nodes["lands.amount"]!.output]);
  }
  const best = seen.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(best[1] > 0.99 && Math.abs((best[0] % 4) - 1) < 0.03, `${best}`);
});

test("it goes by itself, is no call where its beats are its own, and one kept as the person's still lands", () => {
  assert.ok(motionsByPlayer().get("itself")!.includes("beatCurve"));
  assert.deepEqual(chainOf(linked(), LIBRARY), []);
  assert.equal(callOfUse(linked(), LIBRARY), "landsOn()");
  assert.equal(useOfCall("onTheBeat()", LIBRARY)?.behaviour, "beatCurve", "what it was called before still calls it");
  assert.equal(callOfUse(linked({ knobs: knobsOf(FIRST, 4) }), LIBRARY), undefined);
  const own = ownExpression({ ...DISC, racks: { lands: linked({ knobs: knobsOf({ ...FIRST, on: [3] }, 4) }) } }, "lands", "mine", LIBRARY, () => undefined);
  assert.deepEqual(onBeatOf({}, own.definition, 4).on, [3]);
  assert.ok(own.definition.lands !== undefined);
  assert.deepEqual(Object.values(own.takes), Object.values(definition.takes!));
});
