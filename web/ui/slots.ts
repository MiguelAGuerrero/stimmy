// The Slots view (docs/slots-plan.md, "What the parent gives"): what a layout
// gives each of its slots, a tile a value. A value the same in every slot is a
// number; one that differs is a curve along a reading of where the slots are
// (src/scene/given.ts), drawn on a lane as a sound's levels are: dots dragged,
// the stretch between two given one of the curves by its diamond, a wave
// among them, so many times over. How late
// and how strongly each slot hears what plays the group, and which motion each
// takes, are values like the others.
//
// It reads a layout only by where its copies are, so any layout has it. The
// edits are pure functions over the group; the drawing is the lane and its rows.

import { WAVES, curveAt, curveOf, CURVES, givenEach, LOOKS, pathName, readings, REACH_OVER, waitsOf, WOBBLE, type Across, type Along, type BehaviourUse, type Curve, type CurvePoint, type EntityDefinition, type Given, type Gives, type Look, type Reach, type Registry, type Scope, type Spot } from "../../src/scene/index.ts";
import { slotsBy, type Rule } from "./compose.ts";
import { CURVE_NAMES, CURVE_PICTURES } from "./curve-pictures.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { freshRack, kindOf, MOTIONS, outputFor, useOf } from "./links.ts";
import { grab, numberControl } from "./number.ts";
import { DOES, movesOf, playing, toggled, withReach, type Does, type Heard, type Played } from "./reach.ts";

/** A value a slot is given: how it looks, or how it hears what plays the group. */
export type Value = Look | "delay" | "strength";

interface Shown {
  readonly min: number;
  readonly max: number;
  readonly rest: number | undefined;
  /** What a person reads for 1 of it, and after the number. */
  readonly per: number;
  readonly unit: string;
  /** What a curve starts as: a hill, a slope, a wave from the finger. */
  readonly start: Across;
}
const across = (along: Along, ...points: readonly (readonly [number, number])[]): Across => ({ along, points: points.map(([at, value], k) => ({ at, value, ...(k < points.length - 1 ? { curve: along === "touch" ? "linear" as const : "smooth" as const } : {}) })) });
const hill = (low: number, high: number) => across("order", [0, low], [0.5, high], [1, low]);
export const VALUES: Readonly<Record<Value, Shown>> = {
  height: { ...LOOKS.height, per: 100, unit: "%", start: hill(0.2, 1) },
  width: { ...LOOKS.width, per: 100, unit: "%", start: hill(0.4, 1) },
  turn: { ...LOOKS.turn, min: -180, max: 180, per: 1, unit: "°", start: across("order", [0, -45], [1, 45]) },
  scale: { ...LOOKS.scale, per: 1, unit: "", start: hill(0.5, 1) },
  hue: { ...LOOKS.hue, per: 1, unit: "°", start: across("order", [0, 200], [1, 320]) },
  opacity: { ...LOOKS.opacity, per: 100, unit: "%", start: hill(0.3, 1) },
  delay: { min: 0, max: 2, rest: 0, per: 1, unit: " s", start: across("touch", [0, 0], [1, 0.5]) },
  strength: { min: 0, max: 1, rest: 1, per: 100, unit: "%", start: hill(0.3, 1) },
};
/** The turn that faces what is at the top outward: none, or a quarter back for what lies pointing right. */
const facing = (lies: boolean) => (lies ? -90 : 0);
/** What a value starts from along a reading: one that goes out from somewhere is the most there, and falls away; a turn going round faces outward, `lies` what is in the slots, longer than it is high. */
export function startFor(value: Value, along: Along, lies = false): Across {
  const { start } = VALUES[value];
  if (along === "around" && value === "turn") return { along, points: [{ at: 0, value: facing(lies) }, { at: 1, value: facing(lies) + 360 }] };
  if (along === "around" && value === "hue") return { along, points: [{ at: 0, value: 0 }, { at: 1, value: 360 }] };
  const [first, most] = start.points;
  return { ...start, along, ...(start.points.length === 3 && (along === "touch" || along === "middle") ? { points: [{ ...most!, at: 0 }, { at: 1, value: first!.value }] } : {}) };
}
/** `given` along another reading: its own curve, or, one never changed, what that reading starts from. */
export const alongOther = (value: Value, given: Across, along: Along, lies = false): Across => (JSON.stringify(given.points) === JSON.stringify(startFor(value, given.along, lies).points) || closes(value, along) !== closes(value, given.along) ? startFor(value, along, lies) : { ...given, along });
/** Whether a value goes round as its reading does, so its two ends are one: a turn, around. */
const closes = (value: Value, along: Along) => along === "around" && value === "turn";
/** A curve that is one so: waves come back by themselves. */
const isClosed = (value: Value, given: Across) => closes(value, given.along) && !given.points.some((p, k) => k < given.points.length - 1 && curveOf(p) === "wave");
/** How many times round a value that closes goes, once round the slots. */
const turnsOf = (points: readonly CurvePoint[]) => Math.round(((points.at(-1)!.value - points[0]!.value) / 360) * 2) / 2;
/** One that closes going round `turns` times instead, from where it starts. */
export const turning = (points: readonly CurvePoint[], turns: number): CurvePoint[] => {
  const [from, was] = [points[0]!.value, points.at(-1)!.value - points[0]!.value];
  return points.map((p, k) => ({ ...p, value: +(k === 0 ? from : k === points.length - 1 ? from + turns * 360 : from + (was === 0 ? p.at : (p.value - from) / was) * turns * 360).toFixed(1) }));
};
/** All of a curve that closes, up or down by as much: its ends are one. */
export function shifted(points: readonly CurvePoint[], by: number, { min, max }: { readonly min: number; readonly max: number }): CurvePoint[] {
  const all = points.map((p) => p.value);
  const kept_ = Math.round(kept(by, min - Math.min(...all), max - Math.max(...all)));
  return points.map((p) => ({ ...p, value: p.value + kept_ }));
}
/** Whether the slots go round a middle that none is near: a ring, however many times round. */
export const isRound = (spots: readonly Spot[]): boolean => {
  const far = spots.map((s) => Math.hypot(s.x, s.y));
  return spots.length > 4 && Math.min(...far) > 0.25 * Math.max(...far) && goesRound(spots);
};
/** Whether there are slots all round the middle: none half a turn from the next. */
const goesRound = (spots: readonly Spot[]): boolean => {
  const at = [...new Set(readings("around", spots.filter((s) => Math.hypot(s.x, s.y) > 1e-6)).map((v) => +v.toFixed(6)))].sort((a, b) => a - b);
  return at.length > 2 && at.every((v, k) => (k === 0 ? v + 1 - at.at(-1)! : v - at[k - 1]!) < 0.5 - 1e-6);
};
/** How far a value's lane goes: a delay's to a second, and to all of it once a point of it is that late. */
const spanOf = (value: Value, given: Across): Shown => (isClosed(value, given) ? closedSpan(given.points) : value === "delay" && given.points.every((p) => p.value < 1) ? { ...VALUES.delay, max: 1 } : VALUES[value]);
/** A turn that goes round has room for where it starts as well as for all of that. */
const closedSpan = (points: readonly CurvePoint[]): Shown => {
  const by = 360 * turnsOf(points);
  return { ...VALUES.turn, min: -270 + Math.min(0, by), max: 270 + Math.max(0, by) };
};
const LOOK_NAMES = Object.keys(LOOKS) as Look[];
/** What a motion moves, as the value it is a motion of. */
const MOVES: Readonly<Partial<Record<Value, Does>>> = { height: "height", width: "width", turn: "turn", scale: "swell", hue: "colour", opacity: "opacity" };
const DOES_NAMES: Readonly<Partial<Record<Does, string>>> = { swell: "scale", colour: "hue" };

