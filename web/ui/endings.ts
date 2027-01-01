// How a motion that is struck ends (docs/mockups/tap-endings.html): endings
// ready made to press, and under them a picture of each thing that makes one,
// dragged to change it. It is shown for a motion whose definition has `ends`
// (src/scene/expression.ts) and knows none by name.
//
//   trail    what it moves goes one after another, each so many seconds after the
//            last: each move's own `ago`
//   settle   how far past rest it swings before it is home: the motion's knob
//   weight   how much longer a harder strike takes: the motion's knob
//   squash   a shape goes wider and flatter as it is struck, and narrower and
//            taller past rest: two moves, on its width and its height
//   height, rise, fall   the motion's own
//
// Under them a lane for each thing it moves, its curve where it starts, dragged
// along on its own. While anything is dragged the motion is struck again and
// again, so what changes is felt as it changes.
//
// The helpers at the top are pure, for the tests; the rest builds DOM.

import { createState, step, type Patch } from "../../src/core/index.ts";
import { buildNodes, type BehaviourMove, type BehaviourUse, type Ending, type Ends, type ExpressionDefinition, type Registry } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import type { Knob } from "./entity-graph.ts";
import { LONGEST_AGO } from "./links.ts";
import { fromFraction, grab, heldIn, numberControl, toFraction, type Held } from "./number.ts";
import { reveal } from "./shell.ts";

// ---------------------------------------------------------------- pure

/** The most seconds between one thing and the next. */
export const MOST_TRAIL = 0.15;
/** How much wider a shape goes at a squash of 1, and how much of that it loses in height. */
const WIDER = 0.42;
const FLATTER = 0.8;

export const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
const componentOf = (property: string) => property.slice(0, property.indexOf("."));
const STRETCH = ".stretch";
const TALL = ".tall";

/** The shapes `use` squashes, each with how much. */
function squashes(use: BehaviourUse): Map<string, number> {
  const out = new Map<string, number>();
  for (const { to, scale = 1, blend, by } of use.moves) {
    if (!to.endsWith(STRETCH) || blend !== "multiply" || by !== undefined) continue;
    const component = to.slice(0, -STRETCH.length);
    const other = use.moves.find((move) => move.to === component + TALL);
    if (other !== undefined && other.blend === "multiply" && other.by === undefined && near(other.scale ?? 1, -scale * FLATTER)) out.set(component, scale / WIDER);
  }
  return out;
}
/** Tells a move of `use` that squashes from one that only moves a width or a height. */
export const isSquash = (use: BehaviourUse) => {
  const its = squashes(use);
  return ({ to }: BehaviourMove) => (to.endsWith(STRETCH) && its.has(to.slice(0, -STRETCH.length))) || (to.endsWith(TALL) && its.has(to.slice(0, -TALL.length)));
};

/** What `use` moves, one thing each: a colour's channels are one, and so are the two sides of a place. Without what squashes. */
export function thingsMoved(use: BehaviourUse): string[][] {
  const squash = isSquash(use);
  const out = new Map<string, string[]>();
  for (const move of use.moves) {
    if (squash(move)) continue;
    const thing = move.to.replace(/\.(?:l|c|h)$/, ".colour").replace(/\.(?:x|y)$/, ".place");
    out.set(thing, [...(out.get(thing) ?? []), move.to]);
  }
  return [...out.values()];
}
const agoOf = (use: BehaviourUse, thing: readonly string[]) => use.moves.find(({ to }) => to === thing[0])?.ago ?? 0;

