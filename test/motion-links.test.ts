// Links between expressions (docs/mockups/drives.html): a motion added to
// another's controls by an amount, and the edits that make, change and undo it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type BehaviourUse, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import { followSizes } from "../web/ui/links.ts";
import { addsTo, controlsOf, cutFrom, fedBy, playPort, setAdd, setBase, tidied, playedBy, wireAmount, wiresAt, withWires } from "../web/ui/motion-links.ts";

const DT = 1 / 120;
const drive = (more: Partial<BehaviourUse> = {}): BehaviourUse => ({ behaviour: "drives", on: "gear", in: { by: "hold" }, moves: [{ to: "gear.angle", scale: 360 }], ...more });
const breathing: BehaviourUse = { behaviour: "breathes", on: "gear", moves: [] };
const entity = (racks: EntityDefinition["racks"]): EntityDefinition => ({
  properties: {}, components: { gear: { kind: "polygon" }, dot: { kind: "disc" } }, exposes: { properties: [], events: {} }, nodes: {}, links: [], racks,
});
const world = (definition: EntityDefinition, racks = Object.keys(definition.racks ?? {})) => {
  const scene: SceneDefinition = { inputs: { hold: { shape: "span" }, hit: { shape: "moment" } }, entities: { e: { definition, racks, position: { x: 0, y: 0 } } } };
  const made = createScene(scene, LIBRARY);
  return {
    hears: made.entities.e!.hears,
    run(seconds: number, given: Record<string, number> = {}) {
      for (let t = 0; t < seconds; t += DT) stepScene(made, Object.entries(given).map(([input, value]) => ({ input, value })), DT);
    },
    node: (name: string) => made.entities.e!.state.nodes[name]?.output ?? 0,
  };
};
const speedAfter = (use: BehaviourUse, racks: EntityDefinition["racks"] = {}) => {
  const it = world(entity({ ...racks, drive: use }));
  it.run(0.1);
  it.run(3, { hold: 1 });
  return it.node("drive.speed");
};

test("an amount of one motion is added to another's control, over its own value", () => {
  const alone = speedAfter(drive());
  const it = world(entity({ breathing, drive: drive({ adds: { push: [{ from: "breathing.amount", amount: 2 }] } }) }));
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < 1200; i++) {
    it.run(DT, { hold: 1 });
    low = Math.min(low, it.node("drive+push.kept"));
    high = Math.max(high, it.node("drive+push.kept"));
  }
  assert.ok(low >= 1 && low < 1.1 && high > 2.5, `${low} to ${high}`);
  assert.ok(it.node("drive.speed") > alone);
});

test("a sum is kept to the control's range", () => {
  const it = world(entity({ drive: drive({ adds: { push: [{ from: "hold", amount: 100 }], drag: [{ from: "hold", amount: -100 }] } }) }));
  it.run(1, { hold: 1 });
  assert.equal(it.node("drive+push.kept"), 4);
  assert.equal(it.node("drive+drag.kept"), 0);
});

test("a motion may play itself, and two each other", () => {
  assert.ok(speedAfter(drive({ adds: { drag: [{ from: "drive.speed", amount: 1 }] } })) < speedAfter(drive()));
  const it = world(entity({
    a: drive({ adds: { push: [{ from: "b.speed", amount: 0.5 }] } }),
    b: drive({ in: {}, adds: { by: [{ from: "a.speed", amount: 1 }] } }),
  }));
  it.run(4, { hold: 1 });
  assert.ok(it.node("b.speed") > 0.1);
  assert.ok(Number.isFinite(it.node("a.speed")));
});

test("a motion that is off or gone adds nothing", () => {
  const use = drive({ adds: { push: [{ from: "breathing.amount", amount: 2 }] } });
  const off = world(entity({ breathing, drive: use }), ["drive"]);
  off.run(0.1);
  off.run(3, { hold: 1 });
  assert.equal(off.node("drive.speed"), speedAfter(drive()));
  assert.equal(speedAfter(use), speedAfter(drive()));
});

test("an input added is heard, and one not of the motion is refused", () => {
  assert.ok(world(entity({ drive: drive({ in: {}, adds: { tap: [{ from: "hit", amount: 1 }] } }) })).hears.includes("hit"));
  assert.throws(() => world(entity({ drive: drive({ adds: { wind: [{ from: "hold", amount: 1 }] } }) })), /has no input "wind"/);
});

test("a tap added shoves as much as a tap that feeds it", () => {
  const shoved = (use: BehaviourUse) => {
    const it = world(entity({ drive: use }));
    it.run(0.1, { hit: 1 });
    it.run(0.5);
    return it.node("drive.speed");
  };
  const fed = shoved(drive({ in: { tap: "hit" } }));
  assert.ok(fed > 0.1);
  assert.ok(Math.abs(shoved(drive({ in: {}, adds: { tap: [{ from: "hit", amount: 1 }] } })) - fed) < 0.02);
});

