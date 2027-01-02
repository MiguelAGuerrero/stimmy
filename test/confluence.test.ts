// Confluence (docs/mingling.md): shapes that change one another by their hue,
// size and outline alone. What is held here is what it is meant to do over
// time, not where any shape is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { long } from "./long.ts";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { CONFLUENCE } = await import("../web/scenes/confluence.ts");
const { LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

const ALL = Array.from({ length: 12 }, (_, k) => k + 1);

/** The scene run for `seconds`, `each` told of every step, and what it announced. */
function run(seconds: number, signals: (t: number) => Signal[] = () => [], each: (read: (node: string) => number, t: number) => void = () => {}) {
  const world = createScene(CONFLUENCE, LIBRARY);
  const read = (node: string) => world.entities.field!.state.nodes[node]!.output;
  const count: Record<string, number> = {};
  for (let k = 0; k < seconds * 120; k++) {
    for (const { name } of stepScene(world, signals(k / 120), 1 / 120).events) count[name] = (count[name] ?? 0) + 1;
    each(read, k / 120);
  }
  return { read, count };
}

/** The cosine of the angle between two hues: 1 alike, -1 opposite. */
const alike = (a: number, b: number) => Math.cos(((a - b) * Math.PI) / 180);

long("left alone it never stops: every voice is heard and shapes turn, and none leaves the room", () => {
  let farthest = 0;
  const late: Record<string, number> = {};
  const { count } = run(60, undefined, (read) => {
    for (const n of ALL) farthest = Math.max(farthest, Math.abs(read(`one ${n} px`)) / 150, Math.abs(read(`one ${n} py`)) / 215);
  });
  const { count: half } = run(30);
  for (const name of ["met0", "met1", "met2", "met3", "turned"]) late[name] = count[name]! - half[name]!;
  assert.ok(Object.values(late).every((n) => n >= 3), JSON.stringify(late));
  assert.ok(farthest < 1.5, `${farthest}`);
});

long("shapes near one another are more alike than those far apart, though nothing says which", () => {
  const [near, far] = [[0, 0], [0, 0]] as [[number, number], [number, number]];
  run(60, undefined, (read, t) => {
    if (t < 10 || Math.round(t * 120) % 60 !== 0) return;
    for (const a of ALL) for (const b of ALL) {
      if (b <= a) continue;
      const apart = Math.hypot(read(`one ${a} px`) - read(`one ${b} px`), read(`one ${a} py`) - read(`one ${b} py`));
      const into = apart < 75 ? near : apart > 180 ? far : undefined;
      if (into !== undefined) { into[0] += alike(read(`one ${a} hued`), read(`one ${b} hued`)); into[1]++; }
    }
  });
  assert.ok(near[1] > 50 && far[1] > 50);
  assert.ok(near[0] / near[1] > far[0] / far[1] + 0.2, `${near[0] / near[1]} near, ${far[0] / far[1]} far`);
});

test("a finger held changes where they go, and is let go of", () => {
  const where = (read: (node: string) => number) => ALL.map((n) => [read(`one ${n} px`), read(`one ${n} py`)] as const);
  const alone = where(run(4).read);
  const held = run(4, (t) => [{ input: "note", value: t > 1 ? 1 : 0, to: ["field"] }, ...(t > 1 && t < 1.05 ? [{ input: "hit", value: 0.9, to: ["field"] }] : [])]);
  assert.ok(held.read("guestShows") > 0.9);
  const moved = where(held.read).map(([x, y], k) => Math.hypot(x - alone[k]![0], y - alone[k]![1]));
  assert.ok(Math.max(...moved) > 40, moved.map(Math.round).join(" "));
  const after = run(8, (t) => [{ input: "note", value: t > 1 && t < 4 ? 1 : 0, to: ["field"] }]);
  assert.ok(after.read("guestShows") < 0.05);
});
