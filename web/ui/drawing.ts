// How a line draws itself (docs/mockups/draw-lines.html): a stroke, a ring, a
// line or a path shows from one part of its length to another, at rest and once
// touched, and a motion takes it between the two. Ways ready made to press; then
// two pictures of the line, at rest and touched, with a handle at each end; what
// plays it and where it goes after; and a picture each for its time, its stay,
// its trail, its taper and its run. It is shown in place of the values it sets
// (web/ui/focus.ts), and the one of its two pictures chosen is how the scene
// holds the shape, with the same two handles on it (web/main.ts).
//
// It knows no motion by name: one whose definition says it `draws` (src/scene/expression.ts).
//
//   at rest    where the values are: the component's own
//   touched    how far the motion moves each: its moves
//   trail      how long a group's copies wait for one another: the group's reach
//
// The helpers at the top are pure, for the tests; the rest builds DOM.

import { componentProperties, isArrangement, isBehaviour, withProperty, type BehaviourMove, type BehaviourUse, type Drawing, type Draws, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import { calm } from "./motion.ts";
import { svg as S, el } from "./dom.ts";
import { dragged, near, picture, pulled } from "./endings.ts";
import type { Knob } from "./entity-graph.ts";
import { freshRack, unlink } from "./links.ts";
import { heldIn, numberControl } from "./number.ts";
import { withReach } from "./reach.ts";
import { reveal } from "./shell.ts";

// ---------------------------------------------------------------- pure

export const START = "strokeStart";
export const END = "strokeEnd";
const SHIFT = "strokeShift";
const TAPER = "strokeTaper";
/** The values this is in place of, where it is shown. */
export const DRAWN_KEYS: readonly string[] = [START, END, SHIFT, TAPER];

export type By = "tap" | "hold" | "drag";
export type Pose = "rest" | "touched";
type Ends = readonly [number, number];
/** How a line draws itself: a way ready made, and what plays it. */
export interface Line extends Drawing {
  readonly by: By;
  /** Seconds between one of a group's copies and the next; undefined where there is only one, or its order is another's. */
  readonly trail?: number;
}
/** The scene's inputs that play it. */
export interface PlayedBy {
  readonly moment: string;
  readonly span: string;
  readonly finger: { readonly on: string; readonly across: string; readonly up: string };
}
/** What a finger draws it by: round it, out from where it starts, or across it, and how far that is, in px. */
export interface Followed {
  readonly way: 1 | 2 | 3;
  readonly long: number;
}

/** The most seconds between two copies. */
export const MOST_TRAIL = 0.15;
const ORDER = "u";
const round = (v: number, step = 1000) => Math.round(v * step) / step;
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));

/** The motion that draws in a registry, by its name. */
function drawer(registry: Registry): readonly [string, Draws] | undefined {
  const found = Object.entries(registry.expressions ?? {}).find(([, { draws }]) => draws !== undefined);
  return found === undefined ? undefined : [found[0], found[1].draws!];
}
const drawsOf = (use: BehaviourUse, registry: Registry): Draws | undefined => registry.expressions?.[use.behaviour]?.draws;
const own = (component: string) => new Set([START, END, SHIFT].map((key) => `${component}.${key}`));
/** The motion that draws `component`'s line, if one does. */
export function drawnBy(definition: EntityDefinition, component: string, registry: Registry): { readonly rack: string; readonly use: BehaviourUse; readonly draws: Draws } | undefined {
  const its = own(component);
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    if (!isBehaviour(use) || !use.moves.some(({ to }) => its.has(to))) continue;
    const draws = drawsOf(use, registry);
    if (draws !== undefined) return { rack, use, draws };
  }
  return undefined;
}

/** The group whose copies `component` is, where they can wait for one another: it, and how many there are. */
function trailed(definition: EntityDefinition, component: string): { readonly group: string; readonly count: number } | undefined {
  const use = definition.components?.[component];
  const root = use?.made === undefined || use.kind === "path" ? undefined : definition.arrangements?.[use.made];
  return root === undefined || !isArrangement(root) || typeof root.count !== "number" || root.count < 2 ? undefined : { group: use!.made!, count: root.count };
}