test("what feeds an input reads as an amount of 1, and changing it keeps the motion the same kind of thing", () => {
  assert.deepEqual(fedBy(drive(), "by"), [{ from: "hold", amount: 1 }]);
  const softer = setAdd(drive(), "by", "hold", 0.5, LIBRARY);
  assert.deepEqual(softer.adds, { by: [{ from: "hold", amount: 0.5 }] });
  assert.ok(speedAfter(softer) < speedAfter(drive()) && speedAfter(softer) > 0);
  assert.ok(Math.abs(speedAfter(setAdd(drive(), "by", "hold", 1.0001, LIBRARY)) - speedAfter(drive())) < 0.02);
  // A spin played by a hold: its speed is what the hold gives, not that over its usual 1.
  const spin: BehaviourUse = { behaviour: "spins", on: "gear", in: { speed: "hold" }, moves: [] };
  assert.equal(controlsOf(spin, LIBRARY)[0]!.value, 0);
  assert.equal(setAdd(spin, "speed", "hold", 2, LIBRARY).in?.speed, 0);
  assert.deepEqual(setBase(spin, "speed", 1), { ...spin, in: { speed: 1 }, adds: { speed: [{ from: "hold", amount: 1 }] } });
});

test("taken off, a control is as it was", () => {
  const linked = addsTo(drive(), "push", "breathing.amount", 1);
  assert.deepEqual(cutFrom(linked, "push", "breathing.amount", LIBRARY), drive());
  assert.deepEqual(cutFrom(drive(), "by", "hold", LIBRARY).in, {});
});

test("what an input plays a motion on: a beat shoves, the rest push", () => {
  assert.equal(playPort("drives", "moment", LIBRARY), "tap");
  assert.equal(playPort("drives", "span", LIBRARY), "by");
  assert.equal(playPort("spins", "level", LIBRARY), "speed");
  assert.equal(playPort("pulse", "moment", LIBRARY), "beat");
  assert.equal(playPort("breathes", "level", LIBRARY), undefined);
});

test("a motion that goes takes its say with it, and one that played it alone goes too", () => {
  const before = entity({ breathing, drive: drive({ adds: { push: [{ from: "breathing.amount", amount: 1 }] } }) });
  const { breathing: _b, ...noBreath } = before.racks!;
  const left = tidied(before, { ...before, racks: noBreath }, ["drive"]);
  assert.deepEqual(left.definition.racks, { drive: drive() });
  const { drive: _d, ...noDrive } = before.racks!;
  assert.deepEqual(tidied(before, { ...before, racks: noDrive }, ["breathing"]), { definition: { ...before, racks: {} }, racks: [] });
});

test("the shape taken away takes its drive and what only played that", () => {
  const before = entity({ breathing, drive: drive({ adds: { push: [{ from: "breathing.amount", amount: 1 }] } }) });
  assert.deepEqual(withoutComponent(before, ["breathing", "drive"], "gear", LIBRARY).racks, []);
  // A drive on the gear that still plays the dot's pulse goes on, and can still be opened.
  const other = entity({ drive: drive(), grow: { behaviour: "follows", on: "dot", in: { value: 0 }, adds: { value: [{ from: "drive.speed", amount: 1 }] }, moves: [{ to: "dot.radius", scale: 10 }] } });
  const left = withoutComponent(other, ["drive", "grow"], "gear", LIBRARY);
  assert.deepEqual(left.racks, ["drive", "grow"]);
  assert.deepEqual(left.definition.racks!.drive, { ...drive(), on: "dot", moves: [] });
});

const gear = (racks: EntityDefinition["racks"]) => {
  const definition = entity(racks);
  const scene: SceneDefinition = { inputs: { hold: { shape: "span" }, level: { shape: "level" } }, entities: { e: { definition, racks: Object.keys(racks!), position: { x: 0, y: 0 } } } };
  const made = createScene(scene, LIBRARY);
  return {
    hears: made.entities.e!.hears,
    run: (seconds: number, given: Record<string, number> = {}) => {
      for (let i = 0; i < Math.round(seconds / DT); i++) stepScene(made, Object.entries(given).map(([input, value]) => ({ input, value })), DT);
    },
    at: (property: string) => made.entities.e!.state.values[property]!,
  };
};
const follow = (more: Partial<BehaviourUse> = {}): BehaviourUse => ({ behaviour: "follows", on: "dot", in: { value: "level" }, moves: [{ to: "dot.radius", scale: 4, by: [{ from: "hold", amount: 6 }] }], ...more });

