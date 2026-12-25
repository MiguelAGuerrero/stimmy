// The Slots view (docs/mockups/slots-pictures.html): what a layout gives its
// slots as two pictures of them, in place of a tile a value.
//
//   At rest   the slots side by side: the top of one is its height, its side
//             its width, its corner its scale, the knob over it its turn, and
//             a strip each for hue and opacity
//   Touched   a line a slot, time running right: what plays it, the motion and
//             what that moves, a bump dragged sideways for the delay and up
//             for the strength
//
// Over a picture is the value in hand: its number or its formula, the motions
// that move it, and whether it is the same in every slot or differs along a
// reading of them. A curve's points are handles on the slots they are nearest
// to; its lane, with every curve there is, is under the picture.
//
// Many slots are drawn as five, so a handle stays as large as a finger. What a
// value may be and the edits are web/ui/slots.ts and web/ui/reach.ts.

import { createState, step, type Patch } from "../../src/core/index.ts";
import { buildNodes, evaluate, motionsIn, pathName, readings, type Across, type BehaviourUse, type EntityDefinition, type Formula, type Given, type Look, type NodeDefinition, type Registry, type Spot } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { sumOf, sumText, useOfCall } from "./expression-edits.ts";
import { said as refusalSaid } from "./formula-edits.ts";
import { expressionIcon, icon } from "./icons.ts";
import { freshRack, kindOf, MOTIONS, outputFor, useOf } from "./links.ts";
import { grab, numberControl } from "./number.ts";
import { DOES, movesOf, playing, WAVE, withReach, type Does, type Heard, type Played } from "./reach.ts";
import { alongFor, ALONG_NAMES, alongOther, button, chip, DOES_NAMES, draw, eachGiven, firstCurve, fromUnits, heardNow, inUnits, isClosed, kept, lanePage, motionRule, MOTION_RULES, movedPoint, MOVES, placesOf, round, ruled, setRack, shifted, some, spanOf, typedGiven, valueField, VALUES, withDoes, withExpression, withGiven, withHeard, withMotionOn, type PlayedHooks, type SlotsHooks, type Value } from "./slots.ts";

/** The most slots drawn. */
const DRAWN = 5;
const LOOKS_DRAWN: readonly Look[] = ["height", "width", "scale", "turn", "hue", "opacity"];
/** How near a finger is to a handle to have it. */
const NEAR = 24;
type Tab = "At rest" | "Touched";
const isHeard = (value: string | undefined): value is "delay" | "strength" => value === "delay" || value === "strength";
const numberOf = (does: Does): string => DOES_NAMES[does] ?? does;

/** What is in hand in each group's view: a point of a curve, and a motion of its own. */
const hands = new Map<string, { point?: number; rack?: string; does?: Does }>();
const handOf = (key: string) => hands.get(key) ?? hands.set(key, {}).get(key)!;

// ---------------------------------------------------------------- edits

/** The drawn slot each point of a curve is a handle on: the one nearest along its reading, none twice, the ends first; a point near none is left out. */
export function pointsOn(given: Across, at: readonly number[]): { readonly slot: number; readonly point: number }[] {
  const last = given.points.length - 1;
  const taken = new Set<number>();
  return [...new Set([0, last, ...given.points.keys()])].flatMap((point) => {
    const [slot, off] = at.reduce<readonly [number, number]>((best, v, i) => {
      const d = Math.abs(v - given.points[point]!.at);
      return !taken.has(i) && d < best[1] - 1e-9 ? [i, d] : best;
    }, [-1, 0.2]);
    if (slot < 0 || off >= 0.2) return [];
    taken.add(slot);
    return [{ slot, point }];
  });
}

/** `given` with the value dragged to `to` from `from`: a number set, a formula's own number moved as far, a curve's `point` moved. */
export function draggedTo(value: Value, given: Given, point: number | undefined, from: number, to: number): Given {
  if (typeof given === "object") {
    const span = spanOf(value, given);
    const k = point ?? 0;
    if (isClosed(value, given) && (k === 0 || k === given.points.length - 1)) return { ...given, points: shifted(given.points, to - given.points[k]!.value, span) };
    return { ...given, points: movedPoint(given.points, k, given.points[k]!.at, to, span) };
  }
  const span = VALUES[value];
  if (typeof given === "number") return round(kept(to, span.min, span.max), span);
  const { base, terms } = sumOf(inUnits(value, given));
  return fromUnits(value, sumText({ base: +(base + (to - from) * span.per).toFixed((span.max - span.min) * span.per > 20 ? 0 : 2), terms }));
}

