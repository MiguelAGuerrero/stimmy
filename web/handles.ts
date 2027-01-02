// What is drawn on a shape in Edit to be dragged, worked out from what it is:
// its knobs, its slots' tops, its edge, and which properties each handle sets.
// Nothing here knows the page or the scene running; main.ts draws and drags them.

import { componentKind, componentProperties, copyCentres, curveAt, entryOf, isArrangement, isEntryUse, isUnseen, pathName, type ArrangementRoot, type ComponentPlace, type ComponentUse, type GuidePoint, type LiveEntity, type PropertyKind, type Step, type ComponentKind } from "../src/scene/index.ts";
import { LIBRARY } from "./library.ts";
import { isClosed, lengths } from "./render/along.ts";
import { type Oklch } from "./render/colour.ts";
import { atFullest } from "./ui/alone.ts";
import { END, START, type PlayedBy as LinePlayedBy } from "./ui/drawing.ts";
import { drawnValues, ovalOf, sidesOf, type Oval, type Point, type Sides, type HandleAt, type Shaping } from "./ui/shape-box.ts";
import { type Tops } from "./ui/slot-tops.ts";
import { markWords, wordOf } from "./vocabulary.ts";

/** Where a frame is, and `at`, a point in it there. */
export interface PlacedFrame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
  readonly at: (p: GuidePoint) => { x: number; y: number };
}

/**
 * The box round what is chosen (ui/shape-box.ts): a shape's, from its kind's
 * own handles, or a path's, round its copies. Dragged by its middle, corners,
 * sides, ↻ and its colour's dot, in place of a form.
 */
export interface Boxed {
  /** Where its frame is on the screen, and its box and handles in it. */
  readonly frame: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number };
  readonly sides: Sides;
  readonly handles: readonly HandleAt[];
  /** What its properties are written to, and its own turn and scale in what holds it. */
  readonly control: string;
  readonly own: { readonly angle: number; readonly scale: number };
  readonly shape?: { readonly shaping: Shaping; readonly kind: ComponentKind; readonly drawn: Readonly<Record<string, number>>; readonly colour?: string; /** Its middle is a handle: not where a touch puts copies in a group and out. */ readonly body: boolean };
  readonly path?: { readonly group: string };
  /** The whole entity, by its place in the scene: moved, and no more. */
  readonly whole?: true;
}

/** An entity's properties at rest. */
export const restsOf = (live: LiveEntity): Record<string, number> => Object.fromEntries(Object.entries(live.entity.patch.properties).map(([name, { rest }]) => [name, rest]));

/** Where a group's path is on its entity, in the scene's pixels from the entity's middle. */
export function frameOf(group: string, root: ArrangementRoot, places: Readonly<Record<string, ComponentPlace>>): PlacedFrame | undefined {
  // The path's own frame, its place, turn and scale (docs/path-plan.md); a lone shape has none, and sits in its parent's.
  const frame = places[pathName(group)] ?? (root.parent === undefined ? { x: 0, y: 0, angle: 0, scale: 1 } : places[root.parent]);
  if (frame === undefined) return undefined;
  const { x, y, angle, scale } = frame;
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x, y, angle, scale, at: (p) => ({ x: x + (p.x * cos - p.y * sin) * scale, y: y + (p.x * sin + p.y * cos) * scale }) };
}

/** The root with one knob of step `index` set to `value`. */
export function withKnob(root: ArrangementRoot, index: number, knob: string, value: number): ArrangementRoot {
  if (!isArrangement(root)) return root;
  const steps = root.steps ?? [];
  const step = steps[index]!;
  if (!isEntryUse(step)) return root;
  return { ...root, steps: steps.map((s, i): Step => (i === index ? { ...step, knobs: { ...step.knobs, [knob]: value } } : s)) } as ArrangementRoot;
}

