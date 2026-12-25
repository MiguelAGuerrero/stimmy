// The scenes played with sounds (docs/heard-plan.md): the same rules answer
// another sound otherwise, and a finger does all that a sound does.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { LIBRARY, FINGER_FAR } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
const { SIDE, TOP } = await import("../web/scenes/stimulus.ts");
type Signal = import("../src/scene/index.ts").Signal;

/** A sound: when, how high and rough, how hard, how long, and where it goes to as it lasts. */
interface Act { t: number; high: number; rough: number; hard?: number; lasts?: number; to?: { high: number; rough: number }; finger?: boolean }
const KICK = { high: 0.05, rough: 0.1 };
const CHIME = { high: 0.65, rough: 0 };
const SNARE = { high: 0.6, rough: 1 };
const every = (n: number, gap: number, of: (k: number) => Omit<Act, "t">, from = 0.3): Act[] => Array.from({ length: n }, (_, k) => ({ t: from + k * gap, ...of(k) }));

function play(name: string, acts: readonly Act[], seconds: number, also: (t: number) => Signal[] = () => []) {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const entity = Object.keys(world.entities)[0]!;
  const read = (node: string) => world.entities[entity]!.state.nodes[node]!.output;
  const count: Record<string, number> = {};
  const told = new Set<Act>();
  let most = 0;
  for (let k = 0; k < seconds * 120; k++) {
    const t = k / 120;
    const signals = also(t);
    for (const act of acts) {
      const share = (t - act.t) / (act.lasts ?? 0.3);
      if (share < 0 || share >= 1) continue;
      const fresh = !told.has(act);
      told.add(act);
      const [high, rough] = [act.high + ((act.to?.high ?? act.high) - act.high) * share, act.rough + ((act.to?.rough ?? act.rough) - act.rough) * share];
      if (act.finger) {
        if (t - act.t < 0.1) signals.push({ input: "hit", value: act.hard ?? 0.9, to: [entity] }, { input: "tapUp", value: ((high - 0.5) * 2 * TOP) / FINGER_FAR, to: [entity] }, { input: "tapAcross", value: ((rough - 0.5) * 2 * SIDE) / FINGER_FAR, to: [entity] });
        continue;
      }
      signals.push({ input: "heardLoud", value: 0.9 }, { input: "heardHigh", value: high }, { input: "heardRough", value: rough });
      if (fresh) signals.push({ input: "heardHit", value: act.hard ?? 1 }, { input: "hit", value: act.hard ?? 1 });
    }
    for (const { name: event } of stepScene(world, signals, 1 / 120).events) count[event] = (count[event] ?? 0) + 1;
    if (name === "morph") most = Math.max(most, read("climb"));
  }
  return { read, count, most };
}

for (const finger of [false, true]) {
  const by = finger ? "a finger" : "sounds";
  test(`resonance, by ${by}: one sound alone takes nothing, two in turn do, and it bursts`, () => {
    assert.equal(play("resonance", every(12, 0.6, () => ({ ...KICK, finger })), 9).count.chimed, undefined);
    const turns = play("resonance", every(16, 0.6, (k) => ({ ...[KICK, SNARE, CHIME, { high: 1, rough: 0.9 }][k % 4]!, finger })), 11);
    assert.ok(turns.count.chimed! >= 6 && turns.count.burst! >= 1, JSON.stringify(turns.count));
    assert.equal(turns.count.toned !== undefined, finger, "a sound is heard as itself; a finger is given one");
  });
  test(`orchard, by ${by}: low, high, rough, in that order, is fruit; in another it is not`, () => {
    const year = (order: readonly { high: number; rough: number }[]) => order.map((kind, k) => ({ t: [0.3, 0.7, 1.1, 1.8, 5][k]!, ...kind, finger }));
    assert.equal(play("orchard", year([KICK, KICK, KICK, CHIME, SNARE]), 7).read("shown"), 9);
    assert.equal(play("orchard", year([SNARE, CHIME, CHIME, KICK, KICK]), 7).read("shown"), 0);
    // Blown before it is fruit, a flower is lost.
    assert.equal(play("orchard", [{ t: 0.3, ...KICK, finger }, { t: 1, ...CHIME, finger }, { t: 1.8, ...SNARE, finger }], 6).read("shown"), 0);
  });
  test(`leap, by ${by}: as high as the sound is high`, () => {
    const apex = (kind: { high: number; rough: number }) => play("leap", [{ t: 0.3, ...kind, finger }], 0.7).read("ballUp");
    assert.ok(apex(KICK) < 60 && apex(CHIME) > 120, `${apex(KICK)} ${apex(CHIME)}`);
  });
}