/** What is typed for a look, in its own units, as what the slots are given and the motions linked: "40 + 60 * swell(tap)" is 40, and swell by 60. */
export function typedLook(look: Look, typed: Formula): { readonly rest: Formula; readonly motions: readonly { readonly call: string; readonly amount: number }[] } {
  if (typeof typed === "number" || motionsIn(typed).length === 0) return { rest: typed, motions: [] };
  const { base, terms } = sumOf(typed);
  const moving = terms.filter(({ factors }) => factors.some((one) => motionsIn(one).length > 0));
  if (moving.some(({ factors }) => factors.length > 1 || !/^[\w.]+\(.*\)(\.\w+)?$/.test(factors[0]!))) throw new Error("a motion here takes one amount: 60 * swell(tap)");
  return { rest: sumText({ base, terms: terms.filter((term) => !moving.includes(term)) }), motions: moving.map(({ amount, factors }) => ({ call: factors[0]!, amount: amount / VALUES[look].per })) };
}

/** `played` with a motion written as a call moving `look` of what the group's slots hold, by `amount`; and the input it hears. Throws, saying why, where it cannot. */
export function withCall(played: Played, group: string, look: Look, call: string, amount: number, registry: Registry): Played & { readonly input: string | undefined } {
  const does = MOVES[look]!;
  const moves = movesOf(played.definition, group, does, registry);
  if (moves.length === 0) throw new Error(`nothing in the slots has a ${look} to move`);
  const use = useOfCall(call, registry);
  if (use === undefined) throw new Error("a motion here is played by tap or hold");
  const { out, ...its } = use;
  const from = out === undefined ? outputFor(use.behaviour, { property: "", type: "number" } as Parameters<typeof outputFor>[1]) : { from: out };
  const input = Object.values(use.in ?? {}).find((one): one is string => typeof one === "string");
  const rack = freshRack(played.definition, `${kindOf(use.behaviour)} ${numberOf(does)}`);
  const made: BehaviourUse = { ...its, on: pathName(group), moves: moves.map(({ to }) => ({ to, scale: +amount.toFixed(4), ...from })) };
  const definition: EntityDefinition = { ...played.definition, racks: { ...played.definition.racks, [rack]: made } };
  // Its first motion: they answer as a wave from the touch, as one linked by hand does.
  const waved = input === undefined || definition.arrangements![group]!.reach?.[input] !== undefined ? definition : withReach(definition, group, input, WAVE);
  return { definition: waved, racks: [...played.racks, rack], input };
}

// ---------------------------------------------------------------- a motion over time

/** Steps a second a motion is tried at, how long for, and how long a hold is held. */
const [RATE, LONG, HELD] = [60, 3, 0.55];
const tried = new Map<string, readonly number[] | undefined>();
/** What a motion gives after it is played at 0 s, a step at a time, its farthest 1; undefined for one that cannot be tried by itself. */
export function motionShape(use: BehaviourUse, heard: Heard, registry: Registry): readonly number[] | undefined {
  const from = use.moves[0]?.from ?? Object.keys(registry.expressions?.[use.behaviour]?.outputs ?? {})[0];
  if (from === undefined) return undefined;
  const key = JSON.stringify([use.behaviour, use.in, use.knobs, from, heard.input, heard.shape]);
  if (tried.has(key)) return tried.get(key);
  let shape: readonly number[] | undefined;
  try {
    const nodes = { tried: { expression: use.behaviour, ...(use.in === undefined ? {} : { in: use.in }), ...(use.knobs === undefined ? {} : { knobs: use.knobs }) } as NodeDefinition };
    const patch: Patch = { properties: {}, nodes: buildNodes(nodes, registry), links: [] };
    const state = createState(patch);
    const dt = 1 / RATE;
    const at = (i: number) => (i < 0 ? 0 : heard.shape === "moment" ? (i === 0 ? 1 : 0) : i * dt >= HELD ? 0 : heard.shape === "span" ? 1 : (i * dt) / HELD);
    const all: number[] = [];
    // A moment before it, so what it is at rest is known.
    for (let i = -6; i < LONG * RATE; i++) {
      step(patch, state, { [heard.input]: at(i) }, dt);
      all.push(state.nodes[`tried.${from}`]!.output);
    }
    const rest = all[5]!;
    const off = all.slice(6).map((v) => v - rest);
    const most = Math.max(...off.map(Math.abs));
    if (Number.isFinite(most) && most > 1e-6) shape = off.map((v) => v / most);
  } catch {
    shape = undefined;
  }
  if (tried.size > 200) tried.clear();
  tried.set(key, shape);
  return shape;
}

// ---------------------------------------------------------------- the view

/** A handle on a picture: where it is, whose value it changes, and what it is once dragged. */
interface Handle {
  readonly value: Value;
  readonly point?: number;
  readonly x: number;
  readonly y: number;
  readonly now: number;
  readonly mark: SVGElement;
  /** What it is, dragged so far. */
  readonly to: (from: number, dx: number, dy: number) => number;
  readonly label?: { readonly text: string; readonly dx: number; readonly dy: number; readonly anchor: "start" | "end" | "middle" };
}