/** `use` with each of `things` so many seconds late; a shape is squashed as its size moves, or else with the first. */
function lateBy(use: BehaviourUse, late: (i: number) => number): BehaviourUse {
  const things = thingsMoved(use);
  const squash = isSquash(use);
  const ago = new Map(things.flatMap((thing, i) => thing.map((to) => [to, late(i)] as const)));
  const sized = (component: string) => ["scale", "radius"].map((key) => ago.get(`${component}.${key}`)).find((at) => at !== undefined) ?? 0;
  return {
    ...use,
    moves: use.moves.map((move) => {
      const { ago: _, ...rest } = move;
      const at = +Math.min(Math.max(squash(move) ? sized(componentOf(move.to)) : ago.get(move.to) ?? 0, 0), LONGEST_AGO).toFixed(3);
      return at > 0 ? { ...rest, ago: at } : rest;
    }),
  };
}

/** Seconds between one thing it moves and the next: on average, where they are not even. */
export function trailOf(use: BehaviourUse): number {
  const things = thingsMoved(use);
  return things.length < 2 ? 0 : (agoOf(use, things.at(-1)!) - agoOf(use, things[0]!)) / (things.length - 1);
}
const evenly = (use: BehaviourUse, seconds: number): boolean => thingsMoved(use).every((thing, i) => near(agoOf(use, thing), i * seconds));
export const withTrail = (use: BehaviourUse, seconds: number): BehaviourUse => lateBy(use, (i) => i * seconds);
/** `use` with the `which`th thing it moves `seconds` late, and the others as they are. */
export function withLate(use: BehaviourUse, which: number, seconds: number): BehaviourUse {
  const things = thingsMoved(use);
  return lateBy(use, (i) => (i === which ? seconds : agoOf(use, things[i]!)));
}

/** The shapes `use` can squash: those it moves that have a width and a height and nothing of its own on either, or else what it is on. */
export function squashable(use: BehaviourUse, knobs: readonly Knob[]): string[] {
  const has = new Set(knobs.flatMap((knob) => knob.channels ?? [knob.property]));
  const squash = isSquash(use);
  const free = (component: string) => has.has(component + STRETCH) && has.has(component + TALL)
    && !use.moves.some((move) => (move.to === component + STRETCH || move.to === component + TALL) && !squash(move));
  const moved = [...new Set(use.moves.map(({ to }) => componentOf(to)))].filter(free);
  return moved.length > 0 ? moved : [use.on].filter(free);
}
export const squashOf = (use: BehaviourUse): number => Math.max(0, ...squashes(use).values());
export function withSquash(use: BehaviourUse, amount: number, shapes: readonly string[]): BehaviourUse {
  const squash = isSquash(use);
  const trail = use.moves.filter((move) => !squash(move));
  const on = amount <= 0 ? [] : shapes.flatMap((shape): BehaviourMove[] => {
    const wider = +(amount * WIDER).toFixed(4);
    return [{ to: shape + STRETCH, scale: wider, blend: "multiply" }, { to: shape + TALL, scale: +(-wider * FLATTER).toFixed(4), blend: "multiply" }];
  });
  const next = { ...use, moves: [...trail, ...on] };
  const things = thingsMoved(next);
  return lateBy(next, (i) => agoOf(use, things[i]!));
}

const knobOf = (use: BehaviourUse, { knobs = {} }: ExpressionDefinition, key: string): number => Number(use.knobs?.[key] ?? knobs[key]!.default);
export const withKnob = (use: BehaviourUse, key: string, value: number): BehaviourUse => ({ ...use, knobs: { ...(use.knobs ?? {}), [key]: value } });

/** `use`, ending as `ending` does. What it cannot do, such as squash a thing with no width, it is left without. */
export function endedAs(use: BehaviourUse, ends: Ends, ending: Ending, shapes: readonly string[]): BehaviourUse {
  const next = withKnob(withKnob(use, ends.settle, ending.settle), ends.weight, ending.weight);
  return withTrail(withSquash(next, ending.squash, shapes), ending.trail);
}
/** Whether it ends as `ending` does, as far as it can. */
export function endsAs(use: BehaviourUse, definition: ExpressionDefinition, ending: Ending, shapes: readonly string[]): boolean {
  const ends = definition.ends!;
  return near(knobOf(use, definition, ends.settle), ending.settle) && near(knobOf(use, definition, ends.weight), ending.weight)
    && (thingsMoved(use).length < 2 || evenly(use, ending.trail)) && (shapes.length === 0 || Math.abs(squashOf(use) - ending.squash) < 0.01);
}

