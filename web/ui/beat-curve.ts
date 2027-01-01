// A motion that lands on the scene's beat, as one curve over a bar
// (docs/mockups/tempo-curves.html, docs/beat-plan.md): the motions to start
// from, the curve with its moments as points to drag, the beats of the bar
// under it to land on, which moment lands, and the shape and length of its way
// up and its way home. On a sound instead of the beat: hit-curve.ts. A length is in beats, or at its natural speed, in
// seconds, the same whatever the tempo.
//
// It writes the knobs of the library's `beatCurve` (src/library/expressions)
// and knows no motion by name: what has `lands` in its definition is shown so.
// The helpers at the top are pure, for the tests; the rest builds DOM.

import { CURVES, createState, step, type Curve } from "../../src/core/index.ts";
import { BEATS, TEMPO, buildNodes, type BehaviourUse, type ExpressionDefinition, type Json, type Registry } from "../../src/scene/index.ts";
import { icon } from "./icons.ts";
import { el } from "./dom.ts";

// ---------------------------------------------------------------- pure

/** A curve on the beat, as its editor holds it: its knobs, over one bar. */
export interface OnBeat {
  readonly up: Curve;
  readonly home: Curve;
  /** Seconds each way takes at its natural speed. */
  readonly upTime: number;
  readonly homeTime: number;
  /** Beats each takes instead; 0, its seconds. */
  readonly upBeats: number;
  readonly homeBeats: number;
  /** 0 as it leaves, 1 its peak, 2 home, and between. */
  readonly lands: number;
  readonly shakes: number;
  /** The beats of the bar it lands on, from 0, in order. */
  readonly on: readonly number[];
}
export type Way = "up" | "home";
export type Moment = "leaves" | "fastest" | "peak" | "home";
export const MOMENTS: readonly Moment[] = ["leaves", "fastest", "peak", "home"];

/** The shapes a way may have. */
export const WAYS: Readonly<Record<Way, readonly (readonly [Curve, string])[]>> = {
  up: [["easeOut", "Quick"], ["arc", "Arc"], ["snap", "Snap"]],
  home: [["easeOut", "Fade"], ["arc", "Arc"], ["drop", "Hold"]],
};
/** Lengths a way is stepped through, in beats; and the least and most one is dragged to. */
const LENGTHS = [0.25, 0.5, 1, 1.5, 2, 3, 4];
const LEAST = 0.1;

const mod = (x: number, by: number) => x - Math.floor(x / by) * by;
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
const tidy = (x: number) => +x.toFixed(4);

/** `use` as its editor holds it, in a bar of `bar` beats. */
export function onBeatOf(use: Pick<BehaviourUse, "knobs">, { knobs = {} }: ExpressionDefinition, bar: number): OnBeat {
  const get = (key: string) => use.knobs?.[key] ?? knobs[key]!.default;
  const on: number[] = [];
  for (const { at } of get("beats") as unknown as readonly { readonly at: number }[]) {
    const beat = tidy(mod(at, bar));
    if (!on.some((one) => near(one, beat))) on.push(beat);
  }
  const number = (key: string) => Number(get(key));
  return {
    up: get("up") as Curve, home: get("home") as Curve, upTime: number("upTime"), homeTime: number("homeTime"),
    upBeats: number("upBeats"), homeBeats: number("homeBeats"), lands: number("lands"), shakes: number("shakes"), on: on.sort((a, b) => a - b),
  };
}
/** Its knobs, for a bar of `bar` beats: told over two bars, so one still on its way home as a bar ends goes on into the next. */
export function knobsOf({ on, ...rest }: OnBeat, bar: number): Record<string, Json> {
  return { ...rest, every: 2 * bar, beats: [...on, ...on.map((at) => at + bar)].map((at) => ({ at })) };
}