export function slotPictures(hooks: SlotsHooks): HTMLElement {
  const { open, played, spots } = hooks;
  const view = el("div", "slots-view");
  const touchedAt = hooks.give === undefined || (played !== undefined && (isHeard(open) || open === "motion"));
  const tab: Tab = touchedAt ? "Touched" : "At rest";
  if (hooks.give !== undefined && played !== undefined && played.inputs.length > 0) {
    const tabs = el("div", "slot-tabs", ...(["At rest", "Touched"] as const).map((name) => {
      const b = button("", name, () => {
        if (name !== tab) hooks.go(name === "Touched" ? "delay" : "height");
      });
      b.setAttribute("aria-pressed", String(name === tab));
      return b;
    }));
    tabs.setAttribute("role", "group");
    tabs.ariaLabel = "Picture";
    view.append(tabs);
  }
  if (touchedAt && played === undefined) return view;
  const value: Value = touchedAt ? (isHeard(open) ? open : "delay") : LOOKS_DRAWN.find((look) => look === open) ?? "height";
  view.append(...(touchedAt ? touchedPicture(value, hooks, played!) : restPicture(value, hooks)));
  if (spots.length === 0) view.classList.add("none");
  return view;
}

/** The value in hand, over its picture. */
function headOf(value: Value, given: Given | undefined, hooks: SlotsHooks, set: (given: Given | undefined, final: boolean) => string | undefined, typed: (typed: Formula) => string | undefined, moved: readonly HTMLElement[]): { readonly head: HTMLElement; readonly field: HTMLInputElement } {
  const { spots, lies, functions } = hooks;
  const hand = handOf(hooks.key);
  const at = given ?? VALUES[value].rest ?? hooks.hue ?? VALUES[value].min;
  const held = typeof at === "object" ? at.points[Math.min(hand.point ?? 0, at.points.length - 1)]!.value : at;
  const field = valueField(value, held, typed);
  const varied = typeof at === "object";
  const head = el("div", "slot-now", el("b", "", value), field, ...moved);
  if (typeof at === "object") {
    const all = alongFor(value, spots);
    const pick = el("select", "pick");
    pick.ariaLabel = "Follows";
    for (const along of all.includes(at.along) ? all : [at.along, ...all]) pick.append(new Option(ALONG_NAMES[along].label, along, along === at.along, along === at.along));
    pick.addEventListener("change", () => {
      hand.point = 0;
      set(alongOther(value, at, pick.value as Across["along"], lies), true);
    });
    head.append(pick);
  }
  const bars = (high: readonly number[]) => draw("svg", { viewBox: "0 0 22 16", "aria-hidden": "true" }, ...high.map((h, i) => draw("rect", { x: i * 8, y: 16 - h, width: 5.5, height: h, rx: 1 })));
  const one = (label: string, high: readonly number[], on: boolean, then: () => void) => {
    const b = button("", label, then, bars(high));
    b.title = label;
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  const middle = Math.floor((spots.length - 1) / 2);
  head.append(el("div", "slot-same",
    one("Same in every slot", [11, 11, 11], typeof at === "number", () => {
      if (typeof at !== "number") set(round(kept(typeof held === "number" ? held : eachGiven(value, at, spots, functions)[middle] ?? 0, VALUES[value].min, VALUES[value].max), VALUES[value]), true);
    }),
    one("Varied from slot to slot", [6, 16, 10], varied, () => {
      if (varied) return;
      hand.point = 0;
      set(firstCurve(value, given, { spots, ...(lies === undefined ? {} : { lies }), functions }), true);
    })));
  return { head, field };
}

/** A picture whose handles are dragged: `paint` draws it from what is given now, `keep` keeps it. */
function pictureWith(label: string, hooks: SlotsHooks, now: (value: Value) => Given, paint: (svg: SVGSVGElement, width: number, height: number, now: (value: Value) => Given, dragging: boolean) => readonly Handle[], keep: (value: Value, given: Given, final: boolean) => string | undefined, field: HTMLInputElement, inHand: Value): SVGSVGElement {
  const svg = draw("svg", { class: "slot-stage", role: "group", "aria-label": label }) as SVGSVGElement;
  const hand = handOf(hooks.key);
  let holding: { readonly value: Value; given: Given } | undefined;
  let handles: readonly Handle[] = [];
  let [width, height] = [340, 98];
  const given = (value: Value) => (holding?.value === value ? holding.given : now(value));
  const isOn = (h: Handle) => h.value === (holding?.value ?? inHand) && (h.point === undefined || h.point === (hand.point ?? 0));
  const draws = () => {
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren();
    handles = paint(svg, width, height, given, holding !== undefined).map((h) => ({ ...h, x: kept(h.x, 8, width - 8), y: kept(h.y, 8, height - 8) }));
    // The one in hand is over the others.
    for (const h of [...handles].sort((a, b) => Number(isOn(a)) - Number(isOn(b)))) {
      const { min, max, per } = VALUES[h.value];
      const g = draw("g", { class: `slot-handle${isOn(h) ? " on" : ""}`, transform: `translate(${h.x.toFixed(1)} ${h.y.toFixed(1)})`, tabindex: 0, role: "slider", "aria-label": h.point === undefined ? h.value : `${h.value}, point ${h.point + 1}`, "aria-valuemin": min * per, "aria-valuemax": max * per, "aria-valuenow": +(h.now * per).toFixed(2), "data-value": h.value }, h.mark);
      if (h.label !== undefined) {
        // On its other side where the picture ends too soon for the word: about 7px a letter.
        const { dx, dy, anchor, text } = h.label;
        const long = Math.abs(dx) + 7 * text.length;
        const over = anchor === "end" ? h.x < long : h.x + long > width;
        g.append(draw("text", { x: over ? -dx : dx, y: dy, "text-anchor": over ? (anchor === "end" ? "start" : "end") : anchor }, text));
      }
      g.addEventListener("keydown", (event) => {
        const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[(event as KeyboardEvent).key];
        if (by === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        if (h.point !== undefined) hand.point = h.point;
        keep(h.value, draggedTo(h.value, given(h.value), h.point, h.now, h.now + (by * (max - min)) / 40), true);
        hooks.go(h.value);
      });
      svg.append(g);
    }
  };
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || holding !== undefined) return;
    event.preventDefault();
    const box = svg.getBoundingClientRect();
    const where = (e: PointerEvent) => ({ x: ((e.clientX - box.left) * width) / box.width, y: ((e.clientY - box.top) * height) / box.height });
    const from = where(event);
    const near = handles.map((h) => ({ h, d: Math.hypot(h.x - from.x, h.y - from.y) - (isOn(h) ? 4 : 0) })).filter(({ d }) => d < NEAR).sort((a, b) => a.d - b.d)[0]?.h;
    if (near === undefined) return;
    const letGo = grab();
    const was = now(near.value);
    if (near.point !== undefined) hand.point = near.point;
    holding = { value: near.value, given: was };
    svg.setPointerCapture(event.pointerId);
    let changed = false;
    draws();
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const to = where(e);
      if (!changed && Math.hypot(to.x - from.x, to.y - from.y) < 2) return;
      changed = true;
      const next = draggedTo(near.value, was, near.point, near.now, near.to(near.now, to.x - from.x, to.y - from.y));
      holding = { value: near.value, given: next };
      if (near.value === inHand) {
        const at = typeof next === "object" ? next.points[near.point ?? 0]!.value : next;
        field.value = String(typeof at === "number" ? +(at * VALUES[near.value].per).toFixed(VALUES[near.value].per === 1 && VALUES[near.value].unit !== "°" ? 2 : 0) : inUnits(near.value, at));
      }
      draws();
      if (hooks.live) keep(near.value, next, false);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerup", end);
      svg.removeEventListener("pointercancel", end);
      if (changed) keep(near.value, holding!.given, true);
      holding = undefined;
      letGo();
      // What was touched is what is in hand.
      hooks.go(near.value);
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", end);
  });
  const seen = new ResizeObserver(() => {
    if (!svg.isConnected) return seen.disconnect();
    if (svg.clientWidth === 0 || (svg.clientWidth === width && svg.clientHeight === height)) return;
    [width, height] = [svg.clientWidth, svg.clientHeight];
    draws();
  });
  seen.observe(svg);
  draws();
  return svg;
}
const pill = (w: number, h: number) => draw("rect", { class: "mark", x: -w / 2, y: -h / 2, width: w, height: h, rx: Math.min(w, h) / 2 });
const knob = (r: number) => draw("circle", { class: "mark", r });

