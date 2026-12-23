// Who answers a group's input, in what order, and what they do: a group's
// "Played" section (docs/mockups/who-and-order.html, src/scene/reach.ts).
//
// The edits are pure (`withReach`, `toggled`). What the copies do is ordinary
// expressions on what they hold, the same as a link on a row makes
// (web/ui/links.ts): each tile is one made in a touch, found again by what
// hears the input and what it moves, so it can be opened and changed as any.

import { componentProperties, controlName, copyCentres, copyScope, entryOf, isArrangement, isBehaviour, isEntryUse, isHole, isShapeMade, pathName, REACH_OVER, stepKeys, waitsOf, type ArrangementRoot, type BehaviourMove, type BehaviourUse, type EntityDefinition, type EntryUse, type Made, type Reach, type Registry, type Scope } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { withArrangement } from "./compose.ts";
import { freshRack, useOf } from "./links.ts";
import { numberControl } from "./number.ts";
import type { Shape } from "../vocabulary.ts";

/** Who can answer, besides everyone; and when, besides together. */
export const WHO = ["touched", "near", "every other", "next", "random"] as const;
export const ORDER = ["touch wave", "from middle", "inward", "around", "in turn", "scattered"] as const;
/** What the copies can do, made in a touch. */
export const DOES = ["swell", "flash", "colour", "jump", "push", "leave"] as const;
export type Does = (typeof DOES)[number];
/** Those that pick one copy: in what order says nothing of one. */
const LONE = new Set(["touched", "next"]);

/** An input a group can be played by. */
export interface Heard {
  readonly input: string;
  readonly label: string;
  readonly shape: Shape;
}

/** What a group's reach for `input` picks: an entry's name, "" for its default, undefined for a formula of one's own. */
export const chosenOf = (what: Reach["who"]): string | undefined => (what === undefined ? "" : typeof what === "object" ? what.use : undefined);

/** `definition` with the group's reach for `input` changed; none (undefined) takes it away. */
export function withReach(definition: EntityDefinition, group: string, input: string, reach: Reach | undefined): EntityDefinition {
  const { reach: was, ...root } = definition.arrangements![group]!;
  const { [input]: _was, ...others } = was ?? {};
  const all = reach === undefined ? others : { ...others, [input]: reach };
  return withArrangement(definition, group, { ...root, ...(Object.keys(all).length === 0 ? {} : { reach: all }) } as ArrangementRoot);
}

/** How far a group's copies reach from its middle, at rest. */
const spanOf = (copies: readonly Scope[]) => copies.reduce((far, c) => Math.max(far, Math.hypot(c.x!, c.y!)), 0);

/** A group's copies as who and order read them. */
export function copiesOf(root: ArrangementRoot, registry: Registry): Scope[] {
  return copyCentres(root, registry).map((at, i, all) => copyScope(at, i, all.length));
}

/** A who or an order picked from its tile, with its knobs to start: near, half the group. */
export function picked(name: string, copies: readonly Scope[]): EntryUse | undefined {
  if (name === "") return undefined;
  return name === "near" ? { use: name, knobs: { reach: Math.max(10, Math.round(spanOf(copies) / 2)) } } : { use: name };
}

/** What the group's copies hold: each one's component, whose properties are every copy's. */
function heldBy(definition: EntityDefinition, group: string, registry: Registry): string[] {
  const root = definition.arrangements?.[group];
  if (root === undefined || !isArrangement(root)) return [];
  return Object.entries(root.each)
    .map(([key, made]) => (isShape(made, registry) ? controlName.each(group, [], key) : controlName.path(group, [key])))
    .filter((component) => Object.hasOwn(definition.components ?? {}, component));
}
/** Whether something the group's copies hold is still to be chosen: a motion put on it then plays whatever that is. */
export function hasSlots(definition: EntityDefinition, group: string): boolean {
  const root = definition.arrangements?.[group];
  return root !== undefined && isArrangement(root) && (Object.keys(root.each).length === 0 || Object.values(root.each).some(isHole));
}
const isShape = (made: Made, registry: Registry): boolean => isShapeMade(made) || (isEntryUse(made) && entryOf(made.use, registry).group === "shape");