const ALONG_NAMES: Readonly<Record<Along, { readonly label: string; readonly ends?: readonly [string, string] }>> = {
  order: { label: "order", ends: ["first", "last"] },
  touch: { label: "from touch", ends: ["touched", "farthest"] },
  around: { label: "around", ends: ["top", "top"] },
  middle: { label: "from middle", ends: ["middle", "farthest"] },
  across: { label: "across", ends: ["left", "right"] },
  down: { label: "down", ends: ["top", "bottom"] },
  chance: { label: "chance" },
  "every other": { label: "every other", ends: ["odd", "even"] },
  next: { label: "in turn", ends: ["its turn", "last"] },
};

/** The readings a value of these slots may follow: across and down only where they say something the order does not. */
export function alongFor(value: Value, spots: readonly Spot[]): Along[] {
  const order = readings("order", spots);
  const own = (along: Along) => {
    const all = readings(along, spots);
    return all.some((v) => v !== all[0]) && all.some((v, i) => Math.abs(v - order[i]!) > 0.02);
  };
  return [
    "order",
    ...(goesRound(spots) ? ["around" as const] : []),
    "touch",
    "middle",
    ...(["across", "down"] as const).filter(own),
    "chance",
    "every other",
    ...(value === "strength" ? ["next" as const] : []),
  ];
}

// ---------------------------------------------------------------- edits

/** `gives` with `look` given so; the value it has when nothing is given takes it away. */
export function withGiven(gives: Gives | undefined, look: Look, given: Given | undefined): Gives | undefined {
  const { [look]: _was, ...rest } = gives ?? {};
  const next: Gives = given === undefined || given === LOOKS[look].rest ? rest : { ...rest, [look]: given };
  return Object.keys(next).length === 0 ? undefined : next;
}

/** The closest two points may be. */
const APART = 0.02;
const kept = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** A value to three places of what it may span. */
const round = (v: number, { min, max }: { readonly min: number; readonly max: number }) => {
  const step = 10 ** (Math.ceil(Math.log10(max - min)) - 3);
  return +(Math.round(v / step) * step).toFixed(6);
};
/** Point `index` moved: between its neighbours, the two ends up and down only. */
export function movedPoint(points: readonly CurvePoint[], index: number, at: number, value: number, span: { readonly min: number; readonly max: number }): CurvePoint[] {
  const end = index === 0 || index === points.length - 1;
  return points.map((p, k) => (k !== index ? p : { ...p, at: end ? p.at : +kept(at, points[k - 1]!.at + APART, points[k + 1]!.at - APART).toFixed(3), value: round(kept(value, span.min, span.max), span) }));
}
/** A point added at `at`, its stretch going as the one it is in; undefined where there is no room. */
export function addedPoint(points: readonly CurvePoint[], at: number, value: number, span: { readonly min: number; readonly max: number }): { readonly points: CurvePoint[]; readonly index: number } | undefined {
  const index = points.findIndex((p) => p.at > at);
  if (index < 1 || at - points[index - 1]!.at < APART || points[index]!.at - at < APART) return undefined;
  const before = points[index - 1]!;
  const point: CurvePoint = { ...before, at: +at.toFixed(3), value: round(kept(value, span.min, span.max), span) };
  return { points: [...points.slice(0, index), point, ...points.slice(index)], index };
}
/** The stretch after point `index` by `curve`; a wobble swings as far as what it is of spans. */
export function curvedPoint(points: readonly CurvePoint[], index: number, curve: Curve, span: { readonly min: number; readonly max: number }): CurvePoint[] {
  return points.map((p, k) => {
    if (k !== index) return p;
    const { wobble: _was, waves: _waves, ...rest } = p;
    return { ...rest, curve, ...(curve === "wobble" ? { wobble: { ...WOBBLE, cycles: 3, depth: +(WOBBLE.depth * (span.max - span.min)).toFixed(3) } } : curve === "wave" ? { waves: WAVES } : {}) };
  });
}

