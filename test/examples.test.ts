// The example scenes of steps 319 and 324: what each is there to show, shown.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, isLive, stepScene, type Signal } from "../src/scene/index.ts";
import * as THREE from "three/webgpu";
import { drawScene } from "../web/render/draw.ts";
import { layersOf, machineRef } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices, voiceInput, voiceOf } from "../web/ui/voices.ts";
import { long, part, sweep } from "./long.ts";

const DT = 1 / 120;
const start = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const [entity] = Object.keys(world.entities) as [string];
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [entity] })), DT);
  };
  const read = () => ({ ...exposedInto(world, entity, {}) }) as Record<string, number>;
  const tap = (x: number, y: number) => run(DT, [{ input: "hit", value: 1, by: "one", place: { x, y } }]);
  run(DT);
  return { world, entity, definition: world.entities[entity]!.definition, run, read, tap };
};

long("every voice is on something that is there, and every motion a voice plays has its voice", () => {
  for (const name of ["choir", "whales", "bars", "lotus", "quilt", "flywheel", "ribbon", "eclipse", "dawn", "lens", "moire", "lattice", "pebble", "locket", "seasons", "orbitals", "particles", "lights", "tessellation", "ripples", "mandala", "garden", "kaleidoscope", "comets", "breath", "storm", "candles", "sigil", "afternoon", "heart", "campfire", "blast", "incense", "cloud", "moonrise", "ink", "tide", "gilt"]) {
    const { definition } = start(name);
    const voices = playedVoicesOf(definition).map((it) => it.name);
    assert.ok(voices.length > 0, name);
    assert.deepEqual(strayVoices(definition), [], name);
    for (const said of JSON.stringify(definition.racks).match(/(?:level|pitch|direction) of voice [^"]+/g) ?? []) {
      const its = voiceOf(said);
      assert.ok(its !== undefined && voices.includes(its.voice), `${name}: ${said}`);
    }
  }
});

test("the circle's beads: each tap lights the next, and squeezed, they draw in with the disc", () => {
  const { run, read, tap } = start("circle");
  const lit = () => { const v = read(); return [1, 2, 3, 4].map((i) => v[`beads ${i} bead.opacity`]!); };
  for (let i = 0; i < 4; i++) {
    tap(0, 0);
    run(0.12);
    const now = lit();
    assert.equal(now.indexOf(Math.max(...now)), i);
    run(0.38);
  }
  assert.ok(lit().every((v) => v > 0.3), `all four are still lit: ${lit()}`);
  const wide = read()["beads (path).scale"]!;
  run(2, [{ input: "note", value: 1 }]);
  assert.ok(read()["beads (path).scale"]! < wide - 0.1);
});

long("choir: one who sings is joined by those beside, then by all, and left alone the soprano begins", () => {
  // Of six of one Singer, by which each is.
  const NAMES = ["alto", "soprano", "tenor", "mezzo", "bass", "baritone"];
  const voice = (name: string, which: string) => `singers ${NAMES.indexOf(name) + 1} singer 1 body 1 ${which}`;
  const { run, read } = start("choir");
  const singing = () => { const v = read(); return NAMES.filter((name) => v[`${voice(name, "joined")}.level`]! > 0.2); };
  assert.deepEqual(singing(), []);
  run(0.3, [{ input: voiceInput(voice("bass", "led"), "level"), value: 1 }]);
  run(0.7);
  assert.deepEqual(singing(), ["bass"]);
  const most = (seconds: number) => { let n = 0; for (let k = 0; k < seconds * 2; k++) { run(0.5); n = Math.max(n, singing().length); } return n; };
  assert.ok(most(14) >= 5, "it goes along them");
  const alone = start("choir");
  alone.run(16);
  assert.ok(alone.read()[`${voice("soprano", "joined")}.level`]! > 0.2);
});

/** Steps a scene of several entities, touched as `touches` says, and gives what was announced. */
const told = (name: string, seconds: number, touches: (k: number) => readonly Signal[]) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const out: { readonly at: number; readonly entity: string; readonly name: string }[] = [];
  for (let k = 0; k < seconds / DT; k++) {
    for (const event of stepScene(world, touches(k), DT).events) out.push({ at: k * DT, entity: event.entity, name: event.name });
  }
  return { world, out };
};

test("whales: what one sings, the other answers two seconds later, as high", () => {
  const { run, read } = start("whales");
  const pitch = read()["calf answers.note"]!;
  run(0.5, [{ input: voiceInput("mother calls", "level"), value: 1 }, { input: voiceInput("mother calls", "pitch"), value: 0.25 }]);
  assert.ok(read()["calf answers.level"]! < 0.05, "not yet");
  run(1.7);
  assert.ok(read()["calf answers.level"]! > 0.5);
  assert.ok(Math.abs(read()["calf answers.note"]! - pitch - 6) < 0.1);
});

test("fireflies: each flashes by itself at first, and in time they flash as one", () => {
  const { out } = told("fireflies", 40, () => []);
  const first = out.find(({ name }) => name === "all of them");
  assert.ok(first !== undefined && first.at > 5, `${first?.at}`);
  // Within a tenth of a second of one another, as it ends.
  const late = out.filter(({ at, name }) => at > 36 && name.startsWith("fly")).map(({ at }) => at);
  const bursts = late.filter((at, i) => i === 0 || at - late[i - 1]! > 0.4);
  assert.ok(bursts.length <= 4, `${late}`);
});

test("wind bells: a finger past them rings them, and each at a pace of its own", () => {
  const { out } = told("windbells", 12, (k) => {
    const x = (k - 120) / 60;
    return x < 0 || x > 1 ? [] : Object.entries(BUILT_IN.windbells!.scene.entities).filter(([name]) => name.startsWith("bell")).flatMap(([to, { position }]) => [
      { input: "finger", value: 1, to: [to] },
      { input: "fingerAcross", value: (-180 + 360 * x - position.x) / 400, to: [to] },
      { input: "fingerUp", value: 0, to: [to] },
    ]);
  });
  const gaps = [1, 2, 3, 4, 5].map((i) => {
    const at = out.filter(({ entity, name }) => entity === `bell ${i}` && name === "rang").map((it) => it.at);
    assert.ok(at.length >= 3, `bell ${i} rang ${at.length}`);
    return at[2]! - at[1]!;
  });
  // The longest cord swings slowest.
  assert.ok(gaps[3]! > gaps[0]! + 0.3, `${gaps}`);
});

long("drums: four taps evenly are a beat it keeps, and the others join it, a bar apart", () => {
  const NAMES = ["low", "high", "block", "gourd"];
  /** When each drum plays by itself, taps coming at `taps`, all on the low one. */
  const playing = (taps: readonly number[], seconds: number) => {
    const world = createScene(BUILT_IN.drums!.scene, LIBRARY);
    const from: Record<string, number> = {};
    const stops: string[] = [];
    for (let k = 0; k < seconds / DT; k++) {
      stepScene(world, taps.includes(k) ? [{ input: "hit", value: 1, to: ["low"], by: "one" }] : [], DT);
      for (const name of NAMES) {
        const on = exposedInto(world, name, {})["keeps.level"]! > 0.3;
        if (on) from[name] ??= world.beat.at;
        else if (from[name] !== undefined) stops.push(name);
      }
    }
    return { from, stops, period: world.beat.period };
  };
  // Half as fast again as the scene opens: a pace of its own.
  const { from, period } = playing([120, 228, 336, 444], 20);
  assert.ok(Math.abs(period - 0.9) < 1e-6, String(period));
  const at = NAMES.map((name) => from[name]!);
  assert.ok(at.every((beat, i) => i === 0 || beat > at[i - 1]!), String(at));
  // Each other comes in as a bar begins, a bar after the last.
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(at[i]! - Math.round(at[i]! / 4) * 4) < 0.2, String(at));
  assert.ok(Math.abs(at[3]! - at[1]! - 8) < 0.2);
  assert.deepEqual(playing([120, 150, 264, 300], 6).from, {});
  // Tapped along with, in time, they go on.
  const along = playing([120, 228, 336, 444, ...Array.from({ length: 8 }, (_, i) => 444 + 108 * (16 + i))], 30);
  assert.deepEqual(along.stops, []);
});

