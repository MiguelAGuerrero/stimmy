// A free curve's points as the person has them (the `curve` layout, src/library/entries.ts): kept as
// its knobs, `x1`, `y1` ..., as many as `points`. One is dragged on the scene, put in by a tap on
// the line and taken away from the Layout view (docs/implementation-steps.md, step 416).

import { CURVE_POINTS } from "../../src/library/index.ts";
import { entryOf, isArrangement, linedBy, type ArrangementRoot, type EntryUse, type Formula, type Made, type Registry } from "../../src/scene/index.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}
type Knobs = Readonly<Record<string, Formula>>;

/** Whether a use is laid through points of its own. */
export const hasPoints = (use: EntryUse | undefined, registry: Registry): use is EntryUse => use !== undefined && Object.values(entryOf(use.use, registry).knobs ?? {}).some((spec) => spec.point !== undefined);

/** Its points, in order; undefined for one written as a formula, which a drag would overwrite. */
export function pointsOf(use: EntryUse, registry: Registry): (Point | undefined)[] {
  const specs = entryOf(use.use, registry).knobs!;
  const knob = (name: string) => use.knobs?.[name] ?? specs[name]!.default;
  const count = knob("points");
  if (typeof count !== "number") return [];
  return Array.from({ length: Math.min(CURVE_POINTS, Math.max(2, Math.round(count))) }, (_, k) => {
    const [x, y] = [knob(`x${k + 1}`), knob(`y${k + 1}`)];
    return typeof x === "number" && typeof y === "number" ? { x, y } : undefined;
  });
}

/** Point `n` (1 on) put at `to`. */
export function withPoint(use: EntryUse, n: number, { x, y }: Point): EntryUse {
  const held = (v: number) => Math.min(400, Math.max(-400, Math.round(v)));
  return { ...use, knobs: { ...use.knobs, [`x${n}`]: held(x), [`y${n}`]: held(y) } };
}

/** As many points as `points`, one after another; the knobs of those past the last left out. */
function withPoints(use: EntryUse, points: readonly (readonly [Formula, Formula])[]): EntryUse {
  const knobs: Record<string, Formula> = Object.fromEntries(Object.entries((use.knobs ?? {}) as Knobs).filter(([name]) => !/^[xy]\d+$/.test(name)));
  knobs.points = points.length;
  points.forEach(([x, y], k) => {
    knobs[`x${k + 1}`] = x;
    knobs[`y${k + 1}`] = y;
  });
  return { ...use, knobs };
}
function written(use: EntryUse, registry: Registry): (readonly [Formula, Formula])[] {
  const specs = entryOf(use.use, registry).knobs!;
  return pointsOf(use, registry).map((_, k) => [use.knobs?.[`x${k + 1}`] ?? specs[`x${k + 1}`]!.default, use.knobs?.[`y${k + 1}`] ?? specs[`y${k + 1}`]!.default]);
}

/** Without point `n` (1 on); as it is with only two. */
export function withoutPoint(use: EntryUse, n: number, registry: Registry): EntryUse {
  const points = written(use, registry);
  return points.length <= 2 ? use : withPoints(use, points.filter((_, k) => k !== n - 1));
}

/** With a point where `at` is nearest its line (`line`, traced from its first point on), and which it is; undefined with no room for one more. */
export function withPointAt(use: EntryUse, line: readonly Point[], at: Point, registry: Registry): { readonly use: EntryUse; readonly n: number } | undefined {
  const points = pointsOf(use, registry);
  if (points.length === 0 || points.length >= CURVE_POINTS || line.length < 2) return undefined;
  const nearest = (to: Point, from = 0): number => {
    let best = from;
    for (let k = from; k < line.length; k++) if (Math.hypot(line[k]!.x - to.x, line[k]!.y - to.y) < Math.hypot(line[best]!.x - to.x, line[best]!.y - to.y) - 1e-9) best = k;
    return best;
  };
  const here = nearest(at);
  // Which points the line has gone through by there: each where it comes nearest it, after the one before.
  let n = 1;
  let passed = 0;
  for (let k = 1; k < points.length; k++) {
    if (points[k] === undefined) return undefined;
    passed = nearest(points[k]!, passed);
    if (passed <= here && (k < points.length - 1 || here < line.length - 1)) n = k + 1;
  }
  const all = written(use, registry);
  const { x, y } = line[here]!;
  return { use: withPoints(use, [...all.slice(0, n), [Math.round(x), Math.round(y)], ...all.slice(n)]), n: n + 1 };
}

/** What lays `root` along its line changed by `change`. */
export function relaid(root: ArrangementRoot, registry: Registry, change: (use: EntryUse) => EntryUse): ArrangementRoot {
  const by = linedBy(root, registry);
  if (by === undefined || !isArrangement(root as Made)) return root;
  const { steps = [] } = root as Extract<ArrangementRoot, { steps?: unknown }>;
  return { ...root, steps: steps.map((step) => (step === by ? change(by) : step)) } as ArrangementRoot;
}