/** The knob that says how far apart a group's copies sit, if its layout has one: its property and its value. */
function apart(definition: EntityDefinition, group: string, registry: Registry): { property: string; value: number } | undefined {
  const root = definition.arrangements?.[group];
  if (root === undefined || !isArrangement(root)) return undefined;
  const steps = root.steps ?? [];
  const keys = stepKeys(steps);
  for (const [k, step] of steps.entries()) {
    if (!isEntryUse(step) || step.off === true) continue;
    const entry = entryOf(step.use, registry);
    if (entry.group !== "place") continue;
    const knob = ["radius", "gap", "spread", "length"].find((name) => Object.hasOwn(entry.knobs ?? {}, name));
    const property = `${keys[k]}.${knob}`;
    const spec = componentProperties(definition.components![pathName(group)] ?? { kind: "path" }, registry)[property];
    if (knob !== undefined && spec !== undefined) return { property: `${pathName(group)}.${property}`, value: spec.rest };
  }
  return undefined;
}

/** The properties a tile moves of whatever is held, and their rests. */
const HELD_RESTS: Readonly<Record<string, number>> = { scale: 1, y: 0, "fill.l": 0, "fill.c": 0, "fill.h": 0, alpha: 1, grow: 1 };
/** Whether the group is a row or a column: its copies share its length, so one may take more of it. */
function sharesLength(definition: EntityDefinition, group: string, registry: Registry): boolean {
  const root = definition.arrangements?.[group];
  return root !== undefined && isArrangement(root) && (root.steps ?? []).some((step) => isEntryUse(step) && step.off !== true && ["row", "column"].includes(entryOf(step.use, registry).container ?? ""));
}

/** What `does` moves of what the group's copies hold; none if there is nothing there it could move. With `any`, of whatever they hold, now or later. */
export function movesOf(definition: EntityDefinition, group: string, does: Does, registry: Registry, any = hasSlots(definition, group)): BehaviourMove[] {
  const held = any ? [controlName.held(group)] : heldBy(definition, group, registry);
  const has = (component: string, property: string) => (any ? { rest: HELD_RESTS[property]! } : componentProperties(definition.components![component]!, registry)[property]);
  const each = (property: string, move: (rest: number) => Omit<BehaviourMove, "to">): BehaviourMove[] =>
    held.flatMap((component) => {
      const spec = has(component, property);
      return spec === undefined ? [] : [{ to: `${component}.${property}`, ...move(spec.rest) }];
    });
  switch (does) {
    case "swell":
      return each("scale", (rest) => ({ scale: +(0.6 * (rest || 1)).toFixed(3) }));
    case "flash":
      return [...each("fill.l", () => ({ blend: "mix", toward: 1 })), ...each("fill.c", () => ({ blend: "mix", toward: 0.02 }))];
    case "colour":
      return each("fill.h", () => ({ scale: 140 }));
    case "jump":
      return each("y", () => ({ scale: -24 }));
    case "push":
      // It takes room from its neighbours, as much again as it has.
      return sharesLength(definition, group, registry) ? each("grow", () => ({ scale: 1 })) : [];
    case "leave": {
      const knob = apart(definition, group, registry);
      return knob === undefined ? [] : [{ to: knob.property, scale: +(knob.value || 40).toFixed(2) }, ...each("alpha", (rest) => ({ scale: +(-0.8 * rest).toFixed(2) }))];
    }
  }
}

/** The expression a tile makes of `input`: a beat pulses, a hold builds, a level is followed. */
function playedBy({ input, shape }: Heard): Pick<BehaviourUse, "behaviour" | "in" | "knobs"> {
  const use = useOf({ kind: "input", input, shape }, {})!;
  return shape === "span" ? { ...use, knobs: { build: 0.6 } } : use;
}

/** The expressions that hear `input` and move the group's copies, by name; `does`, the tile each is, if one. */
export function playing(definition: EntityDefinition, racks: readonly string[], group: string, input: string, registry: Registry): { readonly rack: string; readonly use: BehaviourUse; readonly does?: Does }[] {
  const mine = [`${pathName(group)}.`, `${controlName.held(group)}.`, `${group} › `];
  const known = [false, true].flatMap((any) => DOES.map((does) => [does, movesOf(definition, group, does, registry, any).map((move) => move.to).sort().join("\u0000")] as const)).filter(([, to]) => to !== "");
  return racks.flatMap((rack) => {
    const use = definition.racks?.[rack];
    if (use === undefined || !isBehaviour(use) || !Object.values(use.in ?? {}).includes(input)) return [];
    if (!use.moves.some((move) => mine.some((start) => move.to.startsWith(start)))) return [];
    const to = use.moves.map((move) => move.to).sort().join("\u0000");
    const does = known.find(([, its]) => its === to)?.[0];
    return [{ rack, use, ...(does === undefined ? {} : { does }) }];
  });
}

