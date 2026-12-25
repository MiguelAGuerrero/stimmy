// What a group's copies do when an input plays them, and how late and how
// strongly each hears it (src/scene/reach.ts): the edits the Slots view makes
// (web/ui/slots.ts), as it is drawn from here.
//
// The edits are pure (`withReach`, `toggled`). What the copies do is ordinary
// motions on what they hold, the same as a link on a row makes
// (web/ui/links.ts): each tile is one made in a touch, found again by what
// hears the input and what it moves, so it can be opened and changed as any.

import { componentProperties, controlName, copiesAfter, copyCentres, copyScope, entryOf, isArrangement, isBehaviour, isEntryUse, isHole, isShapeMade, pathName, REACH_OVER, stepKeys, waitsOf, type ArrangementRoot, type BehaviourMove, type BehaviourUse, type EntityDefinition, type EntryUse, type Made, type Reach, type Registry, type Scope } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { withArrangement } from "./compose.ts";
import { freshRack, useOf } from "./links.ts";
import { counted, numberControl } from "./number.ts";
import type { Shape } from "../vocabulary.ts";

/** What the copies can do, made in a touch. */
export const DOES = ["height", "width", "swell", "turn", "colour", "opacity", "flash", "jump", "push", "leave"] as const;
export type Does = (typeof DOES)[number];
/** An input a group can be played by. */
export interface Heard {
  readonly input: string;
  readonly label: string;
  readonly shape: Shape;
}

/** `definition` with the group's reach for `input` changed; none (undefined) takes it away. */
export function withReach(definition: EntityDefinition, group: string, input: string, reach: Reach | undefined): EntityDefinition {
  const { reach: was, ...root } = definition.arrangements![group]!;
  const { [input]: _was, ...others } = was ?? {};
  const all = reach === undefined ? others : { ...others, [input]: reach };
  return withArrangement(definition, group, { ...root, ...(Object.keys(all).length === 0 ? {} : { reach: all }) } as ArrangementRoot);
}

/** How far a group's copies reach from its middle, at rest. */
const spanOf = (copies: readonly Scope[]) => copies.reduce((far, c) => Math.max(far, Math.hypot(c.x!, c.y!)), 0);

/** A group's copies as who and order read them: along its path, or, with nothing that places them (a plain group's one), where they are. */
export function copiesOf(root: ArrangementRoot, registry: Registry): Scope[] {
  const along = copyCentres(root, registry);
  return (along.length > 0 ? along : copiesAfter(root, Infinity, registry)).map((at, i, all) => copyScope(at, i, all.length));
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
const HELD_RESTS: Readonly<Record<string, number>> = { scale: 1, tall: 1, stretch: 1, angle: 0, opacity: 1, y: 0, "fill.l": 0, "fill.c": 0, "fill.h": 0, alpha: 1, grow: 1 };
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
  // What is there at rest is a share of the most it comes to, and a motion gives the rest back: a curve over the slots is then their ceiling.
  const fills = (property: string) => each(property, () => ({ scale: 0.8, fills: true }));
  switch (does) {
    case "height":
      return fills("tall");
    case "width":
      return fills("stretch");
    case "opacity":
      return fills("opacity");
    case "turn":
      return each("angle", () => ({ scale: 90 }));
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

/** The motion a tile makes of `input`: a beat pulses, a hold builds, a level is followed. */
function playedBy({ input, shape }: Heard): Pick<BehaviourUse, "behaviour" | "in" | "knobs"> {
  const use = useOf({ kind: "input", input, shape }, {})!;
  return shape === "span" ? { ...use, knobs: { build: 0.6 } } : use;
}

/** The motions that hear `input` and move the group's copies, by name; `does`, the tile each is, if one. */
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

/** A wave from where it is touched, for a group that says nothing yet of when its copies answer. */
export const WAVE: Reach = { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.5 }] } };

/** What a tile does put on the group for `heard`, or taken off. The first put on answers as a wave from the touch, unless the group says otherwise. */
export function toggled(definition: EntityDefinition, racks: readonly string[], group: string, heard: Heard, does: Does, registry: Registry): Played {
  const on = playing(definition, racks, group, heard.input, registry).filter((one) => one.does === does).map((one) => one.rack);
  if (on.length > 0) {
    return { definition: { ...definition, racks: Object.fromEntries(Object.entries(definition.racks ?? {}).filter(([rack]) => !on.includes(rack))) }, racks: racks.filter((rack) => !on.includes(rack)) };
  }
  const rack = freshRack(definition, `${heard.label} ${does}`);
  const made: EntityDefinition = { ...definition, racks: { ...definition.racks, [rack]: { ...playedBy(heard), on: pathName(group), moves: movesOf(definition, group, does, registry) } } };
  return { definition: withReach(made, group, heard.input, definition.arrangements![group]!.reach?.[heard.input] ?? WAVE), racks: [...racks, rack] };
}

/** The library's motions a touch plays, as who, order and what the copies do (docs/stack-plan.md): their parts then each to change. */
export const PLAYED_MOTIONS: Readonly<Record<string, { readonly reach: Reach; readonly does: Does }>> = {
  "tap ripple": { reach: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.8 }] } }, does: "swell" },
  burst: { reach: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.3 }] } }, does: "leave" },
};

/** `motion` put on the group for `heard`; undefined if it has nothing there to move. */
export function withPlayed(definition: EntityDefinition, racks: readonly string[], group: string, heard: Heard, motion: string, registry: Registry): Played | undefined {
  const { reach, does } = PLAYED_MOTIONS[motion]!;
  if (movesOf(definition, group, does, registry).length === 0) return undefined;
  const on = playing(definition, racks, group, heard.input, registry).some((one) => one.does === does) ? { definition, racks } : toggled(definition, racks, group, heard, does, registry);
  return { ...on, definition: withReach(on.definition, group, heard.input, reach) };
}