/** Beats each way takes at `bpm`: as long as half of what it goes round in at most, a bar. */
export const lengths = (it: OnBeat, bpm: number, bar: number): Record<Way, number> => ({
  up: Math.min(bar, it.upBeats || (it.upTime * bpm) / 60),
  home: Math.min(bar, it.homeBeats || (it.homeTime * bpm) / 60),
});
/** Beats from where it leaves to the place `at` along it. */
export const comes = (at: number, { up, home }: Record<Way, number>): number => (at <= 1 ? at * up : up + (at - 1) * home);
/** How far it is from rest at the place `at` along it. */
export const farAt = ({ up, home }: Pick<OnBeat, "up" | "home">, at: number): number => (at <= 1 ? CURVES[up](at) : 1 - CURVES[home](at - 1));

/** Where a curve is steepest, in tenths of it, and how steep. */
export function steepest(curve: Curve): { readonly at: number; readonly by: number } {
  let best = { at: 0, by: 0 };
  for (let k = 0; k <= 90; k++) {
    const by = Math.abs(CURVES[curve](k / 100 + 0.1) - CURVES[curve](k / 100));
    if (by > best.by + 1e-9) best = { at: k / 100 + 0.05, by };
  }
  return best;
}
/** Where each of its moments is along it. Where it moves fastest is on the way up, unless the way home is clearly faster. */
export function momentsOf(it: OnBeat, bpm: number, bar: number): Readonly<Record<Moment, number>> {
  const long = lengths(it, bpm, bar);
  const [up, home] = [steepest(it.up), steepest(it.home)];
  return { leaves: 0, fastest: tidy(up.by / long.up >= (0.8 * home.by) / long.home ? up.at : 1 + home.at), peak: 1, home: 2 };
}
/** Which moment lands. */
export const landing = ({ lands }: Pick<OnBeat, "lands">): Moment => (lands === 0 ? "leaves" : lands === 1 ? "peak" : lands === 2 ? "home" : "fastest");
/** `next`, where it moves fastest found again if that is what lands. */
const resettled = (next: OnBeat, bpm: number, bar: number): OnBeat => (landing(next) === "fastest" ? { ...next, lands: momentsOf(next, bpm, bar).fastest } : next);

/** The shortest time between two it lands on. */
const gapOf = (on: readonly number[], bar: number) => Math.min(...on.map((at, i) => (on[i + 1] ?? on[0]! + bar) - at));

/** At its natural speed where there is room for it, else as long as it can be and be home before it leaves again. */
function roomy(it: OnBeat, bpm: number, bar: number): OnBeat {
  const gap = gapOf(it.on, bar);
  const own = lengths({ ...it, upBeats: 0, homeBeats: 0 }, bpm, bar);
  const quarters = (v: number) => Math.max(0.25, Math.floor(v * 4 + 0.01) / 4);
  const upBeats = own.up <= gap * 0.6 ? 0 : quarters(gap / 2);
  const left = gap - (upBeats || own.up);
  return { ...it, upBeats, homeBeats: own.home <= left ? 0 : quarters(left) };
}
/** Each way as long as its nearest half beat (or third), so every moment is on the grid; one too quick to be is left at its natural speed. */
export function fitted(it: OnBeat, bpm: number, bar: number, unit: number): OnBeat {
  const gap = gapOf(it.on, bar);
  const own = lengths({ ...it, upBeats: 0, homeBeats: 0 }, bpm, bar);
  const to = (v: number, most: number) => (v < 0.25 && v < most ? 0 : tidy(Math.min(most, v < 0.75 * unit ? unit / 2 : Math.round(v / unit) * unit)));
  const upBeats = to(own.up, gap / 2);
  return resettled({ ...it, upBeats, homeBeats: to(own.home, gap - (upBeats || own.up)) }, bpm, bar);
}
export const natural = (it: OnBeat, bpm: number, bar: number): OnBeat => resettled({ ...it, upBeats: 0, homeBeats: 0 }, bpm, bar);
/** `it` begun again as the motion `start` is, landing as it does; `kept`, as long as it is too. */
export function started(it: OnBeat, start: Readonly<Record<string, Json>>, kept: boolean, bpm: number, bar: number): OnBeat {
  const next = { ...it, ...start } as OnBeat;
  return resettled(kept ? next : roomy(next, bpm, bar), bpm, bar);
}
/** Another shape for one way, as long as it is. */
export function shaped(it: OnBeat, way: Way, curve: Curve, bpm: number, bar: number): OnBeat {
  return resettled({ ...it, [way]: curve }, bpm, bar);
}
/** The next length up or down for one way, in beats; undefined at the end of them. */
export function stepped(it: OnBeat, way: Way, by: 1 | -1, bpm: number, bar: number): OnBeat | undefined {
  const now = lengths(it, bpm, bar)[way];
  const all = LENGTHS.filter((v) => v <= bar);
  const next = by > 0 ? all.find((v) => v > now + 0.02) : all.filter((v) => v < now - 0.02).at(-1);
  return next === undefined ? undefined : resettled({ ...it, [`${way}Beats`]: next }, bpm, bar);
}
/** `at` landed on, or no longer; always one at least. */
export function toggledAt(it: OnBeat, at: number): OnBeat {
  const left = it.on.filter((one) => !near(one, at));
  if (left.length === it.on.length) return { ...it, on: [...it.on, tidy(at)].sort((a, b) => a - b) };
  return left.length === 0 ? it : { ...it, on: left };
}
/** On the grid of `unit` beats, each beat it lands on moved to its nearest. */
export const regridded = (it: OnBeat, unit: number, bar: number): OnBeat =>
  ({ ...it, on: [...new Set(it.on.map((at) => tidy(mod(Math.round(at / unit), Math.round(bar / unit)) * unit)))].sort((a, b) => a - b) });