/**
 * How late, or how strongly, each copy hears an input, as a curve: as it was
 * given, or what a who and an order from the library come to, for a group made
 * before curves said it (docs/mockups/who-and-order.html).
 */
export function heardAs(reach: Reach | undefined, value: "delay" | "strength", copies: readonly Scope[], registry: Registry): Given {
  const given = reach?.[value];
  if (given !== undefined) return given;
  const over = reach?.over ?? REACH_OVER;
  const line = (along: Along, from: number, to: number): Across => ({ along, points: [{ at: 0, value: from }, { at: 1, value: to }] });
  /** All of it until `at`, and none after. */
  const until = (along: Along, at: number): Across => ({ along, points: at >= 1 ? [{ at: 0, value: 1 }, { at: 1, value: 1 }] : [{ at: 0, value: 1, curve: "step" }, { at: Math.max(0.001, at), value: 0 }, { at: 1, value: 0 }] });
  /** What no reading says: as it is for each, in order. */
  const each = (of: readonly number[]): Across => ({ along: "order", points: of.length < 2 ? [{ at: 0, value: of[0] ?? 0 }, { at: 1, value: of[0] ?? 0 }] : of.map((v, i) => ({ at: i / (of.length - 1), value: v, curve: "step" as const })) });
  const waits = () => waitsOf(reach!, copies, { x: 0, y: 0, tap: 0 }, registry);
  const what = value === "delay" ? reach?.order : reach?.who;
  if (what === undefined) return VALUES[value].rest!;
  const name = typeof what === "object" ? what.use : undefined;
  const knob = (key: string) => Number((typeof what === "object" ? what.knobs?.[key] : undefined) ?? registry.entries?.[name ?? ""]?.knobs?.[key]?.default ?? 0);
  if (value === "delay") {
    switch (name) {
      case "touch wave": return line("touch", 0, over);
      case "from middle": return line("middle", 0, over);
      case "inward": return line("middle", over, 0);
      case "in turn": return line("order", 0, over);
      case "scattered": return line("chance", 0, over);
      default: return each(waits().map((wait) => Math.max(0, wait)));
    }
  }
  const step = 0.5 / Math.max(1, copies.length - 1);
  switch (name) {
    case "touched": return until("touch", step);
    case "near": return until("touch", knob("reach") / Math.max(1, 2 * copies.reduce((far, c) => Math.max(far, Math.hypot(c.x!, c.y!)), 0)));
    case "every other": return line("every other", 1, 0);
    case "next": return until("next", step);
    case "random": return until("chance", knob("share"));
    default: return each(waits().map((wait) => (wait < 0 ? 0 : 1)));
  }
}

/** The group's reach for an input with `value` given so: a curve in place of the who or the order it had. */
export function withHeard(definition: EntityDefinition, group: string, input: string, value: "delay" | "strength", given: Given): EntityDefinition {
  const { who, order, over, ...rest } = definition.arrangements![group]!.reach?.[input] ?? {};
  const { [value]: _was, ...others } = rest;
  // The other, until it is changed too, is as it was.
  const kept: Reach = value === "delay" ? { ...others, ...(who === undefined ? {} : { who }) } : { ...others, ...(order === undefined ? {} : { order }), ...(over === undefined ? {} : { over }) };
  const next: Reach = given === VALUES[value].rest ? kept : { ...kept, [value]: given };
  return withReach(definition, group, input, next);
}

/** Which slots take which motion: all of them the same, every other one, or the ends and the rest. */
export type MotionRule = Exclude<Rule, "one each">;
export const MOTION_RULES: readonly MotionRule[] = ["all", "every other", "ends"];
const placesOf = (rule: MotionRule): readonly { readonly slot: string; readonly where?: string }[] => (rule === "all" ? [{ slot: "" }] : slotsBy(rule, 2));

type Playing = ReturnType<typeof playing>[number];
/** The rule a group's motions are by; undefined where they follow none of them. */
export function motionRule(all: readonly Playing[]): MotionRule | undefined {
  const wheres = all.map(({ use }) => use.slots);
  return MOTION_RULES.find((rule) => wheres.every((where) => placesOf(rule).some((place) => place.where === where)));
}
const setRack = ({ definition, racks }: Played, rack: string, use: BehaviourUse | undefined): Played => {
  const { [rack]: _was, ...others } = definition.racks ?? {};
  if (use === undefined) return { definition: { ...definition, racks: others }, racks: racks.filter((one) => one !== rack) };
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: use } }, racks: racks.includes(rack) ? racks : [...racks, rack] };
};
const onSlots = (use: BehaviourUse, where: string | undefined, group: string): BehaviourUse => {
  const { slots: _slots, ...rest } = use;
  return where === undefined ? rest : { ...rest, on: pathName(group), slots: where };
};