test("the amount of a link on a property is its own plus what changes it", () => {
  const it = gear({ grow: follow() });
  const rest = it.at("dot.radius");
  assert.ok(it.hears.includes("hold"));
  it.run(0.1, { level: 1 });
  assert.ok(Math.abs(it.at("dot.radius") - rest - 4) < 1e-6);
  it.run(0.1, { level: 1, hold: 1 });
  assert.ok(Math.abs(it.at("dot.radius") - rest - 10) < 1e-6);
  // It changes how much the motion moves, and moves nothing itself.
  it.run(0.1, { level: 0, hold: 1 });
  assert.ok(Math.abs(it.at("dot.radius") - rest) < 1e-6);
});

test("the amount of a link on a control is changed the same way", () => {
  const push = (hold: number) => {
    const it = world(entity({ drive: drive({ adds: { push: [{ from: "hold", amount: 1, by: [{ from: "hold", amount: hold }] }] } }) }));
    it.run(0.1, { hold: 1 });
    return it.node("drive+push.kept");
  };
  assert.equal(push(0), 2);
  assert.equal(push(1), 3);
});

test("a changing amount changes a wheel's pace, and never makes it jump", () => {
  const spin = (by?: { from: string; amount: number }[]) => gear({ spin: { behaviour: "spins", on: "gear", moves: [{ to: "gear.angle", scale: 90, ...(by === undefined ? {} : { by }) }] } });
  const it = spin([{ from: "hold", amount: 90 }]);
  it.run(10);
  const before = it.at("gear.angle");
  assert.ok(Math.abs(before - spinFor(10)) < 2, `${before}`);
  it.run(2 * DT, { hold: 1 });
  assert.ok(Math.abs(it.at("gear.angle") - before) < 4);
  it.run(1, { hold: 1 });
  assert.ok(Math.abs(it.at("gear.angle") - before - 180) < 5);
  function spinFor(seconds: number) {
    const plain = spin();
    plain.run(seconds);
    return plain.at("gear.angle");
  }
});

test("a colour's mix stays between none and all of it", () => {
  const it = gear({ tint: { behaviour: "follows", on: "dot", in: { value: "level" }, moves: [{ to: "dot.fill.l", blend: "mix", toward: 0.2, by: [{ from: "hold", amount: 5 }] }] } });
  it.run(0.1, { level: 1, hold: 1 });
  assert.ok(Math.abs(it.at("dot.fill.l") - 0.2) < 1e-6);
});

test("wires on an amount are made, kept through an edit of the amount, and taken off", () => {
  const plain = follow({ moves: [{ to: "dot.radius", scale: 4 }] });
  const wired = withWires(plain, { to: ["dot.radius"] }, [{ from: "hold", amount: 6 }], LIBRARY);
  assert.deepEqual(wired, follow());
  assert.deepEqual(withWires(wired, { to: ["dot.radius"] }, [], LIBRARY), plain);
  // What feeds a control whole gets an amount to change.
  const fed = withWires(drive(), { port: "by", from: "hold" }, [{ from: "breathing.amount", amount: 1 }], LIBRARY);
  assert.deepEqual(fed.adds, { by: [{ from: "hold", amount: 1, by: [{ from: "breathing.amount", amount: 1 }] }] });
  assert.deepEqual(wiresAt(setAdd(fed, "by", "hold", 2, LIBRARY), { port: "by", from: "hold" }), [{ from: "breathing.amount", amount: 1 }]);
  assert.equal(wireAmount(4, 24, false), 4);
  assert.equal(wireAmount(1, 1, true), -1);
});

test("a motion that only changes an amount goes when the link does, and its wires when it does", () => {
  const before = entity({ breathing, grow: follow({ moves: [{ to: "dot.radius", scale: 4, by: [{ from: "breathing.amount", amount: 6 }] }] }) });
  assert.deepEqual(playedBy(before, "breathing"), [{ rack: "grow", to: "dot.radius" }]);
  assert.deepEqual(withoutComponent(before, ["breathing", "grow"], "dot", LIBRARY).racks, []);
  const { breathing: _b, ...noBreath } = before.racks!;
  assert.deepEqual(tidied(before, { ...before, racks: noBreath }, ["grow"]).definition.racks, { grow: follow({ moves: [{ to: "dot.radius", scale: 4 }] }) });
});

test("made bigger, a shape takes what changes a link on its size with it", () => {
  const sized = (radius: number): EntityDefinition => ({ ...entity({ grow: follow() }), components: { dot: { kind: "disc", properties: { radius: { rest: radius } } } } });
  const move = (followSizes(sized(10), sized(20), LIBRARY).racks!.grow as BehaviourUse).moves[0]!;
  assert.deepEqual([move.scale, move.by], [8, [{ from: "hold", amount: 12 }]]);
});