/** The slots drawn, by which they are, and how far along each is on what `given` goes along. */
const drawnOf = (spots: readonly Spot[]) => some(spots.length, DRAWN);
const handlesOf = (given: Given, spots: readonly Spot[], drawn: readonly number[], main: number): readonly { readonly slot: number; readonly point?: number }[] => {
  if (drawn.length === 0) return [];
  if (typeof given !== "object") return [{ slot: main }];
  const at = readings(given.along, spots);
  return pointsOn(given, drawn.map((i) => at[i]!));
};
const tint = (hue: number | undefined) => (hue === undefined ? "var(--accent)" : `oklch(0.8 0.12 ${hue})`);

// ---------------------------------------------------------------- at rest

function restPicture(value: Value, hooks: SlotsHooks): HTMLElement[] {
  const { spots, played, registry, functions } = hooks;
  const look = value as Look;
  const why = el("p", "num-why");
  why.setAttribute("role", "status");
  const now = (of: Value): Given => hooks.gives?.[of as Look] ?? VALUES[of].rest ?? hooks.hue ?? 0;
  const keep = (of: Value, given: Given | undefined) => {
    const refused = hooks.give!(withGiven(hooks.gives, of as Look, given));
    why.textContent = refused ?? "";
    return refused;
  };
  const its = played === undefined ? [] : playing(played.definition, played.racks, played.group, played.chosen.input, registry).filter((one) => one.does === MOVES[look]);
  const typed = (text: Formula): string | undefined => {
    const refused = ((): string | undefined => {
      const given = now(value);
      if (typeof given === "object") {
        const v = typeof text === "number" ? text / VALUES[value].per : undefined;
        // A number is the point in hand's; a formula is instead of the curve.
        if (v !== undefined) return keep(value, draggedTo(value, given, Math.min(handOf(hooks.key).point ?? 0, given.points.length - 1), 0, v));
      }
      try {
        const { rest, motions } = typedLook(look, text);
        const one = typedGiven(value, rest, spots, functions);
        if ("refused" in one) return one.refused;
        if (motions.length === 0) return keep(value, one.given);
        if (played === undefined) return "a motion is linked on the whole group";
        const root = played.definition.arrangements![played.group]!;
        const { gives: _was, ...others } = root as { readonly gives?: SlotsHooks["gives"] };
        const gives = withGiven(hooks.gives, look, one.given);
        let next: Played = { definition: { ...played.definition, arrangements: { ...played.definition.arrangements, [played.group]: { ...others, ...(gives === undefined ? {} : { gives }) } as typeof root } }, racks: played.racks };
        let hears: string | undefined;
        for (const { call, amount } of motions) {
          const { input, ...made } = withCall(next, played.group, look, call, amount, registry);
          hears = input;
          next = made;
        }
        const refusedToo = played.change(next);
        if (refusedToo === undefined && hears !== undefined && played.inputs.some(({ input }) => input === hears)) played.choose(hears);
        return refusedToo;
      } catch (error) {
        return refusalSaid(error instanceof Error ? error.message : String(error));
      }
    })();
    why.textContent = refused ?? "";
    return refused;
  };
  // The motions that move it, each pressed to open it; with none, one to add.
  const moved = played === undefined || movesOf(played.definition, played.group, MOVES[look]!, registry).length === 0 ? []
    : its.length > 0 ? its.slice(0, 2).map(({ rack, use }) => button("slot-moved", `${rack}, motion`, () => played.motion?.(rack), icon(expressionIcon(use.behaviour)), el("span", "", registry.expressions?.[use.behaviour]?.label ?? kindOf(use.behaviour))))
      : [Object.assign(button("slot-moved add", `Move ${value} by a motion`, () => {
        const all = playing(played.definition, played.racks, played.group, played.chosen.input, registry);
        const next = placesOf(motionRule(all) ?? "all").reduce((done: Played, { where }) => withMotionOn(done, played.group, played.chosen, MOVES[look]!, where, registry), played);
        handOf(hooks.key).rack = next.racks.at(-1)!;
        if (played.change(next) === undefined) hooks.go("delay");
      }, icon("link")), { title: "Motion" })];
  const { head, field } = headOf(value, hooks.gives?.[look], hooks, (given) => keep(value, given), typed, moved);
  const drawn = drawnOf(spots);
  const main = Math.floor((drawn.length - 1) / 2);
  const paint = (svg: SVGSVGElement, width: number, height: number, given: (value: Value) => Given): Handle[] => {
    const each = Object.fromEntries(LOOKS_DRAWN.map((of) => {
      const all = eachGiven(of, given(of), spots, functions);
      return [of, drawn.map((i) => all[i]!)];
    })) as Record<Look, number[]>;
    const strips = 88;
    const across = (width - strips) / Math.max(1, drawn.length);
    const [W, H] = [Math.min(66, across * 0.72), height - 42];
    const foot = height - 12;
    const middle = foot - H / 2;
    const X = (k: number) => across * (k + 0.5);
    const hueOf = (k: number) => (hooks.gives?.hue === undefined && hooks.hue === undefined ? undefined : each.hue[k]!);
    drawn.forEach((_, k) => {
      const [high, wide] = [H * each.height[k]!, W * each.width[k]!];
      svg.append(draw("g", { transform: `translate(${X(k)} ${middle}) rotate(${each.turn[k]!}) scale(${Math.max(each.scale[k]!, 0.02)})` },
        draw("rect", { class: "slot-room", x: -W / 2, y: -H / 2, width: W, height: H }),
        draw("rect", { x: -wide / 2, y: H / 2 - high, width: wide, height: high, rx: 1.5, style: `fill: ${tint(hueOf(k))}`, "fill-opacity": each.opacity[k]! })));
    });
    const handles: Handle[] = [];
    for (const look of ["turn", "height", "width", "scale"] as const) {
      const now = given(look);
      for (const { slot: k, point } of handlesOf(now, spots, drawn, main)) {
        const [turn, size] = [(each.turn[k]! * Math.PI) / 180, each.scale[k]!];
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const top = H / 2 - H * each.height[k]!;
        const side = (W * each.width[k]!) / 2;
        /** A place on the slot, and so far off it on the screen, turned as it is. */
        const at = (x: number, y: number, ox = 0, oy = 0) => ({ x: X(k) + cos * (x * size + ox) - sin * (y * size + oy), y: middle + sin * (x * size + ox) + cos * (y * size + oy) });
        const along = (dx: number, dy: number) => ({ x: cos * dx + sin * dy, y: cos * dy - sin * dx });
        const grown = Math.max(size, 0.2);
        const its = point === undefined ? {} : { point };
        // Named once, on the slot in the middle, where there is room.
        const named = k === main && drawn.length < 4;
        const value_ = typeof now === "object" ? now.points[point!]!.value : each[look][k]!;
        const base = { value: look, ...its, now: value_ };
        if (look === "height") handles.push({ ...base, ...at(0, top), mark: pill(22, 9), to: (from, dx, dy) => from - along(dx, dy).y / grown / H, ...(named ? { label: { text: look, dx: -15, dy: 4, anchor: "end" as const } } : {}) });
        if (look === "width") handles.push({ ...base, ...at(side, (top + H / 2) / 2, 4), mark: pill(9, 22), to: (from, dx, dy) => from + (2 * along(dx, dy).x) / grown / W, ...(named ? { label: { text: look, dx: 10, dy: 4, anchor: "start" as const } } : {}) });
        if (look === "scale") handles.push({ ...base, ...at(-side, H / 2, -4, 3), mark: draw("rect", { class: "mark", x: -6, y: -6, width: 12, height: 12, rx: 3 }), to: (from, dx, dy) => from + (along(dx, dy).y - along(dx, dy).x) / 60, ...(named ? { label: { text: look, dx: -11, dy: 4, anchor: "end" as const } } : {}) });
        if (look === "turn") {
          const [end, stem] = [at(0, top, 0, -22), at(0, top, 0, -5)];
          svg.append(draw("line", { class: "slot-stem", x1: stem.x, y1: stem.y, x2: end.x, y2: end.y }));
          // Once round is once round it, by hand; a finger starts too near the middle to go by its angle alone.
          const far = Math.max(26, Math.hypot(end.x - X(k), end.y - middle));
          handles.push({ ...base, ...end, mark: knob(7), to: (from, dx, dy) => {
            const a = along(dx, dy);
            const to = from + (Math.atan2(a.x, far - a.y) * 180) / Math.PI;
            return Math.abs(to) < 4 ? 0 : Math.round(to);
          }, ...(named ? { label: { text: look, dx: 11, dy: 4, anchor: "start" as const } } : {}) });
        }
      }
    }
    const defs = draw("defs", {});
    (["hue", "opacity"] as const).forEach((look, k) => {
      const x = width - 64 + k * 42;
      const [topmost, lowest] = [14, height - 26];
      const { min, max } = VALUES[look];
      const id = `slot-${look}-${hooks.key.replace(/[^\w]/g, "-")}`;
      defs.append(draw("linearGradient", { id, x1: 0, x2: 0, y1: 1, y2: 0 }, ...Array.from({ length: 13 }, (_, i) => draw("stop", { offset: i / 12, style: `stop-color: ${look === "hue" ? tint(i * 30) : tint(hueOf(main))}`, "stop-opacity": look === "hue" ? 1 : i / 12 }))));
      svg.append(draw("rect", { class: "slot-strip", x: x - 9, y: topmost - 9, width: 18, height: lowest - topmost + 18, rx: 9, fill: `url(#${id})` }), draw("text", { class: look === value ? "on" : "", x, y: height - 3, "text-anchor": "middle" }, look));
      const now = given(look);
      for (const { slot, point } of handlesOf(now, spots, drawn, main)) {
        const v = typeof now === "object" ? now.points[point!]!.value : each[look][slot]!;
        const mark = draw("g", {}, knob(point === undefined ? 8 : 9), ...(point === undefined ? [] : [draw("text", { class: "slot-which", y: 4, "text-anchor": "middle" }, String(drawn[slot]! + 1))]));
        handles.push({ value: look, ...(point === undefined ? {} : { point }), now: v, x, y: lowest - ((v - min) / (max - min)) * (lowest - topmost), mark, to: (from, _dx, dy) => from - (dy / (lowest - topmost)) * (max - min) });
      }
    });
    svg.prepend(defs);
    return handles;
  };
  const picture = pictureWith("The slots at rest", hooks, now, paint, keep, field, value);
  const given = hooks.gives?.[look];
  return [head, why, picture as unknown as HTMLElement, ...(typeof given === "object" ? lanePage(value, given, { ...hooks, set: (to) => keep(value, to) }) : [])];
}