/** The group's motions dealt out by `rule`: what the first slots did, and the second, kept in turn; slots with none before take the first's. */
export function ruled(played: Played, group: string, input: string, rule: MotionRule, registry: Registry): Played {
  const all = playing(played.definition, played.racks, group, input, registry);
  const was = placesOf(motionRule(all) ?? "all").map(({ where }) => all.filter(({ use }) => use.slots === where));
  if (was.every((some) => some.length === 0)) was[0] = [...all];
  let next = played;
  placesOf(rule).forEach(({ where }, k) => {
    const its = was[k] ?? [];
    for (const { rack, use } of its) next = setRack(next, rack, onSlots(use, where, group));
    if (its.length === 0) for (const { rack, use } of was[0]!) next = setRack(next, freshRack(next.definition, rack), onSlots(use, where, group));
  });
  for (const { rack } of was.slice(placesOf(rule).length).flat()) next = setRack(next, rack, undefined);
  return next;
}
/** A motion of `does` for `heard`, on the slots `where` picks (all if absent). */
export function withMotionOn(played: Played, group: string, heard: Heard, does: Does, where: string | undefined, registry: Registry): Played {
  const others = playing(played.definition, played.racks, group, heard.input, registry).filter((one) => one.does === does).map(({ rack }) => rack);
  // One of the same on other slots is another's: added beside it, never taken off by it.
  const aside = played.racks.filter((rack) => !others.includes(rack));
  const made = toggled(played.definition, aside, group, heard, does, registry);
  const rack = made.racks.at(-1)!;
  const next = setRack({ definition: made.definition, racks: [...played.racks, rack] }, rack, onSlots(made.definition.racks![rack] as BehaviourUse, where, group));
  return next;
}
/** `rack` by another motion, what plays it and what it moves kept; undefined where nothing like that input plays it. */
export function withExpression(played: Played, rack: string, heard: Heard, motion: string): Played | undefined {
  const use = played.definition.racks![rack] as BehaviourUse;
  const next = useOf({ kind: "motion", motion, by: heard.input, shape: heard.shape }, {});
  if (next === undefined || !Object.values(next.in ?? {}).includes(heard.input)) return undefined;
  const { in: _in, knobs: _knobs, adds: _adds, ...rest } = use;
  const from = outputFor(motion, { property: "", type: "number" } as Parameters<typeof outputFor>[1]);
  return setRack(played, rack, { ...rest, ...next, moves: use.moves.map(({ from: _from, ...move }) => ({ ...move, ...from })) });
}
/** `rack` moving something else of what the slots hold. */
export function withDoes(played: Played, group: string, rack: string, does: Does, registry: Registry): Played {
  return setRack(played, rack, { ...(played.definition.racks![rack] as BehaviourUse), moves: movesOf(played.definition, group, does, registry) });
}

// ---------------------------------------------------------------- the view

export interface SlotsHooks {
  readonly registry: Registry;
  /** Names what is drawn, so what is chosen on a lane is still chosen as it is drawn again. */
  readonly key: string;
  /** Where the layout's copies are. */
  readonly spots: readonly Spot[];
  readonly gives?: Gives | undefined;
  /** Keep what it gives; a message if refused. None for what is no layout itself. */
  readonly give?: (gives: Gives | undefined) => string | undefined;
  /** The hue of what is held, until one is given. */
  readonly hue?: number;
  /** What the slots hold is longer than it is high, so to point outward it is turned on its end. */
  readonly lies?: boolean;
  /** What plays the group; none for a layout inside another, whose group is. */
  readonly played?: PlayedHooks;
  /** The value gone into, and going into one, or back. */
  readonly open: string | undefined;
  readonly go: (value: string | undefined) => void;
  /** The group is small enough to make afresh as a finger moves. */
  readonly live: boolean;
}
export interface PlayedHooks extends Played {
  readonly group: string;
  readonly copies: readonly Scope[];
  readonly inputs: readonly Heard[];
  readonly chosen: Heard;
  readonly choose: (input: string) => void;
  readonly change: (played: Played, final?: boolean) => string | undefined;
  /** Open a motion, where it has a level of its own. */
  readonly motion?: (rack: string) => void;
}

const MOTION = "motion";
/** What a value is, in words. */
export const said = (value: Value, v: number): string => {
  const { per, unit, min, max } = VALUES[value];
  const shown = v * per;
  return `${+shown.toFixed(unit === "%" || unit === "°" || (max - min) * per > 20 ? 0 : 2)}${unit}`;
};
const button = (className: string, label: string, then: () => void, ...content: (Node | string)[]) => {
  const b = el("button", className, ...(content.length === 0 ? [label] : content));
  b.type = "button";
  b.ariaLabel = label;
  b.addEventListener("click", then);
  return b;
};
const chip = (label: string, on: boolean, then: () => void) => {
  const b = button(`focus-chip${on ? " on" : ""}`, label, then);
  b.setAttribute("aria-pressed", String(on));
  return b;
};
const NS = "http://www.w3.org/2000/svg";
const draw = (tag: string, attributes: Readonly<Record<string, string | number>>, ...children: (Node | string)[]) => {
  const it = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) it.setAttribute(key, String(value));
  it.append(...children);
  return it;
};
/** Which of many slots a small picture shows. */
const some = (count: number, most: number) => Array.from({ length: Math.min(count, most) }, (_, k) => (count <= most ? k : Math.round((k * (count - 1)) / (most - 1))));