export interface Played {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
}

/** What a tile does put on the group for `heard`, or taken off. The first put on answers as a wave from the touch, unless the group says otherwise. */
export function toggled(definition: EntityDefinition, racks: readonly string[], group: string, heard: Heard, does: Does, registry: Registry): Played {
  const on = playing(definition, racks, group, heard.input, registry).filter((one) => one.does === does).map((one) => one.rack);
  if (on.length > 0) {
    return { definition: { ...definition, racks: Object.fromEntries(Object.entries(definition.racks ?? {}).filter(([rack]) => !on.includes(rack))) }, racks: racks.filter((rack) => !on.includes(rack)) };
  }
  const rack = freshRack(definition, `${heard.label} ${does}`);
  const made: EntityDefinition = { ...definition, racks: { ...definition.racks, [rack]: { ...playedBy(heard), on: pathName(group), moves: movesOf(definition, group, does, registry) } } };
  return { definition: withReach(made, group, heard.input, definition.arrangements![group]!.reach?.[heard.input] ?? { order: { use: "touch wave" } }), racks: [...racks, rack] };
}

/** The library's motions a touch plays, as who, order and what the copies do (docs/stack-plan.md): their parts then each to change. */
export const PLAYED_MOTIONS: Readonly<Record<string, { readonly reach: Reach; readonly does: Does }>> = {
  "tap ripple": { reach: { order: { use: "touch wave" } }, does: "swell" },
  burst: { reach: { order: { use: "touch wave" }, over: 0.3 }, does: "leave" },
};

/** `motion` put on the group for `heard`; undefined if it has nothing there to move. */
export function withPlayed(definition: EntityDefinition, racks: readonly string[], group: string, heard: Heard, motion: string, registry: Registry): Played | undefined {
  const { reach, does } = PLAYED_MOTIONS[motion]!;
  if (movesOf(definition, group, does, registry).length === 0) return undefined;
  const on = playing(definition, racks, group, heard.input, registry).some((one) => one.does === does) ? { definition, racks } : toggled(definition, racks, group, heard, does, registry);
  return { ...on, definition: withReach(on.definition, group, heard.input, reach) };
}

export interface PlayedHooks {
  readonly registry: Registry;
  readonly racks: readonly string[];
  /** The inputs it can be played by, and which the section shows. */
  readonly inputs: readonly Heard[];
  readonly chosen: Heard;
  readonly choose: (input: string) => void;
  /** Keep an edit; a message if refused. */
  readonly change: (played: Played, said?: string) => string | undefined;
  /** Open an expression's card, where it has one. */
  readonly open?: (rack: string) => void;
  /** The group is small enough to make afresh as a slider moves. */
  readonly live: boolean;
}

