// What a linked motion does to its value over time, drawn under it
// (web/ui/link-rows.ts): the value's own numbers up the side, seconds along the
// foot, and what plays the motion as bars and strokes under the line, so what an
// amount of 0.3 comes to is seen before anything is played.
//
// It is the motion run alone on an example of what plays it, by the engine
// itself, which is pure: a hold of two seconds, a tap after it, an even run of
// taps for what listens for a pace, a level that rises and falls.

import { createState, step, type Patch } from "../../src/core/index.ts";
import { BEATS, buildNodes, type BehaviourUse, type Registry, type Shape } from "../../src/scene/index.ts";
import { isCount } from "../vocabulary.ts";
import { el } from "./dom.ts";
import { remembers } from "./history.ts";
import { kindOf, playPorts } from "./links.ts";
import { controlsOf, fedBy } from "./motion-links.ts";

/** What plays a motion: a scene's input by its shape, or another motion, which comes and goes. */
export type Heard = Shape | "motion";

/** A motion run on an example. */
export interface Run {
  readonly seconds: number;
  readonly dt: number;
  /** What it gives at each step. */
  readonly output: readonly number[];
  /** Each thing that plays it, by its reference, and what that gave. */
  readonly lanes: readonly { readonly from: string; readonly heard: Heard; readonly values: readonly number[] }[];
}

const DT = 1 / 60;
const LONGEST = 10;
/** Beats a minute, for what goes by the beat. */
const TEMPO_SHOWN = 120;
/** When the example begins, how long it holds, and how long after that it taps. */
const [BEGINS, HOLDS, AFTER] = [0.4, 2, 1.2];
/** Those that listen for an even pace. */
const paced = (behaviour: string): boolean => ["swing", "leads"].includes(kindOf(behaviour)) || remembers(behaviour) !== undefined;

/** What `heard` gives at `t`, its taps at `taps`. */
function given(heard: Heard, t: number, taps: readonly number[]): number {
  if (heard === "moment") return taps.some((tap) => Math.abs(t - tap) < DT / 2) ? 1 : 0;
  const since = t - BEGINS;
  if (heard === "span") return since >= 0 && since < HOLDS ? 1 : 0;
  if (heard === "level") return Math.max(0, Math.min(1, since, HOLDS + 1 - since));
  if (heard === "motion") return 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3);
  return since >= 0 && since < 3 ? Math.sin((2 * Math.PI * since) / 3) : 0;
}