/** A value over the slots, a bar each. */
export function pictureOf(value: Value, given: Given, spots: readonly Spot[]): SVGElement {
  const all = givenEach(given, spots, VALUES[value]);
  const { min, max } = typeof given === "object" ? spanOf(value, given) : VALUES[value];
  const shown = some(all.length, 24);
  const wide = 70 / Math.max(1, shown.length);
  const svg = draw("svg", { class: "slot-picture", viewBox: "0 0 70 20", preserveAspectRatio: "none", "aria-hidden": "true" });
  shown.forEach((i, k) => {
    const high = Math.max(1.5, (20 * (all[i]! - min)) / (max - min));
    svg.append(draw("rect", { x: (k * wide).toFixed(2), y: (20 - high).toFixed(2), width: (wide * 0.72).toFixed(2), height: high.toFixed(2), ...(value === "hue" ? { style: `fill: oklch(0.8 0.12 ${all[i]})` } : {}) }));
  });
  return svg;
}

/** A tile for a value: its number, or where it differs from slot to slot, its picture; `from`, whose it is. */
export function givenTile(value: Value, given: Given | undefined, spots: readonly Spot[], then: () => void, { from, hue }: { readonly from?: string; readonly hue?: number | undefined } = {}): HTMLButtonElement {
  const at = given ?? VALUES[value].rest ?? hue;
  const name = el("small", "", value);
  if (from !== undefined) name.append(el("span", "slot-from", ` ${from}`));
  const face = typeof at === "object" ? pictureOf(value, at, spots) : el("b", "", at === undefined ? "–" : said(value, at));
  const tile = button("value-tile", [value, ...(from === undefined ? [] : [from]), typeof at === "object" ? ALONG_NAMES[at.along].label : at === undefined ? "" : said(value, at)].filter((s) => s !== "").join(", "), then, name, face);
  tile.dataset.value = value;
  return tile;
}

/** The Slots view: a tile a value, or the one gone into. */
export function slotsView(hooks: SlotsHooks): HTMLElement {
  const { open, played, spots } = hooks;
  const view = el("div", "slots-view");
  if (open === MOTION && played !== undefined) return view.append(...motionPage(played, hooks.registry)), view;
  if (open !== undefined && Object.hasOwn(VALUES, open)) return view.append(...valuePage(open as Value, hooks)), view;
  if (played !== undefined && played.inputs.length > 0) {
    view.append(el("div", "slot-chips scroll-x", ...played.inputs.map((heard) => chip(heard.label, heard.input === played.chosen.input, () => played.choose(heard.input)))));
  }
  const tiles = el("div", "value-tiles");
  if (hooks.give !== undefined) tiles.append(...LOOK_NAMES.map((look) => givenTile(look, hooks.gives?.[look], spots, () => hooks.go(look), { hue: look === "hue" ? hooks.hue : undefined })));
  if (played !== undefined) {
    tiles.append(...(["delay", "strength"] as const).map((value) => givenTile(value, heardNow(value, played, hooks.registry), spots, () => hooks.go(value))));
    const on = playing(played.definition, played.racks, played.group, played.chosen.input, hooks.registry);
    const names = [...new Set(on.map(({ use }) => kindOf(use.behaviour)))];
    const tile = button("value-tile", `motion, ${names.join(", ") || "none"}`, () => hooks.go(MOTION), el("small", "", MOTION), el("b", "slot-motion", names.join(", ") || "none"));
    tile.dataset.value = MOTION;
    tiles.append(tile);
  }
  return view.append(tiles), view;
}
const heardNow = (value: "delay" | "strength", { definition, group, chosen, copies }: PlayedHooks, registry: Registry) => heardAs(definition.arrangements![group]!.reach?.[chosen.input], value, copies, registry);

/** One value: its number, or its curve; and the motions of the group that move it. */
function valuePage(value: Value, hooks: SlotsHooks): HTMLElement[] {
  const { played, spots } = hooks;
  if (value === "delay" || value === "strength") {
    if (played === undefined) return [];
    return givenPage(value, heardNow(value, played, hooks.registry), {
      ...hooks,
      set: (given, final) => played.change({ definition: withHeard(played.definition, played.group, played.chosen.input, value, given ?? VALUES[value].rest!), racks: played.racks }, final),
    });
  }
  const { give } = hooks;
  if (give === undefined) return [];
  return [
    ...givenPage(value, hooks.gives?.[value], { ...hooks, spots, set: (given) => give(withGiven(hooks.gives, value, given)) }),
    ...(played === undefined ? [] : motionsOf(value, played, hooks.registry)),
  ];
}

