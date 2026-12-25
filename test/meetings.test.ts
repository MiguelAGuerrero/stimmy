// The case studies of docs/meetings.md: states taken as shapes meet. What is
// held here is what each is meant to go on doing, not where any shape is.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { KINDLING } = await import("../web/scenes/kindling.ts");
const { PURSUIT } = await import("../web/scenes/pursuit.ts");
const { WELLS_SCENE } = await import("../web/scenes/wells.ts");
const { CROSSING } = await import("../web/scenes/crossing.ts");
const { LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type SceneDefinition = import("../src/scene/index.ts").SceneDefinition;
type Signal = import("../src/scene/index.ts").Signal;

interface Seen { readonly read: (node: string) => number; readonly t: number }

/** `scene` run for `seconds`: how often each thing was announced in each half, `each` told ten times a second. */
function run(scene: SceneDefinition, seconds: number, signals: (t: number) => Signal[] = () => [], each: (now: Seen) => void = () => {}) {
  const world = createScene(scene, LIBRARY);
  const read = (node: string) => world.entities.field!.state.nodes[node]!.output;
  const halves: [Record<string, number>, Record<string, number>] = [{}, {}];
  for (let k = 0; k < seconds * 120; k++) {
    const into = halves[k < seconds * 60 ? 0 : 1];
    for (const { name } of stepScene(world, signals(k / 120), 1 / 120).events) into[name] = (into[name] ?? 0) + 1;
    if (k % 12 === 0) each({ read, t: k / 120 });
  }
  return { read, late: halves[1] };
}
/** `scene` left alone for 40 seconds, `each` told as it goes: every one of `names` still happens late on, and none of the crowd leaves a phone's screen. */
function goesOn(scene: SceneDefinition, group: string, count: number, names: readonly string[], each: (now: Seen) => void) {
  let [across, down] = [0, 0];
  const { late } = run(scene, 40, undefined, (now) => {
    for (let k = 1; k <= count; k++) [across, down] = [Math.max(across, Math.abs(now.read(`${group} ${k} px`))), Math.max(down, Math.abs(now.read(`${group} ${k} py`)))];
    each(now);
  });
  for (const name of names) assert.ok((late[name] ?? 0) >= 2, `${name} ${JSON.stringify(late)}`);
  assert.ok(across < 195 && down < 400, `${across} ${down}`);
}
const of = (group: string, count: number, state: string, read: Seen["read"]) => Array.from({ length: count }, (_, k) => read(`~${group}/${k + 1}/${group} (path) states.${state}`));
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

test("Kindling: a fire is out again, and what is spent does not catch", () => {
  let [again, most] = [0, 0];
  let before: number[] = [];
  goesOn(KINDLING, "motes", 34, ["lit"], ({ read }) => {
    const [alight, spent] = [of("motes", 34, "alight", read), of("motes", 34, "spent", read)];
    again += alight.filter((on, k) => on > 0.5 && (before[k] ?? 0) > 0.5).length;
    before = spent;
    most = Math.max(most, sum(alight));
  });
  assert.equal(again, 0);
  assert.ok(most >= 3 && most < 34, `${most}`);
});

test("Pursuit: every one is of one kind, and no kind has them all", () => {
  let most = 0;
  goesOn(PURSUIT, "pack", 27, ["thorn more", "leaf more", "ring more"], ({ read, t }) => {
    const kinds = ["thorn", "leaf", "ring"].map((kind) => sum(of("pack", 27, kind, read)));
    if (t > 1) assert.equal(sum(kinds), 27, `${t}: ${kinds}`);
    most = Math.max(most, ...kinds);
  });
  assert.ok(most < 27, `${most}`);
});

test("Wells: a well at rest becomes what the place it is in makes it", () => {
  let before: number[] = [];
  let turned = 0;
  goesOn(WELLS_SCENE, "wells", 6, ["spent", "draws", "sends"], ({ read }) => {
    const [spent, draws] = [of("wells", 6, "spent", read), of("wells", 6, "draws", read)];
    spent.forEach((on, k) => {
      const down = read(`wells ${k + 1} py`);
      // Near the middle it may have crossed since.
      if (on > 0.5 || (before[k] ?? 0) < 0.5 || Math.abs(down) < 15) return;
      turned++;
      assert.equal(draws[k]! > 0.5, down < 0, `${down}`);
    });
    before = spent;
  });
  assert.ok(turned >= 4, `${turned}`);
});

test("Crossing: pools meet, and part again", () => {
  let most = 0;
  goesOn(CROSSING, "pools", 5, ["met", "parted"], ({ read }) => { most = Math.max(most, sum(of("pools", 5, "together", read))); });
  assert.ok(most >= 2, `${most}`);
});

test("a finger held changes where they go in all four", () => {
  for (const [scene, group, count] of [[KINDLING, "motes", 34], [PURSUIT, "pack", 27], [WELLS_SCENE, "wells", 6], [CROSSING, "pools", 5]] as const) {
    const where = (read: Seen["read"]) => Array.from({ length: count }, (_, k) => [read(`${group} ${k + 1} px`), read(`${group} ${k + 1} py`)] as const);
    const alone = where(run(scene, 4).read);
    const held = where(run(scene, 4, (t) => [{ input: "note", value: t > 1 ? 1 : 0, to: ["field"] }]).read);
    const moved = held.map(([x, y], k) => Math.hypot(x - alone[k]![0], y - alone[k]![1]));
    assert.ok(Math.max(...moved) > 25, `${group}: ${moved.map(Math.round)}`);
  }
});