const runs = new Map<string, Run>();
/** `use` run alone, giving `out`, played by an example of each thing that plays it. */
export function runOver(use: BehaviourUse, out: string, registry: Registry, heardOf: (from: string) => Heard): Run {
  const controls = controlsOf(use, registry);
  const sources = [...new Set(controls.flatMap(({ port }) => fedBy(use, port).map(({ from }) => from)))].filter((from) => !isCount(from)).map((from) => ({ from, heard: heardOf(from) }));
  const key = JSON.stringify([use.behaviour, use.in, use.adds, use.knobs, out, sources, registry.expressions?.[use.behaviour]?.label]);
  const was = runs.get(key);
  if (was !== undefined) return was;

  const lasts = sources.some(({ heard }) => heard !== "moment");
  const first = lasts ? BEGINS + HOLDS + AFTER : BEGINS;
  const taps = !sources.some(({ heard }) => heard === "moment") ? [] : paced(use.behaviour) ? [0, 1, 2, 3, 4].map((k) => first + k * 0.5) : [first];
  // What follows a property is given as far as that goes from its middle.
  const knob = (name: string): number | undefined => {
    const value = use.knobs?.[name] ?? registry.expressions?.[use.behaviour]?.knobs?.[name]?.default;
    return typeof value === "number" ? value : undefined;
  };
  const [middle, range] = kindOf(use.behaviour) === "follows" ? [knob("middle") ?? 0, knob("range") ?? 1] : [0, 1];
  const fed = controls.map((control) => ({ control, by: fedBy(use, control.port) }));
  // What comes with a tap or a finger (where it is, whether it is on a thing) is so from the first, and is no lane of its own.
  const ports = playPorts(use.behaviour);
  const beside = new Set(sources.filter(({ from, heard }) => (heard === "level" || heard === "direction") && Object.entries(use.in ?? {}).some(([port, by]) => by === from && !ports.includes(port))).map(({ from }) => from));
  const at = (from: string, heard: Heard, t: number): number => (!beside.has(from) ? given(heard, t, taps) : heard === "level" ? 1 : Math.cos((2 * Math.PI * Math.max(0, t - BEGINS)) / 3));
  const held = Object.fromEntries(Object.entries(use.in ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
  const patch: Patch = {
    properties: {}, links: [],
    nodes: buildNodes({ it: { expression: use.behaviour, in: { ...held, ...Object.fromEntries(fed.filter(({ by }) => by.length > 0).map(({ control: { port } }) => [port, `given.${port}`])) }, ...(use.knobs === undefined ? {} : { knobs: use.knobs }) } }, registry),
  };
  const state = createState(patch);
  const output: number[] = [];
  const lanes = sources.filter(({ from }) => !beside.has(from)).map(({ from, heard }) => ({ from, heard, values: [] as number[] }));
  const steps = Math.round((LONGEST + 4) / DT);
  for (let k = 0; k < steps; k++) {
    const now = new Map(sources.map(({ from, heard }) => [from, at(from, heard, k * DT)]));
    for (const lane of lanes) lane.values.push(now.get(lane.from)!);
    const inputs = Object.fromEntries(fed.filter(({ by }) => by.length > 0).map(({ control, by }) => [`given.${control.port}`, (typeof use.in?.[control.port] === "string" ? 0 : control.value) + by.reduce((sum, { from, amount }) => sum + amount * (middle + range * (now.get(from) ?? 0)), 0)]));
    // The scene's beat goes on by itself, at two bars in what is shown.
    for (const { control: { port }, by } of fed) for (const { from } of by) if (isCount(from)) inputs[`given.${port}`] = from === BEATS ? (k * DT * TEMPO_SHOWN) / 60 : TEMPO_SHOWN;
    step(patch, state, inputs, DT);
    output.push(state.nodes[`it.${out}`]?.output ?? 0);
  }

  // Until it has come to rest; what never does, long enough to see it go round.
  const ends = Math.max(taps.at(-1) ?? 0, lasts ? BEGINS + HOLDS : 0);
  const last = output.at(-1)!;
  const far = Math.max(...output) - Math.min(...output);
  let settled = output.length - 1;
  while (settled >= 0 && Math.abs(output[settled]! - last) <= 0.02 * far) settled--;
  const rested = settled * DT;
  const period = knob("period");
  const wanted = sources.length === 0 ? (period === undefined ? 4 : 2 * period) : rested > LONGEST ? Math.max(ends + 3, 6) : Math.max(rested, ends) + 0.4;
  const seconds = Math.max(1, Math.min(LONGEST, wanted));
  const count = Math.round(seconds / DT) + 1;
  const run: Run = { seconds, dt: DT, output: output.slice(0, count), lanes: lanes.map((lane) => ({ ...lane, values: lane.values.slice(0, count) })) };
  if (runs.size > 40) runs.delete(runs.keys().next().value!);
  runs.set(key, run);
  return run;
}

/** What a motion moves, for its numbers. */
export interface Moved {
  /** Where it rests, and what it can be. */
  readonly rest: number;
  readonly min?: number;
  readonly max?: number;
  readonly unit: string;
}

/** What `moved` is at each step of `run`, moved by `amount`. */
export const valuesOver = (run: Run, { rest, min = -Infinity, max = Infinity }: Moved, amount: number): number[] => run.output.map((out) => Math.max(min, Math.min(max, rest + amount * out)));

/** A number as its label says it, no finer than can be told apart over `far`. */
export function said(value: number, far: number, unit: string): string {
  const places = far >= 20 ? 0 : far >= 2 ? 1 : 2;
  return `${+value.toFixed(places)}${unit}`;
}

const NS = "http://www.w3.org/2000/svg";
const [WIDE, HIGH] = [300, 56];

/** The timeline of a link: `run` as it moves `moved`. `set` draws it for another amount, as its slider is dragged. */
export function timeline(run: Run, moved: Moved, amount: number, name: string, called: (from: string) => { readonly label: string; readonly colour: string }): { readonly element: HTMLElement; readonly set: (amount: number) => void } {
  const x = (k: number) => ((k * run.dt) / run.seconds) * WIDE;
  const svg = (tag: string, attributes: Record<string, string>) => {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  const plot = (high: number, ...inside: Element[]) => {
    const box = svg("svg", { viewBox: `0 0 ${WIDE} ${high}`, preserveAspectRatio: "none", "aria-hidden": "true" });
    box.append(...inside);
    return box;
  };
  const line = svg("path", { class: "over-line" });
  const rests = svg("line", { class: "over-rest", x1: "0", x2: `${WIDE}` });
  const [top, foot] = [el("span", ""), el("span", "")];
  const element = el("div", "over-time");
  element.setAttribute("role", "img");
  const set = (next: number) => {
    const values = valuesOver(run, moved, next);
    const [low, high] = [Math.min(moved.rest, ...values), Math.max(moved.rest, ...values)];
    const far = high - low;
    const y = (value: number) => (far < 1e-9 ? HIGH - 3 : HIGH - 3 - ((value - low) / far) * (HIGH - 6));
    line.setAttribute("d", values.map((value, k) => `${k === 0 ? "M" : "L"}${x(k).toFixed(1)},${y(value).toFixed(1)}`).join(""));
    rests.setAttribute("y1", `${y(moved.rest)}`);
    rests.setAttribute("y2", `${y(moved.rest)}`);
    top.textContent = far < 1e-9 ? "" : said(high, far, moved.unit);
    foot.textContent = said(low, far, moved.unit);
    element.setAttribute("aria-label", `${name} over ${+run.seconds.toFixed(1)} seconds: from ${said(low, far, moved.unit)} to ${said(high, far, moved.unit)}`);
  };
  set(amount);
  element.append(el("div", "over-ends", top, foot), plot(HIGH, rests, line));
  for (const { from, heard, values } of run.lanes) {
    const { label, colour } = called(from);
    const marks = heard === "moment"
      ? values.flatMap((value, k) => (value > 0 ? [svg("rect", { x: `${x(k) - 1.5}`, y: "0", width: "3", height: "10", rx: "1" })] : []))
      : [svg("path", { d: `M0,10${values.map((value, k) => `L${x(k).toFixed(1)},${(heard === "direction" ? 5 - 5 * value : 10 - 10 * value).toFixed(1)}`).join("")}L${WIDE},10Z` })];
    const lane = plot(10, ...marks);
    lane.setAttribute("class", "over-lane");
    lane.style.setProperty("--c", colour);
    element.append(el("span", "over-by", label), lane);
  }
  const every = run.seconds > 6 ? 2 : run.seconds < 2 ? 0.5 : 1;
  const ticks = el("div", "over-ticks");
  for (let t = 0; t <= run.seconds * 0.96; t += every) {
    const tick = el("span", "", t === 0 ? "0" : `${t} s`);
    tick.style.left = `${(t / run.seconds) * 100}%`;
    ticks.append(tick);
  }
  element.append(ticks);
  return { element, set };
}