test("bars and quilt: the slot touched stands out, wherever that is", () => {
  const bars = start("bars");
  bars.tap(-160, 0);
  bars.run(3);
  let v = bars.read();
  assert.ok(v["row 1 bar.tall"]! > 3 * v["row 13 bar.tall"]!);
  bars.tap(160, 0);
  bars.run(3);
  v = bars.read();
  assert.ok(v["row 13 bar.tall"]! > 3 * v["row 1 bar.tall"]!);
  const quilt = start("quilt");
  quilt.tap(-150, -120);
  quilt.run(3);
  v = quilt.read();
  assert.ok(v["quilt 1 tile.scale"]! > 2 * v["quilt 29 tile.scale"]!, `${v["quilt 1 tile.scale"]} ${v["quilt 29 tile.scale"]}`);
});

test("lotus: held for three seconds it turns gold, and goes back once left alone", () => {
  const { run, read } = start("lotus");
  const hue = () => read()["outer 1 petal.fill.h"]!;
  const rest = hue();
  run(1.5, [{ input: "note", value: 1 }]);
  assert.ok(Math.abs(hue() - rest) < 1, "a short hold only closes it");
  run(4, [{ input: "note", value: 1 }]);
  run(2);
  assert.ok(hue() > rest + 100);
  run(12);
  assert.ok(Math.abs(hue() - rest) < 1);
});