/** How `component`'s line draws itself, as it is written. */
export function lineOf(definition: EntityDefinition, component: string, registry: Registry): Line {
  const properties = componentProperties(definition.components![component]!, registry);
  const at = (key: string) => properties[key]?.rest ?? (key === END ? 1 : 0);
  const rest: Ends = [at(START), at(END)];
  const by = drawnBy(definition, component, registry);
  const ready = Object.values(drawer(registry)?.[1].ready ?? {})[0];
  const group = trailed(definition, component);
  if (by === undefined) return { rest, touched: rest, on: false, time: ready?.time ?? 0.8, stay: ready?.stay ?? 0.5, taper: at(TAPER), run: 0, by: "tap", ...(group === undefined ? {} : { trail: 0 }) };
  const { use, draws } = by;
  const first = Object.keys(registry.expressions![use.behaviour]!.outputs)[0];
  const moved = (key: string) => use.moves.filter(({ to, from }) => to === `${component}.${key}` && (from ?? first) === draws.drawn).reduce((sum, { scale = 1 }) => sum + scale, 0);
  const knob = (key: string) => Number(use.knobs?.[key] ?? registry.expressions![use.behaviour]!.knobs![key]!.default);
  const plays = use.in ?? {};
  const how: By = typeof plays[draws.finger] === "string" ? "drag" : typeof plays[draws.hold] === "string" ? "hold" : "tap";
  const input = plays[draws[how === "drag" ? "finger" : how]];
  const reach = group === undefined || typeof input !== "string" ? undefined : definition.arrangements![group.group]!.reach?.[input];
  const trail = group === undefined || reach?.delay !== undefined || (reach?.order !== undefined && reach.order !== ORDER) ? undefined : reach?.order === undefined ? 0 : (reach.over ?? 0) / (group.count - 1);
  return {
    rest, touched: [round(clamp(rest[0] + moved(START))), round(clamp(rest[1] + moved(END)))],
    on: knob(draws.on) > 0, time: knob(draws.time), stay: knob(draws.stay), taper: at(TAPER), run: knob(draws.runs), by: how,
    ...(trail === undefined ? {} : { trail }),
  };
}

/** Whether nothing of it shows at rest: then, drawn, it may go on and away. */
export const isEmpty = ({ rest }: Pick<Line, "rest">): boolean => rest[1] - rest[0] < 0.005;
/** `line` with an end of one of its two pictures at `to`; one taken past the other takes it along. */
export function withEnd(line: Line, pose: Pose, end: 0 | 1, to: number): Line {
  const ends = [...line[pose]] as [number, number];
  ends[end] = round(clamp(to), 100);
  if (ends[0] > ends[1]) ends[1 - end] = ends[end]!;
  const next = { ...line, [pose]: ends };
  return next.on && !isEmpty(next) ? { ...next, on: false } : next;
}
/** Whether it goes as `way` does, whatever plays it. */
export const goesAs = (line: Line, way: Drawing): boolean => line.on === way.on && [line.rest[0] - way.rest[0], line.rest[1] - way.rest[1], line.touched[0] - way.touched[0], line.touched[1] - way.touched[1], line.time - way.time, line.stay - way.stay, line.taper - way.taper, line.run - way.run].every((off) => near(off, 0));

