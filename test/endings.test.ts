// How a struck motion ends: what a pulse gives with each, and how the pictures write it (web/ui/endings.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { buildNodes, buildRack, type BehaviourUse } from "../src/scene/index.ts";
import { endedAs, endsAs, squashable, squashOf, strikeOf, thingsMoved, trailOf, withKnob, withLate, withSquash, withTrail } from "../web/ui/endings.ts";
import type { Knob } from "../web/ui/entity-graph.ts";

const PULSE = LIBRARY.expressions!.pulse!;
const { ready } = PULSE.ends!;
const use: BehaviourUse = {
  behaviour: "pulse", on: "petal", in: { beat: "hit" },
  moves: [{ to: "petal.radius", scale: 10 }, { to: "petal.fill.l", scale: 0.2 }, { to: "petal.fill.h", scale: 20 }, { to: "petal.x", scale: 5 }, { to: "petal.y", scale: 5 }, { to: "light.strength", scale: 0.4 }],
};
const knob = (component: string, key: string): Knob => ({ property: `${component}.${key}`, component, label: key, type: "number", rest: 1 });
const KNOBS = [knob("petal", "radius"), knob("petal", "stretch"), knob("petal", "tall"), knob("light", "strength")];
const struck = (knobs: Record<string, number>, strength = 1) => strikeOf({ behaviour: "pulse", knobs }, LIBRARY, strength, 4);
/** Seconds until it is within a hundredth of its top of rest, for good. */
const home = (values: readonly number[]) => (values.reduce((last, v, i) => (Math.abs(v) > 0.01 * Math.max(...values) ? i : last), -1) + 1) / 60;

test("a pulse with no settle or weight is the one it was, node for node", () => {
  const nodes = (knobs?: object) => buildNodes({ it: { expression: "pulse", in: { beat: "hit" }, ...(knobs === undefined ? {} : { knobs: knobs as never }) } }, LIBRARY);
  assert.deepEqual(nodes({ settle: 0, weight: 0 }), nodes());
  assert.ok(!Object.keys(nodes()).some((id) => /hard|swing|home/.test(id)));
  // And built the other way, asked for next to nothing, it goes as it did.
  const [plain, other] = [struck({}), struck({ weight: 1e-9 })];
  plain.forEach((v, i) => assert.ok(Math.abs(v - other[i]!) < 1e-6));
});

test("settled, it swings past rest and comes to rest; more, further", () => {
  assert.ok(Math.min(...struck({})) >= 0);
  const [some, all] = [0.6, 1].map((settle) => struck({ settle }));
  assert.ok(Math.min(...some!) < -0.1 && Math.min(...all!) < Math.min(...some!), `${Math.min(...some!)}, ${Math.min(...all!)}`);
  for (const values of [some!, all!]) assert.ok(Math.abs(values.at(-1)!) < 1e-9);
  for (const settle of [0.35, 1]) assert.ok(Math.abs(Math.max(...struck({ settle })) - Math.max(...struck({}))) < 0.02, "as high as ever");
});

test("with weight, a harder strike takes longer, and as far for its strength", () => {
  assert.equal(home(struck({}, 1)), home(struck({}, 0.4)));
  const [hard, light] = [struck({ weight: 1 }, 1), struck({ weight: 1 }, 0.4)];
  assert.ok(home(hard) > 1.5 * home(light), `${home(hard)}, ${home(light)}`);
});

test("trail: each thing it moves later than the last, a colour or a place one thing", () => {
  assert.deepEqual(thingsMoved(use), [["petal.radius"], ["petal.fill.l", "petal.fill.h"], ["petal.x", "petal.y"], ["light.strength"]]);
  const late = withTrail(use, 0.1);
  assert.deepEqual(late.moves.map(({ ago = 0 }) => ago), [0, 0.1, 0.1, 0.2, 0.2, 0.3]);
  assert.ok(Math.abs(trailOf(late) - 0.1) < 1e-9);
  assert.deepEqual(withTrail(late, 0), use);
  assert.deepEqual(withLate(late, 3, 0.5).moves.map(({ ago = 0 }) => ago), [0, 0.1, 0.1, 0.2, 0.2, 0.5]);
});

test("squash: wider and flatter together, one amount, and gone at 0", () => {
  const shapes = squashable(use, KNOBS);
  assert.deepEqual(shapes, ["petal"]);
  const flat = withSquash(use, 0.5, shapes);
  assert.ok(Math.abs(squashOf(flat) - 0.5) < 1e-3);
  assert.deepEqual(thingsMoved(flat), thingsMoved(use));
  const [wider, flatter] = flat.moves.slice(-2);
  assert.ok(wider!.scale! > 0 && flatter!.scale! < 0);
  assert.deepEqual(withSquash(flat, 0, shapes), use);
  // A width moved by hand is left to whoever moved it.
  const own = { ...use, moves: [...use.moves, { to: "petal.stretch", scale: -0.6 }] };
  assert.equal(squashOf(own), 0);
  assert.deepEqual(squashable(own, KNOBS), []);
  // Its size late, so is its squash.
  assert.deepEqual(withSquash(withLate(use, 0, 0.3), 0.5, shapes).moves.slice(-2).map(({ ago }) => ago), [0.3, 0.3]);
});

test("each ending is known again once chosen, builds, and Stop gives back what there was", () => {
  const shapes = squashable(use, KNOBS);
  for (const [label, ending] of Object.entries(ready)) {
    const next = endedAs(use, PULSE.ends!, ending, shapes);
    assert.deepEqual(Object.keys(ready).filter((one) => endsAs(next, PULSE, ready[one]!, shapes)), [label]);
    buildRack(next, LIBRARY, "tapped");
  }
  assert.ok(!endsAs(withKnob(endedAs(use, PULSE.ends!, ready.Soft!, shapes), "settle", 0.5), PULSE, ready.Soft!, shapes));
  assert.deepEqual(endedAs(endedAs(use, PULSE.ends!, ready.Jelly!, shapes), PULSE.ends!, ready.Stop!, shapes).moves, use.moves);
});