/** A knob's value as the step gives it now; undefined for one written as a formula, which a drag would overwrite. */
export function knobNow(root: ArrangementRoot, index: number, knob: string): number | undefined {
  if (!isArrangement(root)) return undefined;
  const step = (root.steps ?? [])[index];
  if (step === undefined || !isEntryUse(step)) return undefined;
  const given = step.knobs?.[knob];
  if (given === undefined) return entryOf(step.use, LIBRARY).knobs?.[knob]?.default;
  return typeof given === "number" ? given : undefined;
}

/** The value of a knob that puts copy `copy` nearest `to` (in the group's frame): many tries across its range, then closer round the best. */
export function knobFor(root: ArrangementRoot, index: number, knob: string, copy: number, to: GuidePoint): number | undefined {
  const step = isArrangement(root) ? (root.steps ?? [])[index] : undefined;
  if (step === undefined || !isEntryUse(step)) return undefined;
  const spec = entryOf(step.use, LIBRARY).knobs?.[knob];
  if (spec === undefined) return undefined;
  const miss = (v: number) => {
    const at = copyCentres(withKnob(root, index, knob, v), LIBRARY)[copy];
    return at === undefined ? Infinity : Math.hypot(at.x - to.x, at.y - to.y);
  };
  const tries = 48;
  const width = (spec.max - spec.min) / tries;
  let best = spec.min;
  let least = Infinity;
  for (let k = 0; k <= tries; k++) {
    const v = spec.min + k * width;
    const d = miss(v);
    if (d < least) [best, least] = [v, d];
  }
  // Golden-section search between the tries either side of the best.
  let [lo, hi] = [Math.max(spec.min, best - width), Math.min(spec.max, best + width)];
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 24; k++) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (miss(a) < miss(b)) hi = b;
    else lo = a;
  }
  const v = (lo + hi) / 2;
  const span = spec.max - spec.min;
  const step_ = spec.whole === true ? 1 : span >= 100 ? 1 : span >= 10 ? 0.1 : span >= 1 ? 0.01 : 0.001;
  return Math.min(spec.max, Math.max(spec.min, Math.round(v / step_) * step_));
}

/** Whether a path is drawn, so its guide need not be. */
export const drawsItself = (root: ArrangementRoot): boolean => (root.path?.strokeWidth ?? 0) > 0 || (root.path?.fillAmount ?? 0) > 0;

/** That curve as a line on the screen, broken where the next slot is not beside the last (a grid's next row). */
export function topsLine({ curve, top, breaks }: Tops, at: (p: GuidePoint) => string): string {
  const [first, last] = [curve.points[0]!.at, curve.points.at(-1)!.at];
  let d = "";
  let drawing = false;
  const steps = 160;
  for (let k = 0; k <= steps; k++) {
    const u = first + ((last - first) * k) / steps;
    if (breaks.some(([from, to]) => u > from + 1e-6 && u < to - 1e-6)) drawing = false;
    else {
      d += `${drawing ? "L" : "M"}${at(top(u, curveAt(curve.points, u)!))}`;
      drawing = true;
    }
  }
  return d;
}

/** The step that lays a group's copies out: its first layout that is on. */
export function layoutStep(root: ArrangementRoot): number | undefined {
  if (!isArrangement(root)) return undefined;
  const at = (root.steps ?? []).findIndex((step) => isEntryUse(step) && step.off !== true && entryOf(step.use, LIBRARY).group === "place");
  return at < 0 ? undefined : at;
}

/** Its properties, each as its kind has it and as it is set. */
export function propertiesOn(use: ComponentUse): Record<string, Partial<PropertyKind>> {
  const kind = componentKind(use, LIBRARY);
  return Object.fromEntries(Object.entries(componentProperties(use, LIBRARY)).map(([key, set]) => [key, { ...kind.properties[key], ...set }]));
}

/** Where a shape's shadow falls, from its middle, while it has one. */
export const shadowOf = ({ shape }: Boxed): Point | undefined => ((shape?.drawn.shadowAmount ?? 0) > 0 ? { x: shape!.drawn.shadowX ?? 0, y: shape!.drawn.shadowY ?? 0 } : undefined);