/** `definition` with `component`'s line drawing itself as `line` says; a line that is the same at rest and touched, and does not run, has no motion for it. */
export function withLine(definition: EntityDefinition, racks: readonly string[], component: string, line: Line, played: PlayedBy, followed: Followed, registry: Registry): { readonly definition: EntityDefinition; readonly racks: readonly string[] } {
  const was = lineOf(definition, component, registry);
  const rests: readonly (readonly [string, number, number])[] = [[START, was.rest[0], line.rest[0]], [END, was.rest[1], line.rest[1]], [TAPER, was.taper, line.taper]];
  let next = definition;
  for (const [key, from, to] of rests) if (!near(from, to)) next = withProperty(next, `${component}.${key}`, { rest: round(to) }, registry);
  const by = drawnBy(next, component, registry);
  const still = near(line.rest[0], line.touched[0]) && near(line.rest[1], line.touched[1]) && line.run <= 0;
  if (still) {
    if (by === undefined) return { definition: next, racks };
    return [...own(component)].reduce((all, property) => unlink(all.definition, all.racks, by.rack, { property } as Knob), { definition: next, racks });
  }
  const known = by === undefined ? drawer(registry) : [by.use.behaviour, by.draws] as const;
  if (known === undefined) return { definition: next, racks };
  const [behaviour, draws] = known;
  const rack = by?.rack ?? freshRack(next, registry.expressions![behaviour]!.label ?? behaviour);
  const its = own(component);
  const move = (key: string, from: string, scale: number): BehaviourMove[] => (near(scale, 0) ? [] : [{ to: `${component}.${key}`, from, scale: round(scale) }]);
  const moves = [
    ...(by?.use.moves.filter(({ to }) => !its.has(to)) ?? []),
    ...move(START, draws.drawn, line.touched[0] - line.rest[0]),
    ...move(END, draws.drawn, line.touched[1] - line.rest[1]),
    // Going on, where it starts comes to where it ends.
    ...(line.on ? move(START, draws.gone, line.touched[1] - line.touched[0]) : []),
    ...(line.run > 0 ? move(SHIFT, draws.run, 1) : []),
  ];
  // What plays it is kept where it is one of its kind: a sound, rather than a tap.
  const heard = by?.use.in ?? {};
  const ports = { tap: draws.tap, hold: draws.hold, drag: draws.finger };
  const input = was.by === line.by && typeof heard[ports[line.by]] === "string" ? heard[ports[line.by]] as string : line.by === "tap" ? played.moment : line.by === "hold" ? played.span : played.finger.on;
  const { [draws.tap]: _tap, [draws.hold]: _hold, [draws.finger]: _finger, [draws.across]: _across, [draws.up]: _up, ...others } = heard;
  const given = { ...others, [ports[line.by]]: input, ...(line.by === "drag" ? { [draws.across]: played.finger.across, [draws.up]: played.finger.up } : {}) };
  const { [draws.drag]: _drag, [draws.long]: _long, [draws.on]: _on, [draws.runs]: _runs, ...kept } = by?.use.knobs ?? {};
  const knobs = {
    ...kept, [draws.time]: round(line.time), [draws.stay]: round(line.stay),
    ...(line.on ? { [draws.on]: 1 } : {}), ...(line.run > 0 ? { [draws.runs]: round(line.run) } : {}),
    ...(line.by === "drag" ? { [draws.drag]: followed.way, [draws.long]: round(clamp(followed.long, 1, 2000), 10) } : {}),
  };
  const use: BehaviourUse = { ...(by?.use ?? { on: component }), behaviour, in: given, knobs, moves };
  next = { ...next, racks: { ...next.racks, [rack]: use } };
  const group = trailed(next, component);
  if (group !== undefined && line.trail !== undefined) {
    // Its copies wait for what plays it now, and for what did no more.
    const old = was.by === line.by ? undefined : heard[ports[was.by]];
    const set = (of: EntityDefinition, name: string, trail: number) => {
      const reach = of.arrangements![group.group]!.reach?.[name];
      if (reach?.delay !== undefined || (reach?.order !== undefined && reach.order !== ORDER)) return of;
      const { order: _order, over: _over, ...rest } = reach ?? {};
      const said = trail > 0 ? { ...rest, order: ORDER, over: round(trail * (group.count - 1)) } : rest;
      return reach === undefined && trail <= 0 ? of : withReach(of, group.group, name, Object.keys(said).length === 0 ? undefined : said);
    };
    if (typeof old === "string" && (was.trail ?? 0) > 0) next = set(next, old, 0);
    next = set(next, input, line.trail);
  }
  return { definition: next, racks: racks.includes(rack) ? racks : [...racks, rack] };
}