export interface GivenHooks extends Pick<SlotsHooks, "spots" | "key" | "live" | "hue" | "lies"> {
  readonly set: (given: Given | undefined, final: boolean) => string | undefined;
}
/** A value as a number for every slot, or as a curve over them, and the button between the two. */
export function givenPage(value: Value, given: Given | undefined, hooks: GivenHooks): HTMLElement[] {
  const { min, max, rest, per, unit, start } = VALUES[value];
  // Round a ring, a value goes round it: a turn faces outward.
  const first = isRound(hooks.spots) && start.along === "order" ? startFor(value, "around", hooks.lies) : start;
  const spread = (on: boolean) => {
    const b = button(`slot-spread${on ? " on" : ""}`, "Curve", () => void hooks.set(on ? undefined : first, true), icon("slots"));
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  if (typeof given === "object") return lanePage(value, given, hooks, spread(true));
  const at = given ?? rest ?? hooks.hue ?? min;
  const control = numberControl({
    label: value,
    value: at * per,
    scale: { min: min * per, max: max * per },
    home: (rest ?? at) * per,
    ...(unit === "°" && min < 0 ? { zero: true } : {}),
    key: `slots:${hooks.key}/${value}`,
    head: [el("span", "knob-name", value)],
    set: (v, final) => (final || hooks.live ? hooks.set(+(v / per).toFixed(4), final) : undefined),
  }).element;
  control.append(spread(false));
  return [el("div", "value-alone", control)];
}

/** What is chosen on the lane last touched: a dot, or the stretch after one. */
let inHand: { readonly key: string; readonly dot?: number; readonly piece: number } | undefined;
const HIGH = 92;
const [SIDE, TOP, FOOT] = [14, 14, 18];
/** How near a finger is to a dot, or a diamond, to have it. */
const NEAR = 20;

function lanePage(value: Value, given: Across, hooks: GivenHooks, spread: HTMLElement): HTMLElement[] {
  const span = spanOf(value, given);
  const key = `${hooks.key}/${value}`;
  const chosen = () => (inHand?.key === key ? inHand : { key, piece: 0 });
  let points = given.points;
  const all = alongFor(value, hooks.spots);
  const row = el("div", "slot-chips scroll-x", ...(all.includes(given.along) ? all : [given.along, ...all]).map((along) => chip(ALONG_NAMES[along].label, along === given.along, () => void hooks.set(alongOther(value, given, along, hooks.lies), true))));
  requestAnimationFrame(() => {
    const on = row.querySelector<HTMLElement>(".on");
    if (on !== null && on.offsetLeft + on.offsetWidth > row.clientWidth + row.offsetLeft) row.scrollLeft = on.offsetLeft - row.offsetLeft - 40;
  });
  const drop = button("slot-spread danger", "Remove point", () => {
    const { dot } = chosen();
    if (dot === undefined || dot === 0 || dot >= points.length - 1) return;
    inHand = { key, piece: 0 };
    hooks.set({ ...given, points: points.filter((_, k) => k !== dot) }, true);
  }, icon("trash"));

  const lane = draw("svg", { class: "slot-lane", role: "group", "aria-label": `${value}, ${ALONG_NAMES[given.along].label}` }) as SVGSVGElement;
  let width = 340;
  const X = (at: number) => SIDE + at * (width - 2 * SIDE);
  const Y = (v: number) => HIGH - FOOT - kept((v - span.min) / (span.max - span.min), 0, 1) * (HIGH - TOP - FOOT);
  const at = readings(given.along, hooks.spots);
  const { ends } = ALONG_NAMES[given.along];
  const middle = (k: number) => {
    const x = (points[k]!.at + points[k + 1]!.at) / 2;
    return { x: X(x), y: Y(curveAt(points, x)!) };
  };
  /** A point moved; an end of one that closes takes it all with it. */
  const moved = (from: readonly CurvePoint[], k: number, x: number, v: number) => (closed && (k === 0 || k === from.length - 1) ? shifted(from, v - from[k]!.value, span) : movedPoint(from, k, x, v, span));
  const paint = () => {
    const { dot, piece } = chosen();
    const values = givenEach({ along: given.along, points }, hooks.spots, span);
    const zero = Y(kept(0, span.min, span.max));
    lane.setAttribute("viewBox", `0 0 ${width} ${HIGH}`);
    const bars = some(values.length, 60).map((i) => {
      const y = Y(values[i]!);
      return draw("line", { class: "slot-bar", x1: X(at[i]!).toFixed(1), x2: X(at[i]!).toFixed(1), y1: zero, y2: Math.abs(y - zero) < 1.5 ? zero - 1.5 : y, "stroke-width": kept((width / Math.max(1, values.length)) * 0.5, 2, 14).toFixed(1), ...(value === "hue" ? { style: `stroke: oklch(0.8 0.12 ${values[i]})` } : {}) });
    });
    const line = Array.from({ length: 121 }, (_, k) => `${X(k / 120).toFixed(1)},${Y(curveAt(points, k / 120)!).toFixed(1)}`).join(" ");
    const pieces = points.slice(0, -1).flatMap((p, k) => {
      if (X(points[k + 1]!.at) - X(p.at) < 34) return [];
      const { x, y } = middle(k);
      return [draw("rect", { class: `slot-piece${dot === undefined && k === piece ? " on" : ""}`, x: x - 5, y: y - 5, width: 10, height: 10, transform: `rotate(45 ${x} ${y})` })];
    });
    const dots = points.map((p, k) => {
      const c = draw("circle", { class: `slot-dot${k === dot ? " on" : ""}`, cx: X(p.at), cy: Y(p.value), r: 7, tabindex: 0, role: "slider", "aria-label": `point ${k + 1}`, "aria-valuemin": span.min * span.per, "aria-valuemax": span.max * span.per, "aria-valuenow": +(p.value * span.per).toFixed(2), "aria-valuetext": said(value, p.value) });
      c.addEventListener("keydown", (event) => {
        const by = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[(event as KeyboardEvent).key];
        if (by === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        inHand = { key, dot: k, piece };
        points = moved(points, k, p.at + by[0]! * APART, p.value + by[1]! * (closed ? 5 : 0.05 * (span.max - span.min)));
        hooks.set({ ...given, points }, true);
      });
      return c;
    });
    const held = dot === undefined ? undefined : points[dot];
    const callout = held === undefined ? [] : [draw("text", { class: "slot-callout", x: kept(X(held.at), 26, width - 26), y: Y(held.value) < 34 ? Y(held.value) + 24 : Y(held.value) - 13, "text-anchor": "middle" }, said(value, held.value))];
    const named = (ends ?? []).map((name, k) => draw("text", { class: "slot-end", x: k === 0 ? 6 : width - 6, y: HIGH - 5, "text-anchor": k === 0 ? "start" : "end" }, name));
    lane.replaceChildren(...bars, ...named, draw("polyline", { class: "slot-line", points: line }), ...pieces, ...dots, ...callout);
    drop.hidden = dot === undefined || dot === 0 || dot >= points.length - 1;
    for (const b of curves.children) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.curve === curveOf(points[Math.min(piece, points.length - 2)]!)));
  };
  const closed = isClosed(value, given);
  const curves = el("div", "fill-curves slot-curves", ...[...CURVES, "wave" as const].map((curve) => {
    const b = button("", CURVE_NAMES[curve], () => {
      const { piece } = chosen();
      // Waves over all the slots, where the curve is still as it started.
      const whole = curve === "wave" && JSON.stringify(points) === JSON.stringify(startFor(value, given.along, hooks.lies).points);
      const [least, most] = closed ? [-30, 30] : [Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value))];
      hooks.set({ ...given, points: whole || (closed && curve === "wave") ? curvedPoint([{ at: 0, value: least }, { at: 1, value: most }], 0, curve, span) : curvedPoint(points, Math.min(piece, points.length - 2), curve, span) }, true);
    }, el("span", ""), el("small", "", CURVE_NAMES[curve]));
    b.firstElementChild!.innerHTML = CURVE_PICTURES[curve];
    b.dataset.curve = curve;
    return b;
  }));
  lane.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const box = lane.getBoundingClientRect();
    const where = (e: PointerEvent) => ({ x: ((e.clientX - box.left) * width) / box.width, y: ((e.clientY - box.top) * HIGH) / box.height });
    const from = where(event);
    const nearest = (spots: readonly { x: number; y: number }[]) => spots.reduce((best, p, k) => {
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      return d < best.d ? { k, d } : best;
    }, { k: -1, d: NEAR }).k;
    const toValue = (y: number) => span.min + ((HIGH - FOOT - y) / (HIGH - TOP - FOOT)) * (span.max - span.min);
    const toAt = (x: number) => (x - SIDE) / (width - 2 * SIDE);
    let dot = nearest(points.map((p) => ({ x: X(p.at), y: Y(p.value) })));
    if (dot < 0) {
      const piece = nearest(points.slice(0, -1).map((_, k) => middle(k)));
      if (piece >= 0) {
        inHand = { key, piece };
        return paint();
      }
      const added = addedPoint(points, toAt(from.x), toValue(from.y), span);
      if (added === undefined) return;
      points = added.points;
      dot = added.index;
    }
    const letGo = grab();
    const off = { x: X(points[dot]!.at) - from.x, y: Y(points[dot]!.value) - from.y };
    inHand = { key, dot, piece: Math.min(dot, points.length - 2) };
    lane.setPointerCapture(event.pointerId);
    paint();
    const was = points;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const to = where(e);
      points = moved(was, dot, toAt(to.x + off.x), toValue(to.y + off.y));
      paint();
      if (hooks.live) hooks.set({ ...given, points }, false);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      lane.removeEventListener("pointermove", move);
      lane.removeEventListener("pointerup", end);
      lane.removeEventListener("pointercancel", end);
      if (points !== given.points) hooks.set({ ...given, points }, true);
      letGo();
    };
    lane.addEventListener("pointermove", move);
    lane.addEventListener("pointerup", end);
    lane.addEventListener("pointercancel", end);
  });
  const seen = new ResizeObserver(() => {
    if (!lane.isConnected) return seen.disconnect();
    if (lane.clientWidth > 0 && lane.clientWidth !== width) {
      width = lane.clientWidth;
      paint();
    }
  });
  seen.observe(lane);
  paint();
  const count = (label: string, value_: number, scale: { readonly min: number; readonly max: number; readonly whole?: boolean }, home: number, set: (v: number) => readonly CurvePoint[]) => numberControl({
    label, value: value_, scale, home, key: `${key}/${label}`, head: [el("span", "knob-name", label)],
    set: (v, final) => (final || hooks.live ? hooks.set({ ...given, points: set(v) }, final) : undefined),
  }).element;
  // How many waves, up to one for every two slots; how far a turn is from facing outward, and how many times it goes round.
  const piece = Math.min(chosen().piece, points.length - 2);
  const waving = curveOf(points[piece]!) === "wave" ? piece : points.findIndex((p, k) => k < points.length - 1 && curveOf(p) === "wave");
  const out = facing(hooks.lies ?? false);
  const counts = closed
    ? [count("tilt", ((points[0]!.value - out + 540) % 360) - 180, { min: -180, max: 180 }, 0, (v) => points.map((p) => ({ ...p, value: +(p.value + kept(v, -180, 180) + out - points[0]!.value).toFixed(1) }))), count("times round", turnsOf(points), { min: -3, max: 3 }, 1, (v) => turning(points, Math.round(v * 2) / 2))]
    : waving >= 0 ? [count("waves", points[waving]!.waves ?? WAVES, { min: 1, max: Math.max(2, Math.floor(hooks.spots.length / 2)), whole: true }, WAVES, (v) => points.map((p, k) => (k === waving ? { ...p, waves: Math.round(v) } : p)))] : [];
  return [el("div", "slot-head", row, drop, spread), lane as unknown as HTMLElement, ...counts, curves];
}