test("flywheel: its speed plays its light and its clicks, and all are still once it is", () => {
  const { run, read } = start("flywheel");
  const rest = read();
  run(3, [{ input: "note", value: 1 }]);
  const fast = read();
  for (const property of ["light.strength", "ratchet.level", "ratchet.tempo", "trails.opacity"]) assert.ok(fast[property]! > rest[property]! + 0.3, property);
  run(30);
  const angle = read()["wheel.angle"]!;
  run(1);
  assert.ok(read()["ratchet.level"]! < 0.01);
  assert.ok(Math.abs(read()["wheel.angle"]! - angle) < 0.1);
});

test("ribbon: its head is at the finger first, its tail after", () => {
  const { run, read } = start("ribbon");
  const led = [{ input: "drag", value: 1, by: "one" }, { input: "dragAcross", value: 1, by: "one" }];
  const moved = (i: number) => read()[`string ${i} bead.x`]!;
  run(0.3, led);
  assert.ok(moved(1) > 130, `${moved(1)}`);
  assert.ok(moved(30) < 60, `${moved(30)}`);
  run(1.5, led);
  assert.ok(moved(30) > 130);
});

/** A finger, as the page gives one: a tap as it lands, and a hold in its place a quarter of a second on. */
const fingers = (name: string) => {
  const it = start(name);
  const { world, entity, run } = it;
  const tap = (then: number) => { run(0.05, [{ input: "hit", value: 1 }]); run(then); };
  const hold = (seconds: number) => { run(0.25, [{ input: "hit", value: 1 }]); run(seconds, [{ input: "note", value: 1 }]); };
  /** The state the chart on `on` ("" for the whole) is in, or the one inside `box`. */
  const at = (on = "", box?: string) => world.entities[entity]!.state.nodes[machineRef(on, box)]!.group!.phase;
  return { ...it, tap, hold, at };
};