/** What the motion gives over `seconds` once struck `strength` strong, 60 a second: as the engine runs it, with these knobs. */
export function strikeOf(use: Pick<BehaviourUse, "behaviour" | "knobs">, registry: Registry, strength: number, seconds: number, height = 1): number[] {
  const { inputs, outputs, ends } = registry.expressions![use.behaviour]!;
  const fed = Object.fromEntries(Object.entries(inputs).flatMap(([port, input]): [string, string | number][] => (port === ends!.struck ? [[port, "struck"]] : port === ends!.height ? [[port, height]] : typeof input === "string" ? [[port, 0]] : [])));
  const nodes = buildNodes({ it: { expression: use.behaviour, in: fed, ...(use.knobs === undefined ? {} : { knobs: use.knobs }) } }, registry);
  const patch: Patch = { properties: {}, nodes, links: [] };
  const state = createState(patch);
  const out = `it.${Object.keys(outputs)[0]!}`;
  return Array.from({ length: Math.ceil(seconds * 60) }, (_, i) => {
    step(patch, state, { struck: i === 1 ? strength : 0 }, 1 / 60);
    return state.nodes[out]!.output;
  });
}

// ---------------------------------------------------------------- drawing

const NS = "http://www.w3.org/2000/svg";
export const S = (tag: string, attributes: Record<string, string | number>, ...children: SVGElement[]): SVGElement => {
  const it = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, String(value));
  it.append(...children);
  return it;
};
const W = 100;
/** A picture `tall` units tall, as wide as its room. */
export const picture = (tall: number, ...inside: SVGElement[]) => S("svg", { class: "end-plot", viewBox: `0 0 ${W} ${tall}`, preserveAspectRatio: "none", "aria-hidden": "true" }, ...inside);
/** Values as a line over `tall`, rest two thirds down; `late` seconds of `seconds` in. */
function line(values: readonly number[], tall: number, colour: string, late = 0, seconds = 1, size = 0.56): SVGElement {
  const from = (late / seconds) * values.length;
  const y = (v: number) => (tall * (0.68 - size * v)).toFixed(1);
  const d = values.flatMap((v, i) => (i + from > values.length ? [] : [`${(((i + from) / (values.length - 1)) * W).toFixed(1)} ${y(v)}`]));
  return S("path", { d: `M0 ${y(values[0]!)}L${d.join("L")}`, stroke: colour });
}
const rest = (tall: number) => S("path", { class: "rest", d: `M0 ${tall * 0.68}H${W}` });

/** The colour of each thing it moves, in its lane and in the trail's picture. */
const LATER = ["var(--c)", "#ffc07f", "#b99bff", "#86b6ff", "#8fe0c0"];
const LIGHT = "#86b6ff";

export interface EndingsContext {
  readonly name: string;
  readonly registry: Registry;
  /** What it may move, for its lanes' names and the shapes it can squash. */
  readonly knobs: readonly Knob[];
  /** The row of its height, with its links. */
  readonly height?: HTMLElement;
  readonly set: (next: BehaviourUse) => void;
  /** Strike the running motion, this strong. */
  readonly strike: (strength: number) => void;
}
type What = "trail" | "settle" | "weight" | "squash" | "height" | "rise" | "fall";
/** Which picture of a motion is open, by the motion: a change makes the card again. */
const openOf = new Map<string, What>();
/** A tap as hard as most are, and a light one. */
const HARD = 0.9;
const SOFT = 0.4;
/** How far a finger goes for the whole of a picture's track, in px. */
const TRAVEL = 150;