/** The section: what plays the group, then who, order and what they do, each choice a tile that shows it. */
export function playedSection(definition: EntityDefinition, group: string, hooks: PlayedHooks): HTMLElement {
  const { registry, chosen } = hooks;
  const root = definition.arrangements![group]!;
  const on = playing(definition, hooks.racks, group, chosen.input, registry);
  // Before anything answers, what the first will: a wave.
  const reach = root.reach?.[chosen.input] ?? (on.length === 0 ? { order: { use: "touch wave" } } : {});
  const copies = copiesOf(root, registry);
  const set = (next: Reach) => {
    // Nothing they do yet: they swell, so who and when is seen.
    const played = on.length > 0 ? { definition, racks: hooks.racks } : toggled(definition, hooks.racks, group, chosen, "swell", registry);
    return hooks.change({ ...played, definition: withReach(played.definition, group, chosen.input, next) });
  };

  const inputs = el("div", "focus-chips played-by", ...hooks.inputs.map((heard) => {
    const b = el("button", `focus-chip small${heard.input === chosen.input ? " on" : ""}`, heard.label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(heard.input === chosen.input));
    b.addEventListener("click", () => hooks.choose(heard.input));
    return b;
  }));
  const section = el("section", "level-section played", inputs);

  const tiles = createTiles(copies, registry);
  const row = (label: string, ...content: HTMLElement[]) => section.append(el("div", "played-name", label), el("div", "played-tiles scroll-x", ...content));
  const who = chosenOf(reach.who);
  const order = chosenOf(reach.order);
  const { who: _who, ...anyone } = reach;
  const { order: _order, ...atOnce } = reach;
  row("Who", ...["", ...WHO].map((name) => tiles.tile(name || "all", who === name, { who: picked(name, copies) }, () => set(name === "" ? anyone : { ...reach, who: picked(name, copies)! }))));
  section.append(...knobs(reach.who, copies, hooks, `${group}/${chosen.input}/who`, (use) => set({ ...reach, who: use })));
  if (who === undefined || !LONE.has(who)) {
    row("Order", ...["touch wave", "", ...ORDER.slice(1)].map((name) => tiles.tile(name || "together", order === name, { order: picked(name, copies) }, () => set(name === "" ? atOnce : { ...reach, order: picked(name, copies)! }))));
    section.append(...knobs(reach.order, copies, hooks, `${group}/${chosen.input}/order`, (use) => set({ ...reach, order: use })));
    if (order !== "") {
      section.append(numberControl({
        label: "over",
        value: reach.over ?? REACH_OVER,
        scale: { min: 0.05, max: 3 },
        home: REACH_OVER,
        key: `reach:${group}/${chosen.input}/over`,
        head: [el("span", "knob-name", "over")],
        set: (value, final) => (final || hooks.live ? set({ ...reach, over: +value.toFixed(2) }) : undefined),
      }).element);
    }
  }
  const can = DOES.filter((does) => movesOf(definition, group, does, registry).length > 0);
  row("Does", ...can.map((does) => tiles.tile(does, on.some((one) => one.does === does), { does }, () => hooks.change(toggled(definition, hooks.racks, group, chosen, does, registry)))));
  const { open } = hooks;
  if (on.length > 0 && open !== undefined) {
    // Each opens as any motion does, for its times, its amounts and what else it moves.
    section.append(el("div", "focus-chips", ...on.map(({ rack }) => {
      const b = el("button", "focus-chip small path", `${rack} ›`);
      b.type = "button";
      b.addEventListener("click", () => open(rack));
      return b;
    })));
  }
  tiles.start(section);
  return section;
}

/** The knobs of a who or an order from the library, each a slider. */
function knobs(what: Reach["who"], copies: readonly Scope[], hooks: PlayedHooks, key: string, set: (use: EntryUse) => string | undefined): HTMLElement[] {
  if (typeof what !== "object") return [];
  const far = spanOf(copies);
  return Object.entries(entryOf(what.use, hooks.registry).knobs ?? {}).map(([knob, spec]) => {
    const value = Number(what.knobs?.[knob] ?? spec.default);
    // How near is no farther than the group goes.
    const max = what.use === "near" ? Math.min(spec.max, Math.max(value, Math.ceil(far * 2), 50)) : Math.min(spec.max, Math.max(value, spec.whole === true ? 12 : spec.max));
    return numberControl({
      label: knob,
      value,
      scale: { min: spec.min, max, ...(spec.whole === true ? { whole: true } : {}) },
      home: spec.default,
      key: `reach:${key}/${knob}`,
      head: [el("span", "knob-name", knob)],
      set: (next, final) => (final || hooks.live ? set({ ...what, knobs: { ...what.knobs, [knob]: spec.whole === true ? Math.round(next) : +next.toFixed(2) } }) : undefined),
    }).element;
  });
}

/** Copies past this many are a blur in a tile: it shows a small honeycomb instead. */
const DRAWN_UP_TO = 90;
const HONEYCOMB: readonly Scope[] = [0, 1, 2].flatMap((ring) => Array.from({ length: Math.max(1, ring * 6) }, (_, k) => {
  const side = Math.floor(k / Math.max(1, ring));
  const along = (k % Math.max(1, ring)) / Math.max(1, ring);
  const corner = (c: number) => ({ x: ring * Math.cos((c * Math.PI) / 3), y: ring * Math.sin((c * Math.PI) / 3) });
  const [a, b] = [corner(side), corner(side + 1)];
  return { x: a.x + (b.x - a.x) * along, y: a.y + (b.y - a.y) * along };
})).map((at, i, all) => copyScope(at, i, all.length));
const [WIDTH, HEIGHT] = [60, 46];
/** Seconds between the touches a tile plays, and how long one takes to cross it. */
const EVERY = 1.9;
const ACROSS = 0.9;