// ---------------------------------------------------------------- touched

function touchedPicture(value: Value, hooks: SlotsHooks, played: PlayedHooks): HTMLElement[] {
  const { spots, registry, functions } = hooks;
  const { group, chosen } = played;
  const hand = handOf(hooks.key);
  const why = el("p", "num-why");
  why.setAttribute("role", "status");
  const now = (of: Value) => heardNow(of as "delay" | "strength", played, registry);
  const change = (next: Played, final = true) => {
    const refused = played.change(next, final);
    why.textContent = refused ?? "";
    return refused;
  };
  const keep = (of: Value, given: Given | undefined, final: boolean) => change({ definition: withHeard(played.definition, group, chosen.input, of as "delay" | "strength", given ?? VALUES[of].rest!), racks: played.racks }, final);
  const typed = (text: Formula) => {
    const given = now(value);
    if (typeof given === "object" && typeof text === "number") return keep(value, draggedTo(value, given, Math.min(hand.point ?? 0, given.points.length - 1), 0, text / VALUES[value].per), true);
    // Heard as it lands, away from the group: its own functions are written out.
    const one = typedGiven(value, text, spots);
    const refused = "refused" in one ? one.refused : keep(value, one.given, true);
    why.textContent = refused ?? "";
    return refused;
  };
  const { head, field } = headOf(value, now(value), hooks, (given, final) => keep(value, given, final), typed, []);

  // What plays it, the motion, what that moves: the motion in hand's.
  const all = playing(played.definition, played.racks, group, chosen.input, registry);
  const mine = all.find(({ rack }) => rack === hand.rack) ?? all[0];
  const rule = motionRule(all);
  const can = DOES.filter((does) => movesOf(played.definition, group, does, registry).length > 0);
  const pick = (label: string, options: readonly (readonly [string, string])[], at: string, set: (to: string) => void, className = "") => {
    const it = el("select", `pick ${className}`);
    it.ariaLabel = label;
    for (const [id, name] of options) it.append(new Option(name, id, id === at, id === at));
    it.addEventListener("change", () => set(it.value));
    return it;
  };
  const nameOf = (behaviour: string) => registry.expressions?.[behaviour]?.label ?? kindOf(behaviour);
  const usable = MOTIONS.filter((motion) => Object.values(useOf({ kind: "motion", motion, by: chosen.input, shape: chosen.shape }, {})?.in ?? {}).includes(chosen.input));
  const own = mine?.use.behaviour;
  const does = mine === undefined ? (hand.does !== undefined && can.includes(hand.does) ? hand.does : can.includes("swell") ? "swell" : can[0]) : mine.does;
  /** One more, moving `what`, on every slot by the rule there is. */
  const added = (what: Does): Played => placesOf(rule ?? "all").reduce((next: Played, { where }) => withMotionOn(next, group, chosen, what, where, registry), played);
  const chain = el("div", "slot-plays",
    pick("Played by", played.inputs.map(({ input, label }) => [input, label] as const), chosen.input, (input) => played.choose(input)),
    pick("Motion", [["", "none"], ...(own !== undefined && !usable.includes(own) ? [own] : []).concat(usable).map((name) => (typeof name === "string" ? [name, nameOf(name)] as const : name))], own ?? "", (to) => {
      if (to === "") return void (mine !== undefined && change(setRack(played, mine.rack, undefined)));
      if (mine !== undefined) {
        const next = withExpression(played, mine.rack, chosen, to);
        return void (next !== undefined && change(next));
      }
      if (does === undefined) return;
      const next = added(does);
      const fresh = next.racks.filter((rack) => !played.racks.includes(rack));
      hand.rack = fresh[0]!;
      change(fresh.reduce((done, rack) => withExpression(done, rack, chosen, to) ?? done, next));
    }, "slot-motion"),
    pick("Moves", [...(does === undefined ? [["", "…"] as const] : []), ...can.map((one) => [one, numberOf(one)] as const)], does ?? "", (to) => {
      if (to === "") return;
      if (mine === undefined) return void (hand.does = to as Does);
      change(withDoes(played, group, mine.rack, to as Does, registry));
    }));

  const drawn = drawnOf(spots);
  const shapes = new Map(all.map(({ rack, use }) => [rack, motionShape(use, chosen, registry)]));
  /** Whether a motion is on a slot: all of them, or those its rule picks. */
  const on = (use: BehaviourUse, i: number): boolean => {
    if (use.slots === undefined) return true;
    try {
      return evaluate(use.slots, played.copies[i] ?? {}) !== 0;
    } catch {
      return true;
    }
  };
  let long = 0;
  const paint = (svg: SVGSVGElement, width: number, height: number, given: (value: Value) => Given, dragging: boolean): Handle[] => {
    const [delays, strengths] = (["delay", "strength"] as const).map((of) => {
      const each = eachGiven(of, given(of), spots, functions);
      return drawn.map((i) => each[i]!);
    }) as [number[], number[]];
    // As long as the last to answer needs; held as it is while a finger drags.
    if (!dragging || long === 0) long = Math.max(1.8, Math.ceil((Math.max(0, ...delays) + 1) * 2) / 2);
    const [left, right, top, axis] = [26, width - 10, 5, height - 17];
    const second = (right - left) / long;
    const row = (axis - top) / Math.max(1, drawn.length);
    const T = (t: number) => left + t * second;
    for (let t = 0; t < long; t += long > 2.5 ? 1 : 0.5) svg.append(draw("line", { class: "slot-tick", x1: T(t), x2: T(t), y1: top, y2: axis }), draw("text", { x: T(t), y: height - 4, "text-anchor": t === 0 ? "start" : "middle" }, t === 0 ? "0" : `${t} s`));
    const peaks: number[] = [];
    drawn.forEach((i, k) => {
      const foot = top + row * (k + 1) - 1;
      const its = mine !== undefined && on(mine.use, i) ? mine : all.find(({ use }) => on(use, i));
      const shape = its === undefined ? undefined : shapes.get(its.rack);
      svg.append(draw("text", { x: 11, y: foot - 2, "text-anchor": "middle" }, String(i + 1)), draw("line", { class: "slot-foot", x1: left, x2: right, y1: foot, y2: foot }));
      peaks[k] = shape === undefined ? 0.25 : Math.max(0.12, Math.min(0.6, shape.findIndex((v) => Math.abs(v) >= 0.98) / RATE));
      if (shape === undefined) return;
      const high = row - 5;
      let d = `M${T(delays[k]!).toFixed(1)} ${foot}`;
      for (let s = 0; s < shape.length && T(delays[k]! + s / RATE) <= right; s++) d += `L${T(delays[k]! + s / RATE).toFixed(1)} ${(foot - high * strengths[k]! * Math.abs(shape[s]!)).toFixed(1)}`;
      svg.append(draw("path", { class: `slot-bump${its === mine ? "" : " other"}`, d: `${d}L${/(?:L|M)([\d.]+) [\d.]+$/.exec(d)?.[1] ?? right} ${foot}Z` }));
    });
    if (all.length === 0) {
      svg.append(draw("text", { class: "on", x: (left + right) / 2, y: (top + axis) / 2 + 4, "text-anchor": "middle" }, "No motion yet"));
      return [];
    }
    const main = 0;
    return (["strength", "delay"] as const).flatMap((of) => {
      const now = given(of);
      return handlesOf(now, spots, drawn, main).map(({ slot: k, point }): Handle => {
        const foot = top + row * (k + 1) - 1;
        const v = typeof now === "object" ? now.points[point!]!.value : (of === "delay" ? delays : strengths)[k]!;
        const base = { value: of, ...(point === undefined ? {} : { point }), now: v };
        return of === "delay"
          ? { ...base, x: T(v), y: foot - 6, mark: pill(8, 16), to: (from, dx) => Math.round((from + dx / second) * 100) / 100 }
          : { ...base, x: T(delays[k]! + peaks[k]!) + 5, y: foot - (row - 5) * v + 2, mark: knob(6), to: (from, _dx, dy) => Math.round((from - dy / 60) * 100) / 100, ...(k === main && drawn.length < 4 ? { label: { text: of, dx: 11, dy: 4, anchor: "start" as const } } : {}) };
      });
    });
  };
  const picture = pictureWith("What each slot does", hooks, now, paint, keep, field, value);
  picture.classList.add("touched");

  // Several at once, each by what it moves; which slots take which; and the one in hand's amount.
  const more: HTMLElement[] = [];
  if (all.length > 0) {
    const places = rule === undefined ? [] : placesOf(rule);
    const fresh = can.find((one) => !all.some((its) => its.does === one));
    more.push(el("div", "slot-chips scroll-x", ...all.map((its) => {
      const place = places.find(({ where }) => where === its.use.slots)?.slot ?? "";
      return chip([place, nameOf(its.use.behaviour), its.does === undefined ? "" : numberOf(its.does)].filter((s) => s !== "").join(" · "), its === mine, () => {
        hand.rack = its.rack;
        hooks.go(value);
      });
    }), ...(fresh === undefined ? [] : [button("focus-chip add", "Add motion", () => {
      const next = added(fresh);
      hand.rack = next.racks.find((rack) => !played.racks.includes(rack))!;
      change(next);
    }, icon("add"), "motion")])));
    if (spots.length > 2) more.push(el("div", "slot-chips", ...MOTION_RULES.map((one) => chip(one, one === rule, () => {
      if (one !== rule) change(ruled(played, group, chosen.input, one, registry));
    }))));
  }
  if (mine !== undefined) {
    const turns = mine.does === "turn" || mine.does === "colour";
    const [per, span] = turns ? [1, 360] : [100, 100];
    const { rack, use } = mine;
    const control = numberControl({
      label: "amount",
      value: +((use.moves[0]!.scale ?? 1) * per).toFixed(1),
      scale: { min: use.moves[0]!.fills === true ? 0 : -span, max: span, whole: true },
      key: `slots:${group}/${rack}`,
      head: [button("focus-chip small slot-motion", `${rack}, motion`, () => played.motion?.(rack), nameOf(use.behaviour))],
      set: (v, final) => (final ? change(setRack(played, rack, { ...use, moves: use.moves.map((move) => ({ ...move, scale: v / per })) })) : undefined),
    }).element;
    control.append(button("slot-spread danger", `Remove ${rack}`, () => void change(setRack(played, rack, undefined)), icon("trash")));
    if (use.moves.length === 1 || use.moves.every((move) => move.scale === use.moves[0]!.scale)) more.unshift(control);
  }
  const given = now(value);
  return [head, why, el("div", "slot-touched", chain, picture as unknown as HTMLElement), ...more, ...(typeof given === "object" ? lanePage(value, given, { ...hooks, set: (to, final) => keep(value, to, final) }) : [])];
}