/** How long a tap's whole going takes, in seconds, trailing copies and all. */
export const lastsFor = (line: Line, copies = 1): number => (line.on ? line.stay + line.time : 2 * line.time + line.stay) + (line.trail ?? 0) * (copies - 1);

// ---------------------------------------------------------------- drawing

const AMBER = "var(--c, #ffc07f)";
const FAINT = "var(--line2)";
/** A line of a picture, `tapered` to nothing at its start where asked: a wedge. */
const bar = (x: number, y: number, to: number, thick: number, taper: number): SVGElement => {
  const a = (thick / 2) * (1 - taper);
  const b = thick / 2;
  return S("path", { d: `M${x} ${y - a}L${to} ${y - b}A${b} ${b} 0 0 1 ${to} ${y + b}L${x} ${y + a}A${Math.max(a, 0.01)} ${Math.max(a, 0.01)} 0 0 1 ${x} ${y - a}Z`, fill: AMBER });
};
const eased = (x: number) => {
  const t = clamp(x);
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
};
/** What of a line `way` shows, `t` seconds after it is touched. */
export function shownAt(way: Drawing, t: number): Ends {
  const there = eased(t / way.time);
  const back = way.on ? 0 : eased((t - way.time - way.stay) / way.time);
  const gone = way.on ? eased((t - way.stay) / way.time) : 0;
  const k = there * (1 - back);
  const [a, b] = [0, 1].map((i) => way.rest[i]! + (way.touched[i]! - way.rest[i]!) * k) as [number, number];
  return [a + (b - a) * gone, b];
}

export interface DrawingHooks {
  /** The component whose line it is. */
  readonly component: string;
  readonly definition: () => EntityDefinition;
  readonly racks: () => readonly string[];
  readonly registry: Registry;
  readonly played: PlayedBy;
  readonly followed: () => Followed;
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** Play it: by what plays it, held for `seconds`; it is at rest again `whole` seconds from now. */
  readonly play: (by: By, input: string, seconds: number, whole: number) => void;
  /** Which of its two pictures the scene holds it in. */
  readonly pose: () => Pose;
  readonly setPose: (pose: Pose) => void;
}
export interface DrawingBlock {
  readonly element: HTMLElement;
}
type What = "time" | "stay" | "trail" | "taper" | "run";
const RANGES: Readonly<Record<What, readonly [number, number, string]>> = { time: [0.1, 2.5, " s"], stay: [0, 2, " s"], trail: [0, MOST_TRAIL, " s"], taper: [0, 1, ""], run: [0, 1.5, " /s"] };
/** Which number is open, kept as the drawer is made again. */
const openOf = new Map<string, What>();