/** The motions of the group that move `value`, each with how much; and one more. */
function motionsOf(value: Look, played: PlayedHooks, registry: Registry): HTMLElement[] {
  const does = MOVES[value]!;
  if (movesOf(played.definition, played.group, does, registry).length === 0) return [];
  const all = playing(played.definition, played.racks, played.group, played.chosen.input, registry);
  const its = all.filter((one) => one.does === does);
  const span = value === "turn" || value === "hue" ? 360 : 100;
  const per = value === "turn" || value === "hue" ? 1 : 100;
  const rows = its.map(({ rack, use }) => {
    const control = numberControl({
      label: `${kindOf(use.behaviour)} amount`,
      value: +((use.moves[0]!.scale ?? 1) * per).toFixed(1),
      scale: { min: use.moves[0]!.fills === true ? 0 : -span, max: span, whole: true },
      key: `slots:${played.group}/${rack}`,
      head: [button("focus-chip small slot-motion", rack, () => played.motion?.(rack), kindOf(use.behaviour))],
      set: (v, final) => (final ? played.change(setRack(played, rack, { ...use, moves: use.moves.map((move) => ({ ...move, scale: v / per })) })) : undefined),
    }).element;
    control.append(button("slot-spread danger", `Remove ${rack}`, () => void played.change(setRack(played, rack, undefined)), icon("trash")));
    return control;
  });
  if (its.length > 0) return rows;
  const wheres = placesOf(motionRule(all) ?? "all");
  return [el("div", "slot-chips", button("focus-chip add", "Add motion", () => void played.change(wheres.reduce((next: Played, { where }) => withMotionOn(next, played.group, played.chosen, does, where, registry), played)), icon("add"), "motion"))];
}