/** Tiles that each play their choice on the group's own copies, over and over, while in view. */
function createTiles(own: readonly Scope[], registry: Registry) {
  const copies = own.length > 1 && own.length <= DRAWN_UP_TO ? own : HONEYCOMB;
  const far = spanOf(copies) || 1;
  const [xs, ys] = [copies.map((c) => c.x!), copies.map((c) => c.y!)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((WIDTH - 16) / Math.max(right - left, 0.01), (HEIGHT - 16) / Math.max(bottom - top, 0.01));
  const size = Math.min(3.2, Math.max(1.3, 12 / Math.sqrt(copies.length)));
  const drawn: { readonly canvas: HTMLCanvasElement; readonly shows: { who?: EntryUse | undefined; order?: EntryUse | undefined; does?: Does }; seen: boolean; turn: number; waits: readonly number[] }[] = [];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paint = (tile: (typeof drawn)[number], now: number) => {
    const turn = Math.floor(now / EVERY);
    if (turn !== tile.turn) {
      tile.turn = turn;
      // Near one copy, another each time, so what follows the finger is seen to.
      const at = copies[(turn * 5 + 1) % copies.length]!;
      const { who, order } = tile.shows;
      const reach: Reach = { over: ACROSS, ...(who === undefined ? {} : { who: who.use === "near" ? { use: "near", knobs: { reach: far * 0.6 } } : who }), ...(order === undefined ? {} : { order }) };
      tile.waits = waitsOf(reach, copies, { x: at.x!, y: at.y!, tap: turn }, registry);
    }
    const g = tile.canvas.getContext("2d");
    if (g === null) return;
    const dpr = tile.canvas.width / WIDTH;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, WIDTH, HEIGHT);
    const since = still ? 0 : now - turn * EVERY - 0.1;
    const { does } = tile.shows;
    // One that pushes is seen only where one answers and the rest do not: the one near the touch.
    const lone = (turn * 5 + 1) % copies.length;
    const levels = copies.map((_, i) => {
      const wait = does === "push" ? (i === lone ? 0 : -1) : tile.waits[i]!;
      const on = since - wait;
      // Still, a tile shows who answers, and in what order by how bright.
      return wait < 0 ? 0 : still ? 1 - (0.85 * wait) / ACROSS : on < 0 ? 0 : on < 0.08 ? on / 0.08 : Math.max(0, 1 - (on - 0.08) / 0.55) ** 2;
    });
    copies.forEach((copy, i) => {
      const v = levels[i]!;
      let [x, y, r, light, hue, alpha] = [WIDTH / 2 + (copy.x! - (left + right) / 2) * scale, HEIGHT / 2 + (copy.y! - (top + bottom) / 2) * scale, size, 0.5 + 0.45 * v, 275, 1];
      if (does !== undefined) light = 0.72;
      if (does === "swell" || does === undefined) r *= 1 + 0.6 * v;
      if (does === "flash") light = 0.5 + 0.5 * v;
      if (does === "colour") hue += 140 * v;
      if (does === "jump") y -= 7 * v;
      if (does === "push") [x, r] = [x + Math.sign(copy.x! - copies[lone]!.x!) * 5 * levels[lone]!, r * (1 + 0.8 * v)];
      if (does === "leave") [x, y, alpha] = [x + ((x - WIDTH / 2) * v) / 2, y + ((y - HEIGHT / 2) * v) / 2, 1 - 0.75 * v];
      g.globalAlpha = alpha;
      g.fillStyle = `oklch(${light} 0.13 ${hue})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    });
  };

  return {
    tile(label: string, on: boolean, shows: (typeof drawn)[number]["shows"], then: () => void): HTMLElement {
      const canvas = document.createElement("canvas");
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(WIDTH * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      canvas.setAttribute("aria-hidden", "true");
      drawn.push({ canvas, shows, seen: false, turn: -1, waits: [] });
      const b = el("button", `played-tile${on ? " on" : ""}`, canvas, el("span", "", label));
      b.type = "button";
      b.setAttribute("aria-pressed", String(on));
      b.addEventListener("click", then);
      return b;
    },
    /** Draw while `section` is on the page, only what is in view. */
    start(section: HTMLElement): void {
      const byCanvas = new Map<Element, (typeof drawn)[number]>(drawn.map((tile) => [tile.canvas, tile]));
      const watch = new IntersectionObserver((entries) => {
        for (const entry of entries) byCanvas.get(entry.target)!.seen = entry.isIntersecting;
        if (still) for (const tile of drawn) if (tile.seen) paint(tile, 0);
      });
      for (const { canvas } of drawn) watch.observe(canvas);
      if (still) return;
      let shown = false;
      const next = (now: number) => {
        if (section.isConnected) shown = true;
        else if (shown) return watch.disconnect();
        for (const tile of drawn) if (tile.seen) paint(tile, now / 1000);
        requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    },
  };
}