/** The pictures of how a component's line draws itself. */
export function drawing(hooks: DrawingHooks): DrawingBlock {
  const { component, registry, played } = hooks;
  const ready = drawnBy(hooks.definition(), component, registry)?.draws.ready ?? drawer(registry)?.[1].ready ?? {};
  let now = lineOf(hooks.definition(), component, registry);
  const draws: (() => void)[] = [];
  const draw = () => draws.forEach((one) => one());
  const copies = () => trailed(hooks.definition(), component)?.count ?? 1;
  const put = (next: Line) => {
    const made = withLine(hooks.definition(), hooks.racks(), component, next, played, hooks.followed(), registry);
    if (hooks.change(made.definition, made.racks) === undefined) now = lineOf(hooks.definition(), component, registry);
    draw();
  };
  const play = () => {
    const by = drawnBy(hooks.definition(), component, registry);
    const input = by?.use.in?.[now.by === "tap" ? by.draws.tap : now.by === "hold" ? by.draws.hold : by.draws.finger];
    if (typeof input === "string") hooks.play(now.by, input, now.time + now.stay, lastsFor(now, copies()) + (now.by === "hold" && now.on ? now.time + now.stay : 0));
  };
  /** Played over and over while a number is dragged. */
  const playing = () => {
    let timer = 0;
    const again = () => {
      play();
      timer = window.setTimeout(again, 1000 * Math.min(lastsFor(now, copies()) + 0.25, 6));
    };
    again();
    return () => clearTimeout(timer);
  };
  const root = el("div", "endings drawing");

  // Ready made, each going round a ring as it goes.
  const sets = el("div", "end-ready");
  const rings: { readonly way: Drawing; readonly arc: SVGElement }[] = [];
  for (const [label, way] of Object.entries(ready)) {
    const arc = S("circle", { cx: 18, cy: 18, r: 14, pathLength: 1, stroke: "currentColor", "stroke-width": 2.6, "stroke-linecap": "round", transform: "rotate(-90 18 18)" });
    const face = S("svg", { class: "end-plot", viewBox: "0 0 36 36", "aria-hidden": "true" }, S("circle", { cx: 18, cy: 18, r: 14, stroke: FAINT, "stroke-width": 1 }), arc);
    const b = el("button", "", face, el("span", "", label));
    b.type = "button";
    b.dataset.key = `drawing:${component}:${label}`;
    rings.push({ way, arc });
    draws.push(() => b.setAttribute("aria-pressed", String(goesAs(now, way))));
    b.addEventListener("click", () => {
      put({ ...way, by: now.by, ...(now.trail === undefined ? {} : { trail: now.trail }) });
      play();
    });
    sets.append(b);
  }
  const turn = (seconds: number) => rings.forEach(({ way, arc }) => {
    const [a, b] = shownAt(way, seconds % (2 * way.time + way.stay + 0.7));
    const from = way.run > 0 ? (a + seconds * way.run * 1.6) % 1 : a;
    arc.setAttribute("stroke-dasharray", `${Math.max(b - a, 0).toFixed(4)} ${(1 - Math.max(b - a, 0)).toFixed(4)}`);
    arc.setAttribute("stroke-dashoffset", (-from).toFixed(4));
    // A round end of no length is a dot.
    arc.setAttribute("opacity", b - a < 0.003 ? "0" : "1");
  });
  if (!calm()) {
    const began = performance.now();
    const go = (at: number) => {
      if (began + 500 < at && !root.isConnected) return;
      turn((at - began) / 1000);
      requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }
  // Still, each is as it is on its way.
  rings.forEach(({ way }) => turn(way.time * 0.55));

  // The line at rest and touched, an end to drag at each end of what shows.
  const [W, H, LEFT] = [160, 44, 22];
  const long = W - 2 * LEFT;
  const ends = el("div", "draw-ends");
  for (const [pose, label] of [["rest", "At rest"], ["touched", "Touched"]] as const) {
    const face = S("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
    const said = el("em", "");
    const handles = ([0, 1] as const).map((end) => {
      const handle = el("span", `draw-handle${end === 0 ? " start" : ""}`);
      handle.tabIndex = 0;
      handle.dataset.key = `drawing:${component}:${pose}:${end}`;
      handle.setAttribute("role", "slider");
      handle.setAttribute("aria-label", `${label}: ${end === 0 ? "start" : "end"}`);
      handle.setAttribute("aria-valuemin", "0");
      handle.setAttribute("aria-valuemax", "100");
      handle.addEventListener("keydown", (event) => {
        const way = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 0;
        if (way === 0) return;
        event.preventDefault();
        hooks.setPose(pose);
        put(withEnd(now, pose, end, now[pose][end] + way * 0.02));
      });
      return handle;
    });
    const room = el("div", "draw-room");
    room.append(face, ...handles);
    const box = el("div", "draw-end", room, el("b", "", label), said);
    box.dataset.pose = pose;
    draws.push(() => {
      const [a, b] = now[pose];
      box.classList.toggle("on", hooks.pose() === pose);
      face.replaceChildren(S("path", { d: `M${LEFT} ${H / 2}H${W - LEFT}`, stroke: FAINT, "stroke-width": 2, "stroke-linecap": "round" }), ...(b - a < 0.005 ? [] : [bar(LEFT + a * long, H / 2, LEFT + b * long, 6, now.taper)]));
      said.textContent = `${Math.round(a * 100)} – ${Math.round(b * 100)}`;
      // Two at one place stand apart, so each can be taken.
      const aside = b - a < 0.2 ? (0.2 - (b - a)) / 2 : 0;
      handles.forEach((handle, end) => {
        handle.style.left = `${(100 * (LEFT + (now[pose][end as 0 | 1] + (end === 0 ? -aside : aside)) * long)) / W}%`;
        handle.setAttribute("aria-valuenow", String(Math.round(now[pose][end as 0 | 1] * 100)));
      });
    });
    box.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rail = room.getBoundingClientRect();
      const spots = handles.map((handle) => {
        const at = handle.getBoundingClientRect();
        return at.left + at.width / 2;
      });
      const end = Math.abs(event.clientX - spots[0]!) < Math.abs(event.clientX - spots[1]!) ? 0 : 1;
      const from = now[pose][end];
      const choose = () => {
        hooks.setPose(pose);
        draw();
      };
      dragged(box, event, () => {
        choose();
        box.classList.add("drag");
        return () => box.classList.remove("drag");
      }, (e) => put(withEnd(now, pose, end, from + (e.clientX - event.clientX) / ((rail.width * long) / W))), () => {}, choose);
    });
    ends.append(box);
  }

  // What plays it, and where it goes after.
  const choice = <T extends string | boolean>(name: string, all: readonly (readonly [T, string])[], is: () => T, off: (one: T) => boolean, to: (one: T) => Line) => {
    const group = el("div", "slot-same", ...all.map(([one, label]) => {
      const b = el("button", "", label);
      b.type = "button";
      b.dataset.key = `drawing:${component}:${label}`;
      draws.push(() => {
        b.setAttribute("aria-pressed", String(is() === one));
        b.disabled = off(one);
      });
      b.addEventListener("click", () => {
        put(to(one));
        play();
      });
      return b;
    }));
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", name);
    return group;
  };
  const choices = el("div", "draw-choices",
    choice<By>("Played by", [["tap", "Tap"], ["hold", "Hold"], ["drag", "Drag"]], () => now.by, () => false, (by) => ({ ...now, by })),
    choice<boolean>("Then", [[false, "Goes back"], [true, "Goes on"]], () => now.on, (on) => on && !isEmpty(now), (on) => ({ ...now, on })));

  // A picture each of its numbers, dragged.
  const H2 = 48;
  const faces: Readonly<Record<What, () => SVGElement>> = {
    time: () => pace("time"),
    stay: () => pace("stay"),
    trail: () => picture(H2, ...Array.from({ length: 4 }, (_, i) => {
      const y = 10 + i * 9;
      return S("path", { d: `M10 ${y}H${(10 + 80 * clamp(0.95 - (i * (now.trail ?? 0)) / MOST_TRAIL * 0.27)).toFixed(1)}`, stroke: [AMBER, "#ff8f99", "#b99bff", "#86b6ff"][i]!, "stroke-width": 2.4, "stroke-linecap": "round" });
    })),
    taper: () => S("svg", { class: "end-plot", viewBox: `0 0 100 ${H2}`, "aria-hidden": "true" }, bar(14, H2 / 2, 84, 9, now.taper)),
    run: () => {
      const far = (now.run / RANGES.run[1]) * 0.8;
      const a = far * 2 * Math.PI;
      const ring = { cx: 50, cy: H2 / 2, r: 15 };
      return S("svg", { class: "end-plot", viewBox: `0 0 100 ${H2}`, "aria-hidden": "true" }, S("circle", { ...ring, stroke: FAINT, "stroke-width": 1 }), ...(far <= 0 ? [] : [
        S("circle", { ...ring, pathLength: 1, stroke: AMBER, "stroke-width": 2.4, "stroke-dasharray": `${far} 1`, transform: `rotate(-90 50 ${H2 / 2})` }),
        S("circle", { cx: 50 + Math.sin(a) * 15, cy: H2 / 2 - Math.cos(a) * 15, r: 3.5, fill: AMBER, stroke: "none" }),
      ]));
    },
  };
  /** How much of it shows over time, and the stretch of that which `what` is. */
  const pace = (what: "time" | "stay"): SVGElement => {
    const seconds = Math.max(3.4, 2 * now.time + now.stay + 0.3);
    const shows = (t: number) => eased(t / now.time) - eased((t - (now.on ? now.stay : now.time + now.stay)) / now.time);
    const part = (from: number, to: number, stroke: string, wide: number) => S("path", { stroke, "stroke-width": wide, "stroke-linecap": "round", d: `M${Array.from({ length: 41 }, (_, i) => {
      const t = from + ((to - from) * i) / 40;
      return `${(6 + (88 * t) / seconds).toFixed(1)} ${(H2 - 8 - shows(t) * (H2 - 18)).toFixed(1)}`;
    }).join("L")}` });
    const go = now.on ? now.stay : now.time + now.stay;
    return picture(H2, part(0, seconds, "#4a5075", 1.6), what === "time" ? part(0, now.time, AMBER, 2.8) : part(Math.min(now.time, go), Math.max(now.time, go), AMBER, 2.8));
  };
  const tiles = el("div", "end-tiles drawing-tiles");
  const opened = el("div", "end-opened controls");
  const rows = new Map<What, HTMLElement>();
  const show = (what: What | undefined) => {
    if (what === undefined) openOf.delete(component);
    else openOf.set(component, what);
    opened.replaceChildren(...(what === undefined ? [] : [rows.get(what)!]));
    for (const tile of tiles.children) (tile as HTMLElement).setAttribute("aria-expanded", String((tile as HTMLElement).dataset.end === what));
  };
  for (const what of Object.keys(RANGES) as What[]) {
    const value = now[what];
    if (value === undefined) continue;
    const [min, max, unit] = RANGES[what];
    const row = numberControl({
      label: what, key: `drawing:${component}:${what}`, value: Math.min(Math.max(value, min), max), scale: { min, max },
      head: [el("span", "num-name", what)], home: what === "time" ? 0.8 : what === "stay" ? 0.5 : 0,
      set: (v) => {
        if (v < min) return `at least ${min}`;
        if (v > max) return `at most ${max}`;
        put({ ...now, [what]: v });
        return undefined;
      },
    }).element;
    rows.set(what, row);
    const held = heldIn(row);
    const said = el("b", "");
    const level = el("i", "value-level");
    const tile = el("button", "end-tile", el("span", "end-picture"), el("small", "", what), said, level);
    tile.type = "button";
    tile.dataset.end = what;
    tile.dataset.key = `drawing:${component}:tile:${what}`;
    draws.push(() => {
      const is = now[what] ?? 0;
      said.textContent = `${is.toFixed(2)}${unit}`;
      tile.setAttribute("aria-label", `${what}, ${said.textContent}`);
      level.style.width = `${100 * clamp((is - min) / (max - min))}%`;
      tile.firstElementChild!.replaceChildren(faces[what]());
    });
    const open = () => {
      show(openOf.get(component) === what ? undefined : what);
      if (opened.childElementCount > 0) reveal(opened);
    };
    if (held !== undefined) pulled(tile, held, playing, draw, open);
    tile.addEventListener("click", (event) => event.detail === 0 && open());
    tiles.append(tile);
  }
  root.append(sets, ends, choices, tiles, opened);
  draw();
  const was = openOf.get(component);
  show(was !== undefined && rows.has(was) ? was : undefined);
  return { element: root };
}