/** Which slots take which motion: a rule, and for each kind of slot what plays it and what it moves. */
function motionPage(played: PlayedHooks, registry: Registry): HTMLElement[] {
  const { group, chosen } = played;
  const all = playing(played.definition, played.racks, group, chosen.input, registry);
  const rule = motionRule(all);
  const can = DOES.filter((does) => movesOf(played.definition, group, does, registry).length > 0);
  const rules = el("div", "slot-chips", ...MOTION_RULES.map((one) => chip(one, one === rule, () => {
    if (one !== rule) played.change(ruled(played, group, chosen.input, one, registry));
  })));
  const pick = (label: string, options: readonly (readonly [string, string])[], now: string, set: (to: string) => void) => {
    const it = el("select", "pick");
    it.setAttribute("aria-label", label);
    for (const [key, name] of options) it.append(new Option(name, key, key === now, key === now));
    it.addEventListener("change", () => set(it.value));
    return it;
  };
  const expressions = (own: string) => {
    const usable = MOTIONS.filter((motion) => Object.values(useOf({ kind: "motion", motion, by: chosen.input, shape: chosen.shape }, {})?.in ?? {}).includes(chosen.input));
    return [...(usable.includes(own) ? [] : [own]), ...usable].map((name) => [name, registry.expressions?.[name]?.label ?? kindOf(name)] as const);
  };
  const chain = ({ rack, use, does }: Playing) => el("div", "slot-chain",
    el("span", "slot-plays", chosen.label), icon("chev"),
    pick("Motion", expressions(use.behaviour), use.behaviour, (motion) => {
      const next = withExpression(played, rack, chosen, motion);
      if (next !== undefined) played.change(next);
    }), icon("chev"),
    pick("Moves", [...(does === undefined ? [["", "…"] as const] : []), ...can.map((one) => [one, DOES_NAMES[one] ?? one] as const)], does ?? "", (to) => void played.change(withDoes(played, group, rack, to as Does, registry))),
    button("slot-spread danger", `Remove ${rack}`, () => void played.change(setRack(played, rack, undefined)), icon("trash")),
  );
  const add = (where: string | undefined, its: readonly Playing[]) => {
    const fresh = can.filter((does) => !its.some((one) => one.does === does));
    if (fresh.length === 0) return [];
    return [button("focus-chip add small", "Add motion", () => void played.change(withMotionOn(played, group, chosen, fresh[0]!, where, registry)), icon("add"), "motion")];
  };
  // Motions that follow no rule are shown as they are, each its own.
  const places = rule === undefined ? [...new Set(all.map(({ use }) => use.slots))].map((where) => ({ slot: String(where ?? "all"), where: where === undefined ? undefined : String(where) })) : placesOf(rule);
  return [rules, ...places.map(({ slot, where }) => {
    const its = all.filter(({ use }) => use.slots === where);
    return el("div", "slot-takes", ...(slot === "" ? [] : [el("small", "", slot)]), ...its.map(chain), ...add(where, its));
  })];
}

/** The looks a held shape's own properties stand for: what it may take from its layout, or have itself. */
export const LOOK_OF: Readonly<Record<string, Look>> = { tall: "height", stretch: "width", angle: "turn", scale: "scale", fill: "hue", opacity: "opacity" };