/** The endings of `use`, their pictures and lanes. */
export function endings(use: BehaviourUse, { name, registry, knobs, height, set, strike }: EndingsContext): HTMLElement {
  const definition = registry.expressions![use.behaviour]!;
  const ends = definition.ends!;
  const shapes = squashable(use, knobs);
  const things = thingsMoved(use);
  /** As it is now: a drag goes on over several changes before the card is made again. */
  let now = use;
  const root = el("div", "behaviour-sec endings");
  const draws: (() => void)[] = [];
  const draw = () => draws.forEach((one) => one());
  const put = (next: BehaviourUse) => {
    now = next;
    set(next);
    draw();
  };
  const plain = (knobs: Readonly<Record<string, number>>) => ({ behaviour: now.behaviour, knobs: { ...now.knobs, ...knobs } });
  const tall = () => (height === undefined ? undefined : heldIn(height))?.value ?? 1;

  /** Struck over and over while something is dragged: for the weight, hard and light in turn. */
  const struckWhile = (what: What | "lane") => {
    let light = false;
    let timer = 0;
    const again = () => {
      strike(what === "weight" && light ? SOFT : HARD);
      light = !light;
      const lasts = knobOf(now, definition, ends.fall) * (1 + 1.6 * knobOf(now, definition, ends.weight));
      timer = window.setTimeout(again, 1000 * Math.min(Math.max(0.9, knobOf(now, definition, ends.rise) + 1.5 * lasts + Math.max(0, ...now.moves.map(({ ago = 0 }) => ago))), 4));
    };
    again();
    return () => clearTimeout(timer);
  };

  // Ready made.
  const ready = el("div", "end-ready");
  for (const [label, ending] of Object.entries(ends.ready)) {
    const b = el("button", "", el("span", "", label));
    b.type = "button";
    b.dataset.key = `ending:${name}:${label}`;
    const show = () => {
      b.querySelector("svg")?.remove();
      b.prepend(picture(36, line(strikeOf(plain({ [ends.settle]: ending.settle, [ends.weight]: ending.weight }), registry, 1, 1.3), 36, "currentColor")));
    };
    show();
    draws.push(() => b.setAttribute("aria-pressed", String(endsAs(now, definition, ending, shapes))));
    b.addEventListener("click", () => {
      put(endedAs(now, ends, ending, shapes));
      strike(HARD);
    });
    ready.append(b);
  }

  // A picture each.
  const number = (what: What, label: string, value: number, max: number, min: number, home: number, to: (v: number) => BehaviourUse, log = false) => numberControl({
    label: `${name} ${what}`, key: `${name}:${what}`, value, scale: { min, max, ...(log ? { log } : {}) },
    head: [el("span", "num-name", label)], home,
    set: (v) => {
      if (v < min) return `at least ${min}`;
      if (v > max) return `at most ${max}`;
      put(to(v));
      return undefined;
    },
  }).element;
  const own = (what: What, key: string, label: string = what) => {
    const knob = definition.knobs![key]!;
    return number(what, label, knobOf(use, definition, key), knob.max!, knob.min!, Number(knob.default), (v) => withKnob(now, key, v), knob.starts !== undefined);
  };
  const controls: [What, HTMLElement][] = [
    ...(things.length < 2 ? [] : [["trail", number("trail", "trail (s)", Math.min(Math.max(trailOf(use), 0), MOST_TRAIL), MOST_TRAIL, 0, 0, (v) => withTrail(now, v))] as [What, HTMLElement]]),
    ["settle", own("settle", ends.settle)],
    ["weight", own("weight", ends.weight)],
    ...(shapes.length === 0 ? [] : [["squash", number("squash", "squash", Math.min(squashOf(use), 1), 1, 0, 0, (v) => withSquash(now, v, shapes))] as [What, HTMLElement]]),
    ...(height === undefined ? [] : [["height", height] as [What, HTMLElement]]),
    ["rise", own("rise", ends.rise, `${ends.rise} (s)`)],
    ["fall", own("fall", ends.fall, `${ends.fall} (s)`)],
  ];
  const H = 50;
  const drawn: Readonly<Record<What, () => SVGElement>> = {
    trail: () => {
      const values = strikeOf(plain({ [ends.settle]: 0, [ends.weight]: 0 }), registry, 1, 0.9);
      return picture(H, rest(H), ...things.slice(0, 3).map((_, i) => line(values, H, LATER[i]!, i * trailOf(now), 0.9)).reverse());
    },
    settle: () => {
      const seconds = Math.max(0.9, knobOf(now, definition, ends.fall) * 2.2);
      return picture(H, rest(H), line(strikeOf(plain({ [ends.weight]: 0 }), registry, 1, seconds), H, "var(--c)"));
    },
    weight: () => {
      const seconds = Math.max(0.9, knobOf(now, definition, ends.fall) * 3);
      const [hard, light] = [1, SOFT].map((strength) => strikeOf(plain({ [ends.settle]: 0 }), registry, strength, seconds));
      return picture(H, rest(H), line(hard!, H, "var(--c)"), line(light!, H, LIGHT));
    },
    squash: () => {
      // A ball on the ground, as it is at the moment it is struck, in the ghost of itself.
      const wider = squashOf(now) * WIDER;
      const [r, ground] = [15, H - 5];
      const flat = r * (1 - wider * FLATTER);
      const svg = S("svg", { class: "end-plot", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" },
        S("circle", { class: "ghost", cx: W / 2, cy: ground - r, r }),
        S("ellipse", { class: "ball", cx: W / 2, cy: (ground - flat).toFixed(1), rx: (r * (1 + wider)).toFixed(1), ry: flat.toFixed(1) }));
      return svg;
    },
    height: () => picture(H, rest(H), line(strikeOf(plain({ [ends.settle]: 0, [ends.weight]: 0 }), registry, 1, 1.2, tall()), H, "var(--c)", 0, 1, 0.3)),
    rise: () => picture(H, rest(H), line(strikeOf(plain({ [ends.settle]: 0, [ends.weight]: 0 }), registry, 1, Math.max(0.6, knobOf(now, definition, ends.rise) * 2)), H, "var(--c)")),
    fall: () => picture(H, rest(H), line(strikeOf(plain({ [ends.settle]: 0, [ends.weight]: 0 }), registry, 1, 1.8), H, "var(--c)")),
  };
  const tiles = el("div", "end-tiles");
  const opened = el("div", "end-opened controls");
  const show = (what: What | undefined) => {
    if (what === undefined) openOf.delete(name);
    else openOf.set(name, what);
    opened.replaceChildren(...controls.filter(([one]) => one === what).map(([, row]) => row));
    for (const tile of tiles.children) (tile as HTMLElement).setAttribute("aria-expanded", String((tile as HTMLElement).dataset.end === what));
  };
  for (const [what, row] of controls) {
    const held = heldIn(row);
    const said = el("b", "");
    const level = el("i", "value-level");
    const tile = el("button", "end-tile", el("span", "end-picture"), el("small", "", what), said, level);
    tile.type = "button";
    tile.dataset.end = what;
    tile.dataset.key = `end:${name}:${what}`;
    draws.push(() => {
      const value = row.querySelector<HTMLInputElement>(".num-field")?.value ?? "";
      const text = what === "trail" || what === "rise" || what === "fall" ? `${value} s` : value;
      said.textContent = text;
      tile.setAttribute("aria-label", `${name} ${what}, ${text}`);
      if (held !== undefined) level.style.width = `${100 * Math.min(Math.max(toFraction(held.value, held.scale), 0), 1)}%`;
      tile.firstElementChild!.replaceChildren(drawn[what]());
    });
    // A touch that stays opens its number; one that goes changes it.
    const open = () => {
      show(openOf.get(name) === what ? undefined : what);
      if (opened.childElementCount > 0) reveal(opened);
    };
    if (held !== undefined) pulled(tile, held, () => struckWhile(what), draw, open);
    // A finger's own touch is the tile's, and comes with no click; a key's has nothing else.
    tile.addEventListener("click", (event) => event.detail === 0 && open());
    tiles.append(tile);
  }

  // A lane for each thing it moves.
  const SPAN = 1.7;
  const lanes = el("div", "end-lanes");
  if (things.length > 1) things.forEach((thing, i) => {
    const knob = knobs.find((one) => (one.channels ?? [one.property]).includes(thing[0]!));
    const label = knob === undefined ? thing[0]! : knob.component === use.on ? knob.label : `${knob.component} ${knob.label}`;
    const said = el("em", "");
    const plot = el("span", "end-lane-plot");
    const lane = el("div", "end-lane", el("span", "end-lane-name", label), plot, said);
    plot.tabIndex = 0;
    plot.setAttribute("role", "slider");
    plot.setAttribute("aria-label", `${name}: ${label} starts after`);
    plot.setAttribute("aria-valuemin", "0");
    plot.setAttribute("aria-valuemax", String(LONGEST_AGO));
    plot.dataset.key = `end-lane:${name}:${i}`;
    draws.push(() => {
      const late = agoOf(now, thing);
      said.textContent = `${late.toFixed(2)} s`;
      plot.setAttribute("aria-valuenow", late.toFixed(2));
      plot.replaceChildren(picture(36, rest(36), line(strikeOf(now, registry, 1, SPAN), 36, LATER[i % LATER.length]!, late, SPAN)));
    });
    plot.addEventListener("keydown", (event) => {
      const way = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 0;
      if (way === 0) return;
      event.preventDefault();
      put(withLate(now, i, Math.min(Math.max(agoOf(now, thing) + way * 0.01, 0), LONGEST_AGO)));
      strike(HARD);
    });
    plot.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const [x, from, wide] = [event.clientX, agoOf(now, thing), plot.clientWidth || 1];
      dragged(plot, event, () => struckWhile("lane"), (e) => put(withLate(now, i, Math.min(Math.max(from + ((e.clientX - x) / wide) * SPAN, 0), 1))), () => {});
    });
    lanes.append(lane);
  });

  root.append(ready, tiles, opened, ...(lanes.childElementCount > 0 ? [lanes] : []));
  draw();
  const was = openOf.get(name);
  show(controls.some(([one]) => one === was) ? was : undefined);
  return root;
}