test("resonance: a roll winds one ring up where it is; an echo is a ring each, from further round", () => {
  const roll = play("resonance", every(8, 0.125, () => KICK), 1.3);
  assert.equal(roll.read("played"), 1);
  assert.equal(roll.read("wound"), 7);
  const echo = play("resonance", every(5, 0.375, (k) => ({ ...SNARE, hard: 0.8 ** k })), 2);
  assert.equal(echo.read("played"), 5);
  assert.equal(echo.read("walked"), 4);
  assert.ok(echo.count.chimed! > 0, "an echo answers the sound it is of");
});

test("morph: a riser moves it all the way up, and is kept; a sound that stays as it is, is not", () => {
  const riser = { t: 0.3, high: 0.1, rough: 0.1, lasts: 2.6, to: { high: 0.95, rough: 0.7 } };
  const points = [0.8, 1.3, 1.8, 2.3, 2.8].map((t) => play("morph", [riser], t).read("points"));
  points.slice(1).forEach((now, k) => assert.ok(now > points[k]!, points.join(" ")));
  assert.equal(play("morph", [riser], 4).count.kept, 1);
  assert.equal(play("morph", [{ t: 0.3, high: 0.4, rough: 0.1, lasts: 2 }], 4).count.kept, undefined);
});

test("morph: a sound that plays is bent by two fingers, and the finger's own voice stays out of it", () => {
  const over = (pinch: number) => (t: number): Signal[] => (t > 0.8 && t < 1.8 ? [{ input: "note", value: 0.8, to: ["shape"] }, ...(t < 0.85 ? [] : [{ input: "pinching", value: 1, to: ["shape"] }, { input: "pinch", value: pinch * (t - 0.85), to: ["shape"] }])] : []);
  const sound = { t: 0.3, high: 0.4, rough: 0.2, lasts: 3 };
  const [plain, bent] = [undefined, over(0.9)].map((also) => play("morph", [sound], 1.7, also).read);
  assert.ok(bent!("bentTo") > 10 && bent!("points") > plain!("points"), `${bent!("bentTo")} ${bent!("points")} ${plain!("points")}`);
  assert.equal(bent!("down"), 0);
  // One finger, once it is plainly alone, plays over it as it did.
  assert.equal(play("morph", [sound], 1.7, (t) => (t > 0.8 ? [{ input: "note", value: 0.8, to: ["shape"] }] : [])).read("down"), 1);
});

test("morph: a pinch is higher, a twist rougher, to the eye and the ear, and stays", () => {
  const two = (pinch: number, twist: number) => (t: number): Signal[] => (t > 0.3 && t < 1.3 ? [{ input: "note", value: 0.8, to: ["shape"] }, { input: "pinching", value: 1, to: ["shape"] }, { input: "pinch", value: pinch * (t - 0.3), to: ["shape"] }, { input: "twist", value: twist * (t - 0.3), to: ["shape"] }] : []);
  const [still, apart, round] = [two(0, 0), two(0.9, 0), two(0, 0.9)].map((also) => play("morph", [], 1.29, also).read);
  assert.ok(apart!("lineNote") > still!("lineNote") + 12 && apart!("points") > still!("points"));
  assert.ok(round!("raspLevel") > still!("raspLevel") + 0.05 && round!("spikes") < still!("spikes"));
  assert.ok(play("morph", [], 2.5, two(0.9, 0)).read("apart") > 0.8);
});