test("eclipse: held, the three inks gather over the sun, and let go they part", () => {
  const { run, read, hold } = fingers("eclipse");
  const apart = () => { const v = read(); return Math.hypot(v["cyan.x"]!, v["cyan.y"]!); };
  const rest = apart();
  hold(3);
  assert.ok(apart() < rest / 3, `${apart()} of ${rest}`);
  assert.ok(read()["corona (path).opacity"]! > 0.9);
  run(5);
  assert.ok(apart() > rest * 0.8);
});

test("dawn and seasons: all inside the window is clipped to its sky, and what is over the land is in front of it", () => {
  for (const [name, over] of [["dawn", ["warmth", "blaze"]], ["seasons", ["gloom", "dark"]]] as const) {
    const { definition } = start(name);
    const layers = layersOf(definition, LIBRARY);
    const names = layers.map((layer) => layer.component);
    const inside = layers.slice(names.indexOf("sky") + 1, names.indexOf("edge"));
    assert.ok(inside.length > 6, name);
    for (const layer of inside) assert.equal(layer.use.clip, "inside", `${name}: ${layer.component}`);
    assert.deepEqual(names.slice(names.indexOf("edge") - 2, names.indexOf("edge")), over);
  }
});

test("lens: the glass, what it does and its rim stay together wherever the finger takes them", () => {
  const { run, read } = start("lens");
  run(1.5, [{ input: "drag", value: 1 }, { input: "dragAcross", value: 0.6 }, { input: "dragUp", value: -0.4 }]);
  const v = read();
  assert.ok(v["glass.x"]! > 90);
  for (const part of ["folded", "rim", "shine"]) assert.deepEqual([v[`${part}.x`], v[`${part}.y`]], [v["glass.x"], v["glass.y"]], part);
});

test("pebble: what a touch does depends on the mood it lands in", () => {
  const { run, tap, hold, at } = fingers("pebble");
  assert.equal(at(), "asleep");
  tap(2.5);
  assert.equal(at(), "asleep", "one tap only stirs it");
  tap(0.5);
  assert.equal(at(), "stirring");
  tap(1.2);
  assert.equal(at(), "awake");
  for (let i = 0; i < 4; i++) tap(0.45);
  assert.equal(at(), "dancing");
  run(2);
  assert.equal(at(), "content");
  for (let i = 0; i < 3; i++) tap(0.1);
  assert.equal(at(), "startled");
  run(2);
  assert.equal(at(), "wary");
  hold(1);
  assert.equal(at(), "soothed");
  run(0.1);
  assert.equal(at(), "content");
  hold(5);
  assert.equal(at(), "asleep", "held on, it falls asleep");
  run(1);
  tap(0.3);
  tap(0.1);
  run(14);
  assert.equal(at(), "asleep", "and left alone");
});

test("locket: opened by its three touches in turn, and by no other order", () => {
  const { run, tap, hold, at } = fingers("locket");
  const three = () => { for (let i = 0; i < 3; i++) tap(0.3); };
  tap(0.3);
  tap(2);
  assert.deepEqual([at(), at("", "sealed")], ["sealed", "none"], "a pause, and it counts again");
  hold(2);
  run(1);
  assert.equal(at(), "sealed", "the second's touch first");
  three();
  assert.equal(at(), "warm");
  run(0.8);
  tap(1);
  assert.equal(at(), "sealed", "a tap where it wants a hold");
  three();
  hold(1.7);
  run(0.8);
  assert.equal(at(), "tuned");
  hold(0.3);
  run(1);
  assert.equal(at(), "warm", "back one ring, not to the start");
  hold(1.7);
  run(0.8);
  for (let i = 0; i < 3; i++) tap(0.45);
  assert.equal(at(), "tuned");
  tap(0.45);
  assert.equal(at(), "open");
  run(20);
  assert.equal(at(), "open", "it stays");
  hold(1.2);
  assert.equal(at(), "sealed");
});