/** From `down`, once the finger has gone 6 px: `begin`, then each `move`, and `end`, with what `begin` gave called. One that stays is a `tap`. */
export function dragged(on: HTMLElement, down: PointerEvent, begin: () => () => void, move: (event: PointerEvent) => void, end: () => void, tap = () => {}): void {
  const ended = new AbortController();
  const { signal } = ended;
  let letGo: (() => void) | undefined;
  on.setPointerCapture(down.pointerId);
  on.addEventListener("pointermove", (e) => {
    if (e.pointerId !== down.pointerId) return;
    if (letGo === undefined) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
      const [free, stop] = [grab(), begin()];
      letGo = () => {
        stop();
        free();
      };
    }
    move(e);
  }, { signal });
  const done = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    ended.abort();
    if (letGo === undefined) return void (e.type === "pointerup" && tap());
    end();
    letGo();
  };
  on.addEventListener("pointerup", done, { signal });
  on.addEventListener("pointercancel", done, { signal });
}

/** A drag on `tile`, up or to the right for more, moves `held`; a touch that stays is a `tap`. */
export function pulled(tile: HTMLElement, held: Held, begin: () => () => void, draw: () => void, tap: () => void): void {
  tile.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const from = toFraction(held.value, held.scale);
    dragged(tile, event, begin, (e) => {
      const f = from + (e.clientX - event.clientX - (e.clientY - event.clientY)) / TRAVEL;
      held.drag(fromFraction(Math.min(Math.max(f, 0), 1), held.scale));
      draw();
    }, () => held.drop(), tap);
  });
}