/**
 * A moment dragged by `by` beats, from where `it` is. The one that lands takes
 * the beat it is on (`which`, by index) with it; another stretches the way
 * between them, on the grid. `it` where it can go no further.
 */
export function draggedBy(it: OnBeat, moment: Moment, which: number, by: number, unit: number, bpm: number, bar: number): OnBeat {
  const at = it.on[which]!;
  if (moment === landing(it)) {
    const to = tidy(mod(Math.round((at + by) / unit), Math.round(bar / unit)) * unit);
    const others = it.on.filter((_, i) => i !== which);
    return others.some((one) => near(one, to)) ? it : { ...it, on: [...others, to].sort((a, b) => a - b) };
  }
  const long = lengths(it, bpm, bar);
  const place = momentsOf(it, bpm, bar)[moment];
  const from = at - comes(it.lands, long) + comes(place, long);
  // From the one that lands, in beats: the way it changes is the one between the two.
  const away = Math.round((from + by) / unit) * unit - at;
  if (Math.sign(away) !== Math.sign(place - it.lands)) return it;
  const [low, high] = [Math.min(it.lands, place), Math.max(it.lands, place)];
  const inUp = Math.min(high, 1) - Math.min(low, 1);
  const inHome = Math.max(high, 1) - Math.max(low, 1);
  // From leaving to home, both are: the way home takes it, unless it was the leaving that was dragged.
  const way: Way | undefined = inUp > 0.02 && (inHome === 0 || moment === "leaves") ? "up" : inHome > 0 ? "home" : undefined;
  if (way === undefined) return it;
  const next = way === "up" ? (Math.abs(away) - inHome * long.home) / inUp : (Math.abs(away) - inUp * long.up) / inHome;
  return next < LEAST || next > bar ? it : { ...it, [`${way}Beats`]: tidy(next) };
}

/** It over one bar, `count` values from its first beat: worked out by the motion itself, as in the scene. */
export function overBar(it: OnBeat, behaviour: string, registry: Registry, bpm: number, bar: number, count: number): number[] {
  const nodes = buildNodes({ it: { expression: behaviour, in: { beat: BEATS, tempo: TEMPO }, knobs: knobsOf(it, bar) } }, registry);
  const patch = { properties: {}, links: [], nodes };
  const state = createState(patch);
  const out = `it.${Object.keys(registry.expressions![behaviour]!.outputs)[0]!}`;
  return Array.from({ length: count }, (_, i) => {
    step(patch, state, { [BEATS]: (i / count) * bar, [TEMPO]: bpm }, 1 / 60);
    return state.nodes[out]!.output;
  });
}