test("seasons: season, weather and light each go their own way", () => {
  const { run, tap, hold, at, read } = fingers("seasons");
  const all = () => [at("leaves (path)"), at("trunk"), at("sky")];
  run(20);
  assert.deepEqual(all(), ["spring", "clear", "day"]);
  tap(1);
  tap(1);
  hold(2);
  assert.deepEqual(all(), ["autumn", "storm", "day"], "a hold is no tap");
  run(1);
  assert.deepEqual(all(), ["autumn", "settling", "day"]);
  run(12);
  assert.deepEqual(all(), ["autumn", "clear", "night"]);
  assert.ok(read()["dark.opacity"]! > 0.9);
  tap(3);
  assert.deepEqual(all(), ["winter", "clear", "day"]);
  assert.ok(read()["flake 3.opacity"]! > 0.7, "it snows with no storm");
  assert.ok(read()["leaves 5 leaf.scale"]! < 0.05, "and the tree is bare");
});

sweep("every built-in scene is drawn as it is written, parts clipped to what holds them included", () => {
  for (const [name, { scene }] of part(Object.entries(BUILT_IN))) assert.doesNotThrow(() => drawScene(new THREE.Scene()).sync(createScene(scene, LIBRARY)), name);
});

long("vigil: three trials, each with its own ground and its own sparks, ended by time or by strikes", () => {
  const { world, run } = start("vigil");
  const trial = () => world.entities.caster!.state.nodes.trial!.group!.phase;
  const shown = (tiles: string) => world.entities.ground!.state.values[`${tiles} (path).opacity`]!;
  const flying = (template: string) => { const { pool } = world.templates[template]!; return pool.instances.filter((it) => isLive(pool, it)).length; };
  const strike = () => { run(0.05, [{ input: "hit", value: 1 }]); run(0.1); };
  for (const [name, tiles, sparks, then] of [["first", "hexagons", "orbs", "after first"], ["second", "blocks", "leaves", "after second"], ["third", "hinges", "stars", "rest"]] as const) {
    assert.equal(trial(), name);
    run(4);
    assert.equal(shown(tiles), 1, `${tiles} are all there`);
    const many = flying(sparks);
    assert.ok(many > 20, `${many} volleys of ${sparks}`);
    for (let i = 0; i < 6; i++) strike();
    assert.equal(trial(), name, "six strikes, and the time gone, leave a little");
    strike();
    assert.equal(trial(), then);
    run(0.7);
    assert.equal(flying(sparks), 0, "a break sweeps the air clean");
    run(name === "third" ? 4.1 : 1.6);
    assert.ok(shown(tiles) < 0.05, "and what was behind it goes out");
    run(0.3);
  }
  assert.equal(trial(), "first", "and round again");
  run(26);
  assert.equal(trial(), "after first", "or time ends it");
});

test("vigil: the turn from one volley to the next grows by the same each time, and a hold slows all that is in the air", () => {
  const { world } = start("vigil");
  const aims: number[] = [];
  const go = (seconds: number, signals: Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds * 120); k++) for (const event of stepScene(world, signals.map((it) => ({ ...it, to: ["ground"] })), DT).events) if (event.name === "volley first") aims.push(event.values.aim!);
  };
  /** How far every volley in the air is out, by which it was. */
  const outs = () => { const { pool } = world.templates.orbs!; return new Map(pool.instances.filter((it) => isLive(pool, it)).map((it) => [it.wakeCount, it.state.nodes.out!.output])); };
  /** How fast those in the air all along went, in pixels a second. */
  const speeds = () => { const was = outs(); go(0.1); return [...outs()].flatMap(([k, out]) => (was.has(k) ? [(out - was.get(k)!) / 0.1] : [])); };
  go(5);
  assert.ok(aims.length > 60);
  const turned = (a: number, b: number) => (((b - a) % 1) + 1) % 1;
  for (let i = 2; i < aims.length; i++) assert.ok(Math.abs(turned(aims[i - 1]!, aims[i]!) - turned(aims[i - 2]!, aims[i - 1]!) - 0.0008) < 1e-9);
  for (const speed of speeds()) assert.ok(Math.abs(speed - 112) < 1e-6);
  go(2, [{ input: "note", value: 1 }]);
  const was = outs();
  go(0.1, [{ input: "note", value: 1 }]);
  const now = outs();
  let seen = 0;
  for (const [k, out] of was) if (now.has(k)) { seen++; assert.ok(Math.abs((now.get(k)! - out) / 0.1 - 112 * 0.3) < 1e-6, "slowed, and never drawn back"); }
  assert.ok(seen > 20);
  go(1);
  for (const speed of speeds()) assert.ok(Math.abs(speed - 112) < 1e-6, "and let go, they all go on");
});

