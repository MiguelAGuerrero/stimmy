// The library's expressions called where a value is written: swell(hold), pulse(tap, fall: 1) (src/scene/motions.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type EntityDefinition, type RackDefinition } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const DT = 1 / 120;
const near = (a: number, b: number, by = 1e-6, said = "") => assert.ok(Math.abs(a - b) <= by, `${said} ${a} is not ${b}`);
const row = (radius: string | number, more: object = {}, racks: Record<string, RackDefinition> = {}) =>
  ({ components: {}, properties: {}, nodes: {}, links: [], racks, exposes: { properties: [], events: {} }, arrangements: { dots: { count: 4, steps: [{ use: "grid", knobs: { columns: 4, gap: 40 } }], each: { dot: { kind: "disc", properties: { radius } } }, ...more } } }) as unknown as EntityDefinition;
const start = (definition: EntityDefinition) => {
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, LIBRARY);
  const run = (seconds: number, given: Readonly<Record<string, number>> = {}) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, Object.entries(given).map(([input, value]) => ({ input, value, to: ["it"] })), DT);
    const v = exposedInto(world, "it", {}) as Record<string, number>;
    return [1, 2, 3, 4].map((i) => v[`dots ${i} dot.radius`]!);
  };
  return { world, run, nodes: () => Object.keys(world.entities.it!.state.nodes) };
};
const swells = (knobs: object = {}): RackDefinition => ({ behaviour: "swell", on: "dots (path)", in: { hold: "note" }, knobs: { build: 1, ...knobs }, moves: [{ to: "dots › dot (each).radius", scale: 20 }] }) as RackDefinition;

test("a call moves a value exactly as the same motion linked to it", () => {
  const [linked, written] = [start(row(10, {}, { squeeze: swells() })), start(row("10 + 20 * swell(hold, build: 1)"))];
  for (const [seconds, given] of [[0.2, {}], [0.4, { note: 1 }], [2, { note: 0.5 }], [0.3, {}], [3, {}]] as const) {
    const [a, b] = [linked.run(seconds, given), written.run(seconds, given)];
    a.forEach((v, i) => near(b[i]!, v, 1e-9, `after ${seconds}`));
  }
});

test("it goes with which copy it is in one line, and copies that call it alike share it", () => {
  const { run, nodes } = start(row("10 + 20 * swell(hold, build: 1) * (index % 2)"));
  assert.deepEqual(run(3, { note: 1 }).map((v) => +v.toFixed(6)), [10, 30, 10, 30]);
  assert.equal(nodes().filter((id) => /\/swell \d+\.amount$/.test(id)).length, 1);
  const each = start(row("10 + 20 * swell(hold, build: 1 + index)"));
  const v = each.run(1, { note: 1 });
  near(v[0]!, 30);
  assert.ok(v[0]! > v[1]! && v[1]! > v[2]! && v[2]! > v[3]!, `${v}`);
});

test("pulse of a tap is the motion; of which copy it is, the wave", () => {
  const { run } = start(row("10 + 20 * pulse(tap, fall: 1)"));
  near(run(0.5)[0]!, 10);
  run(DT, { hit: 1 });
  assert.ok(run(0.1)[0]! > 25);
  near(run(2)[0]!, 10);
  assert.deepEqual(start(row("10 + pulse(index / 2)")).run(0.1), [11, 10, 11, 10]);
  assert.deepEqual(start(row("10 + pulse(index / 2)")).nodes().filter((id) => id.startsWith("~")), []);
});

test("a motion given a hold hears it as it is played; read by itself it comes in softly", () => {
  const { run } = start(row("10 + 10 * follows(hold)"));
  near(run(2 * DT, { note: 0.5 })[0]!, 15);
  near(run(2 * DT)[0]!, 10);
  const soft = start(row("10 + 10 * hold")).run(0.1, { note: 1 })[0]!;
  assert.ok(soft > 10.5 && soft < 15, `${soft}`);
});

test("another output, a curve by name, a motion of a motion, and one's own function given a tap", () => {
  assert.ok(start(row("10 + 5 * drives(hold, drag: 1).speed")).run(4, { note: 1 })[0]! > 13);
  assert.ok(start(row("10 + 5 * swell(hold, easing: linear)")).run(1.25, { note: 1 })[0]! < 13);
  near(start(row("10 + 5 * eases(swell(hold, build: 0.1))")).run(3, { note: 1 })[0]!, 15, 1e-3);
  const own = start(row("10 + 5 * hit(tap)", { functions: { hit: { params: ["by"], body: "pulse(by, fall: 2)" } } }));
  own.run(DT, { hit: 1 });
  assert.ok(own.run(0.2)[0]! > 13);
  assert.notEqual(...(start(row("10 + drifts()")).run(1).slice(0, 2) as [number, number]));
});

test("a motion linked on the thing is read by its name, and one switched off adds nothing", () => {
  const { run } = start(row("10 + 6 * bigSqueeze * index", {}, { "big squeeze": { ...swells(), moves: [] } as RackDefinition }));
  assert.deepEqual(run(3, { note: 1 }).map((v) => +v.toFixed(6)), [10, 16, 22, 28]);
});

test("near goes from 1 under the finger to nothing far off", () => {
  const v = start(row("10 + 10 * near")).run(2, { finger: 1, fingerAcross: -60 / 400, fingerUp: 0 });
  near(v[0]!, 20, 0.1);
  assert.ok(v[0]! > v[1]! && v[1]! > v[2]! && v[2]! >= v[3]! && v[3]! < 10.2, `${v}`);
});

test("what cannot be is refused, and says why", () => {
  const refused = (text: string, why: RegExp) => assert.throws(() => start(row(text)), why, text);
  refused("10 + swells(hold)", /no function "swells"/);
  refused("10 + swell()", /needs what plays it, as swell\(hold\)/);
  refused("10 + pulse(tap, sharp: 1)", /has no "sharp"/);
  refused("10 + swell(hold, build: 1 + hold)", /cannot read what moves/);
  refused("10 + swell(hold).speed", /has no "speed"/);
  refused("10 + swell(hold", /not closed/);
});