const PARTS: readonly (readonly [number, string])[] = [[1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [2 / 3, "⅔"], [3 / 4, "¾"]];
/** A length in words: "1½ beats". */
export function saidBeats(v: number): string {
  const whole = Math.floor(v + 0.001);
  const part = v - whole;
  const known = PARTS.find(([size]) => near(size, part));
  const number = part < 0.01 ? `${whole}` : known !== undefined ? `${whole || ""}${known[1]}` : v.toFixed(2);
  return `${number} ${v > 1.01 ? "beats" : "beat"}`;
}
/** A place in the bar as it is counted: "3", "3&" and "3⅓". */
export function saidAt(at: number): string {
  const beat = Math.floor(at + 0.001);
  const part = at - beat;
  return `${beat + 1}${part < 0.01 ? "" : near(part, 0.5) ? "&" : PARTS.find(([size]) => near(size, part))?.[1] ?? part.toFixed(2).slice(1)}`;
}

// ---------------------------------------------------------------- the editor

export interface BeatHooks {
  /** Beats gone by in the scene, a minute, and in a bar. */
  readonly at: () => number;
  readonly bpm: () => number;
  readonly bar: () => number;
}

/** What is known of an editor besides its knobs, kept as it is drawn again: its grid, whether it was fitted, which beat was last held, how far its row of motions is scrolled. */
interface Kept { thirds: boolean; fit: boolean; held: number; scroll: number }
const kept = new Map<string, Kept>();

export const LABELS: Readonly<Record<Moment, string>> = { leaves: "Leaves", fastest: "Fastest", peak: "Peak", home: "Home" };
export const SAYS: Readonly<Record<Moment, string>> = { leaves: "Leaves", fastest: "Moves fastest", peak: "Peaks", home: "Home" };
/** A moment's mark: a square, a diamond, a dot, a house. */
export function mark(moment: Moment, x: number, y: number, r: number, className: string): string {
  const d = moment === "leaves" ? `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}Z`
    : moment === "fastest" ? `M${x} ${y - 1.35 * r}L${x + 1.35 * r} ${y}L${x} ${y + 1.35 * r}L${x - 1.35 * r} ${y}Z`
    : moment === "peak" ? `M${x - 1.1 * r} ${y}a${1.1 * r} ${1.1 * r} 0 1 0 ${2.2 * r} 0a${1.1 * r} ${1.1 * r} 0 1 0 ${-2.2 * r} 0Z`
    : `M${x - 1.2 * r} ${y + r}V${y - 0.2 * r}L${x} ${y - 1.3 * r}L${x + 1.2 * r} ${y - 0.2 * r}V${y + r}Z`;
  return `<path class="${className}" d="${d}"/>`;
}
export const drawn = (html: string): SVGElement => {
  const box = document.createElement("div");
  box.innerHTML = html;
  return box.firstElementChild as SVGElement;
};
/** A curve as a small picture. */
function picture(far: (x: number) => number, w: number, h: number): SVGElement {
  let d = "";
  // Sharp corners are met: a step where a snap jumps.
  for (let i = 0; i <= 60; i++) d += `${i === 0 ? "M" : "L"}${((i / 60) * w).toFixed(1)} ${(h * 0.72 - far(i / 60) * (h * 0.72 - 2)).toFixed(1)}`;
  return drawn(`<svg viewBox="0 -1 ${w} ${h + 2}" aria-hidden="true"><path d="${d}"/></svg>`);
}

/** A button of an editor called `name`: found again as it is drawn again, so a keyboard keeps its place. */
export function pressOf(name: string, label: string, className: string, run: () => void, ...inside: (Node | string)[]): HTMLButtonElement {
  const button = el("button", className, ...inside);
  button.type = "button";
  button.setAttribute("aria-label", `${name}: ${label}`);
  button.dataset.key = `${name}:${label}`;
  button.addEventListener("click", run);
  return button;
}
export function rowOf(name: string, label: string, className: string, ...inside: HTMLElement[]): HTMLElement {
  const group = el("div", className, ...inside);
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", `${name}: ${label}`);
  return group;
}

/** What a curve is, whatever it lands on. */
export type Shaped = Pick<OnBeat, "up" | "home" | "upTime" | "homeTime" | "shakes">;
/** What is done with the rows every curve has. */
export interface CurveHooks {
  /** Begun again as another motion is. */
  readonly start: (start: Readonly<Record<string, Json>>) => void;
  readonly lands: (moment: Moment) => void;
  readonly shape: (way: Way, curve: Curve) => void;
  readonly longer: (way: Way, by: 1 | -1) => void;
  /** How long a way is, in words. */
  readonly said: (way: Way) => string;
}
/** The rows every curve has: the motions to start from, what lands, and each way's shape and length. */
export function curveRows(name: string, it: Shaped, moment: Moment, definition: ExpressionDefinition, registry: Registry, scroll: { scroll: number }, hooks: CurveHooks): { readonly starts: HTMLElement; readonly lands: HTMLElement; readonly ways: HTMLElement } {
  const starts = rowOf(name, "starts as", "beat-starts scroll-x", ...Object.entries(definition.lands!.starts).map(([key, start]) => {
    const from = start as unknown as Shaped;
    const label = registry.expressions![key]?.label ?? key;
    const long = from.upTime + from.homeTime;
    const at = (x: number) => (x * long <= from.upTime ? (x * long) / from.upTime : 1 + (x * long - from.upTime) / from.homeTime);
    const button = pressOf(name, label, "beat-start", () => hooks.start(start),
      picture((x) => farAt(from, at(x)) * (from.shakes > 0 ? Math.cos(2 * Math.PI * 7 * x) : 1), 44, 22), label);
    const alike = from.up === it.up && from.home === it.home && from.shakes === it.shakes;
    button.setAttribute("aria-pressed", String(alike && from.upTime === it.upTime && from.homeTime === it.homeTime));
    return button;
  }));
  starts.addEventListener("scroll", () => (scroll.scroll = starts.scrollLeft), { passive: true });
  const lands = rowOf(name, "lands", "beat-lands", ...MOMENTS.map((one) => {
    const button = pressOf(name, `lands ${LABELS[one].toLowerCase()}`, "", () => hooks.lands(one), drawn(`<svg viewBox="0 0 14 14" aria-hidden="true">${mark(one, 7, 7, 4.2, "")}</svg>`), LABELS[one]);
    button.setAttribute("aria-pressed", String(one === moment));
    return button;
  }));
  const ways = el("div", "beat-ways", ...(["up", "home"] as const).map((way) => {
    const title = way === "up" ? "way up" : "way home";
    const by = (label: string, sign: string, to: 1 | -1) => pressOf(name, `${title}, ${label}`, "", () => hooks.longer(way, to), sign);
    return rowOf(name, title, "beat-way",
      el("div", "shapes", ...WAYS[way].map(([curve, label]) => {
        const button = pressOf(name, `${title}, ${label}`, "", () => hooks.shape(way, curve), picture((x) => farAt({ up: curve, home: curve }, way === "up" ? x : 1 + x), 28, 16), label);
        button.setAttribute("aria-pressed", String(it[way] === curve));
        return button;
      })),
      el("div", "long", by("shorter", "−", -1), el("span", "", el("small", "", way === "up" ? "Way up" : "Way home"), el("b", "", hooks.said(way))), by("longer", "+", 1)));
  }));
  return { starts, lands, ways };
}

/** The editor of `use`, called `name`; `set` writes its knobs. */
export function beatCurve(name: string, use: BehaviourUse, registry: Registry, hooks: BeatHooks, set: (knobs: Record<string, Json>) => void): { readonly element: HTMLElement; readonly update: () => void } {
  const definition = registry.expressions![use.behaviour]!;
  const bar = hooks.bar();
  let it = onBeatOf(use, definition, bar);
  const own: Kept = kept.get(name) ?? { thirds: it.on.some((at) => !near(mod(at, 0.5), 0) && !near(mod(at, 0.5), 0.5)), fit: false, held: 0, scroll: 0 };
  kept.set(name, own);
  const unit = () => (own.thirds ? 1 / 3 : 1 / 2);
  const columns = () => Math.round(bar / unit());
  const bpm = hooks.bpm;
  const put = (next: OnBeat) => {
    it = next;
    set({ ...use.knobs, ...knobsOf(next, bar) });
  };
  const press = (label: string, className: string, run: () => void, ...inside: (Node | string)[]) => pressOf(name, label, className, run, ...inside);
  // The curve over a bar.
  const said = el("b", "");
  const grid = press("grid", "focus-chip small", () => {
    own.thirds = !own.thirds;
    put(regridded(it, unit(), bar));
  }, own.thirds ? "Thirds" : "Halves");
  const graph = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  graph.setAttribute("class", "beat-graph");
  graph.setAttribute("role", "img");
  const needle = el("i", "beat-now");
  const plot = el("div", "beat-plot");
  plot.append(graph, needle);
  const ruler = el("div", "beat-ruler");
  ruler.style.gridTemplateColumns = `repeat(${columns()}, minmax(0, 1fr))`;
  for (let i = 0; i < columns(); i++) {
    const at = i * unit();
    const whole = near(at, Math.round(at));
    const button = press(`beat ${saidAt(at)}`, whole ? "" : "part", () => {
      own.held = 0;
      put(toggledAt(it, at));
    }, whole ? String(Math.round(at) + 1) : own.thirds ? "·" : "&");
    button.setAttribute("aria-pressed", String(it.on.some((one) => near(one, at))));
    ruler.append(button);
  }

  // Half a column of room before the first beat: each is over its own button.
  const before = () => unit() / 2;
  let wide = 0;
  let tall = 0;
  const X = (at: number) => (mod(at + before(), bar) / bar) * wide;
  const Y = (v: number) => tall * (it.shakes > 0 ? 0.5 : 0.76) - v * (tall * (it.shakes > 0 ? 0.5 : 0.76) - 12);
  let points: { readonly moment: Moment; readonly which: number; readonly x: number; readonly y: number }[] = [];
  const line = (it: OnBeat): string => {
    const count = Math.max(120, Math.round(wide * (it.shakes > 0 ? 2 : 1)));
    const values = overBar(it, use.behaviour, registry, bpm(), bar, count);
    const first = Math.round((before() / bar) * count);
    return values.map((_, i) => `${i === 0 ? "M" : "L"}${((i / count) * wide).toFixed(1)} ${Y(values[mod(i - first, count)]!).toFixed(1)}`).join("");
  };
  let drawnAt = 0;
  const draw = () => {
    wide = graph.clientWidth;
    tall = graph.clientHeight;
    if (wide === 0) return;
    drawnAt = bpm();
    const moment = landing(it);
    let html = "";
    for (let i = 0; i < columns(); i++) html += `<path class="grid${near(i * unit(), Math.round(i * unit())) ? " whole" : ""}" d="M${X(i * unit())} 0V${tall}"/>`;
    for (const at of it.on) html += `<path class="lands" d="M${X(at)} 0V${tall}"/>`;
    html += `<path class="curve" d="${line(it)}"/>`;
    const long = lengths(it, bpm(), bar);
    const places = momentsOf(it, bpm(), bar);
    points = [];
    own.held = Math.min(own.held, it.on.length - 1);
    const place = (which: Moment, at: number, k: number) => {
      const [x, y] = [X(at), Y(farAt(it, which === moment ? it.lands : places[which]))];
      points.push({ moment: which, which: k, x, y });
      // Over an edge of the bar, the rest of it is at the other.
      for (const at of [x, ...(x < 10 ? [x + wide] : x > wide - 10 ? [x - wide] : [])]) html += mark(which, at, y, which === moment ? 6.5 : 5, which === moment ? "point on" : "point");
    };
    const leaves = it.on[own.held]! - comes(it.lands, long);
    for (const one of MOMENTS) if (one !== moment) place(one, leaves + comes(places[one], long), own.held);
    it.on.forEach((at, k) => place(moment, at, k));
    graph.innerHTML = html;
    const on = it.on.map(saidAt);
    said.textContent = `${SAYS[moment]} on ${on.length > 4 ? `${on.length} places` : on.length > 1 ? `${on.slice(0, -1).join(", ")} and ${on.at(-1)!}` : on[0]!}`;
    graph.setAttribute("aria-label", said.textContent);
  };

  // A point taken hold of: the one that lands takes its beat with it, another stretches the way between. Only touched, it is what lands.
  let drag: { readonly pointer: number; readonly x: number; readonly from: OnBeat; readonly moment: Moment; readonly which: number; moved: boolean } | undefined;
  graph.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag !== undefined) return;
    const box = graph.getBoundingClientRect();
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - (event.clientX - box.left), (p.y - (event.clientY - box.top)) * 0.6);
    const best = points.reduce((a, b) => (far(b) < far(a) ? b : a), points[0]!);
    if (best === undefined || far(best) > 32) return;
    graph.setPointerCapture(event.pointerId);
    own.held = best.which;
    drag = { pointer: event.pointerId, x: event.clientX, from: it, moment: best.moment, which: best.which, moved: false };
    draw();
  });
  graph.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const by = event.clientX - drag.x;
    if (!drag.moved && Math.abs(by) < 6) return;
    drag.moved = true;
    it = draggedBy(drag.from, drag.moment, drag.which, (by / wide) * bar, unit(), bpm(), bar);
    // The one held is still held where it now is among them.
    if (drag.moment === landing(drag.from)) own.held = Math.max(0, it.on.findIndex((at) => !drag!.from.on.some((one, i) => i !== drag!.which && near(one, at))));
    draw();
  });
  graph.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { moved, moment, from } = drag;
    drag = undefined;
    if (moved) return it === from ? draw() : put(it);
    if (moment !== landing(it)) put({ ...it, lands: momentsOf(it, bpm(), bar)[moment] });
  });
  graph.addEventListener("pointercancel", () => {
    if (drag === undefined) return;
    it = drag.from;
    drag = undefined;
    draw();
  });

  const { starts, lands, ways } = curveRows(name, it, landing(it), definition, registry, own, {
    start: (start) => put(started(it, start, own.fit, bpm(), bar)),
    lands: (moment) => put({ ...it, lands: momentsOf(it, bpm(), bar)[moment] }),
    shape: (way, curve) => put(shaped(it, way, curve, bpm(), bar)),
    longer: (way, by) => {
      const next = stepped(it, way, by, bpm(), bar);
      if (next !== undefined) put(next);
    },
    said: (way) => (it[`${way}Beats`] > 0 ? saidBeats(it[`${way}Beats`]) : `${it[`${way}Time`].toFixed(2)} s`),
  });

  const speed = rowOf(name, "speed", "beat-speed",
    press("natural speed", "focus-chip", () => {
      own.fit = false;
      put(natural(it, bpm(), bar));
    }, "Natural speed"),
    press("fit to tempo", "focus-chip", () => {
      own.fit = true;
      put(fitted(it, bpm(), bar, unit()));
    }, icon("beat"), "Fit to tempo"));
  speed.children[0]!.setAttribute("aria-pressed", String(it.upBeats === 0 && it.homeBeats === 0));

  const element = el("div", "behaviour-sec beat-curve", el("div", "beat-said", said, grid), plot, ruler, starts, lands, ways, speed);
  let seen = false;
  return {
    element,
    update() {
      if (graph.clientWidth === 0) return void (seen = false);
      if (!seen) {
        seen = true;
        starts.scrollLeft = own.scroll;
      }
      // Turned on its side, or another tempo: what takes its seconds is another length.
      if (graph.clientWidth !== wide || graph.clientHeight !== tall || Math.abs(bpm() - drawnAt) > 0.5) draw();
      needle.style.transform = `translateX(${X(hooks.at()).toFixed(1)}px)`;
    },
  };
}