// The older scenes, made again (step 347): the same promises, kept by what they are made of now.

test("garden: a tap wakes the flower it lands on for a while, and no other", () => {
  const world = createScene(BUILT_IN.garden!.scene, LIBRARY);
  const names = Object.keys(world.entities).filter((name) => name !== "sky" && name !== world.root);
  assert.equal(names.length, 5);
  const run = (seconds: number, to?: string) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, [{ input: "hit", value: to !== undefined && k === 0 ? 1 : 0, by: "one", to: names.filter((name) => name === to) }], DT);
  };
  const asleep = (name: string) => world.entities[name]!.state.nodes["awake.amount"]!.output as number;
  run(1);
  for (const name of names) assert.ok(asleep(name) < 0.05, `${name} is a bud`);
  run(3, names[0]);
  assert.ok(asleep(names[0]!) > 0.9, "awake");
  for (const name of names.slice(1)) assert.ok(asleep(name) < 0.05, `${name} sleeps on`);
  run(14);
  assert.ok(asleep(names[0]!) < 0.05, "and asleep again");
});

test("ripples: a stone lands where the tap does, a hold rains, and the koi's tail is behind its head", () => {
  const world = createScene(BUILT_IN.ripples!.scene, LIBRARY);
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    const events = [];
    for (let k = 0; k < Math.round(seconds / DT); k++) events.push(...stepScene(world, signals.map((signal) => ({ ...signal, to: ["pond"] })), DT).events);
    return events;
  };
  run(1);
  const values = exposedInto(world, "pond", {}) as Record<string, number>;
  const apart = (a: number, b: number) => Math.hypot(values[`koi ${a} (pivot).x`]! - values[`koi ${b} (pivot).x`]!, values[`koi ${a} (pivot).y`]! - values[`koi ${b} (pivot).y`]!);
  assert.ok(apart(1, 30) > 30, "a body, not a dot");
  assert.ok(apart(1, 2) < 10, "and whole");
  assert.equal(run(1).length, 0, "nothing lands by itself");
  const [stone] = run(DT, [{ input: "hit", value: 1 }, { input: "hitAcross", value: 0.5 }, { input: "hitUp", value: 0.2 }]);
  assert.equal(stone!.name, "stone");
  assert.ok(Math.abs(stone!.values.x! - 95) < 1 && Math.abs(stone!.values.y! + 38) < 1, "where the tap did");
  const drops = run(4, [{ input: "note", value: 1 }]).filter(({ name }) => name === "drop");
  assert.ok(drops.length > 8 && new Set(drops.map(({ values: { x } }) => Math.round(x!))).size > 4, "all over the pond");
});

test("tessellation: a tap's wave reaches the far tiles after the near", () => {
  const { read, run, tap, entity } = start("tessellation");
  run(1);
  const before = read();
  tap(0, 0);
  run(0.15);
  const now = read();
  const turned = (k: number) => Math.abs(now[`field ${k} star.angle`]! - before[`field ${k} star.angle`]!);
  assert.ok(turned(1) > 5, `${entity}'s middle has begun`);
  assert.ok(turned(91) < 0.5, "its edge has not");
});