/** Whether `component` is a path that shows by itself now: with a stroke or a fill. */
export function drawsLine(live: LiveEntity, component: string, values: Readonly<Record<string, number>> = live.state.values): boolean {
  return live.definition.components?.[component]?.traces !== undefined && ((values[`${component}.strokeWidth`] ?? 0) > 0 || (values[`${component}.fillAmount`] ?? 0) > 0);
}

/** Where the two ends of `line` are taken on `points`, as shares of it: two at one place stand apart. */
export function endsOn(points: readonly Point[], [start, end]: readonly [number, number], scale: number): [number, number] {
  const aside = Math.min(0.2, 15 / Math.max(1, lengths(points).at(-1)! * scale));
  const gap = isClosed(points) ? Math.min(end - start, 1 - (end - start)) : end - start;
  if (gap >= 2 * aside) return [start, end];
  // Whole, the start of a closed one is after its end.
  const by = (end - start > 0.5 ? -1 : 1) * (aside - gap / 2);
  const [a, b] = [start - by, end + by];
  if (isClosed(points)) return [((a % 1) + 1) % 1, ((b % 1) + 1) % 1];
  const off = a < 0 ? -a : b > 1 ? 1 - b : 0;
  return [a + off, b + off];
}

/** The inputs that may play a line: the scene's first tap and hold, and its finger. */
export function linePlayedBy(): LinePlayedBy {
  const { moment, span } = markWords();
  return { moment, span, finger: wordOf("drag")?.finger ?? { on: "finger", across: "fingerAcross", up: "fingerUp" } };
}

/** The colour of what is boxed, as it is drawn. */
export function boxColour(shape: NonNullable<Boxed["shape"]>): Oklch {
  const at = (k: string) => shape.drawn[`${shape.colour}.${k}`] ?? 0;
  return { l: at("l"), c: at("c"), h: ((at("h") % 360) + 360) % 360 };
}

/** The properties a handle changes, by their full names: what a tap on it links. */
export function handleProperties(boxed: Boxed, what: string): string[] {
  const { control, shape, handles } = boxed;
  // Its place in the scene is not a property: nothing drives it.
  if (boxed.whole === true) return [];
  const on = (...keys: string[]) => keys.map((key) => `${control}.${key}`);
  if (what === "place") return on("x", "y");
  if (what === "turn") return on("angle");
  if (what === "scale") return on("scale");
  if (what === "shadow") return on("shadowX", "shadowY");
  if (what === "line 0") return on(START);
  if (what === "line 1") return on(END);
  if (what.startsWith("value ")) return on(what.slice(6));
  if (what === "colour") return shape?.colour === undefined ? [] : on(`${shape.colour}.h`, `${shape.colour}.l`, `${shape.colour}.c`);
  const name = handles[Number(what)]?.name;
  if (name === undefined) return [];
  if (shape === undefined) return on(name);
  const sets = Object.keys(shape.kind.handles?.find((h) => h.name === name)?.set ?? {});
  return on(...sets);
}

/** The oval over a shape that is not as wide as it is tall, or not about its place (a line): what a touch and a frame go by, where a circle would be far off. */
export function ovalAt(live: LiveEntity, component: string, place: ComponentPlace, at: Parameters<typeof ovalOf>[1]): Oval | undefined {
  const use = live.definition.components?.[component];
  if (use === undefined || isUnseen(use.kind)) return undefined;
  const kind = componentKind(use, LIBRARY);
  // Only those two: every shape is asked at every touch.
  if (kind.box === undefined || ((live.state.values[`${component}.stretch`] ?? 1) === (live.state.values[`${component}.tall`] ?? 1) && kind.box.left !== 0)) return undefined;
  const sides = sidesOf(kind, drawnValues(component, use, kind, place, live.state.values, LIBRARY));
  return sides === undefined ? undefined : ovalOf(sides, at);
}

/** An entity's values with all that moves its lengths at its most (`atFullest`). */
export const fullest = (live: LiveEntity): Record<string, number> => atFullest(live.state.values, restsOf(live), live.entity.patch.links);
