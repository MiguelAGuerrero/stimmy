// Edits to the effects on a scene's root (docs/effects-plan.md), as pure
// functions of its definition: one added, taken off, switched off, moved in
// the order, or its usual links put on and taken off. The focus bar
// (ui/focus.ts) makes them.

import type { Link } from "../../src/core/index.ts";
import { isBehaviour, isMapping, type EffectUse, type EntityDefinition, type RackDefinition } from "../../src/scene/index.ts";
import { TURNS } from "../scenes/build.ts";

/** A link an effect of some kind usually has, in words: from a node or parameter of the root to one of its knobs. */
export interface UsualLink {
  readonly label: string;
  readonly from: string;
  readonly knob: string;
  readonly scale: number;
}

/** What moves each kind when it is added: an effect is played, not only set. */
export const USUAL_LINKS: Readonly<Record<string, readonly UsualLink[]>> = {
  kaleidoscope: [
    { label: "hold turns it", from: "turns", knob: "angle", scale: 1 },
    { label: "tap zooms it", from: "energy", knob: "zoom", scale: 0.3 },
  ],
  trails: [
    { label: "hold lengthens them", from: "heat", knob: "length", scale: 1.2 },
    { label: "tap throws them out", from: "energy", knob: "drift", scale: 1 },
  ],
  bloom: [
    { label: "hold brightens it", from: "heat", knob: "amount", scale: 0.6 },
    { label: "tap flares it", from: "energy", knob: "amount", scale: 0.6 },
  ],
};

const isIt = (link: Link, effect: string, usual: UsualLink) => link.from === usual.from && link.to === `${effect}.${usual.knob}`;

/** Whether the root's effect has this usual link. */
export const hasLink = (definition: EntityDefinition, effect: string, usual: UsualLink): boolean => definition.links.some((link) => isIt(link, effect, usual));

/** The nodes that turn things are there only while a link reads them: their clock never rests, and the page can only rest if every clock does. */
function turned(definition: EntityDefinition): EntityDefinition {
  const needed = definition.links.some((link) => link.from === "turns");
  const others = Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !Object.hasOwn(TURNS, id)));
  return { ...definition, nodes: needed ? { ...others, ...TURNS } : others };
}

/** The definition with one of an effect's usual links put on, or taken off. */
export function withLink(definition: EntityDefinition, effect: string, usual: UsualLink, on: boolean): EntityDefinition {
  const links = definition.links.filter((link) => !isIt(link, effect, usual));
  return turned({ ...definition, links: on ? [...links, { from: usual.from, to: `${effect}.${usual.knob}`, scale: usual.scale }] : links });
}

/** The definition with an effect of `kind` added last, its usual links on it, and its name: the kind's, numbered if taken. */
export function withEffect(definition: EntityDefinition, kind: string): { readonly definition: EntityDefinition; readonly name: string } {
  let name = kind;
  for (let n = 2; Object.hasOwn(definition.effects ?? {}, name); n++) name = `${kind} ${n}`;
  let next: EntityDefinition = { ...definition, effects: { ...definition.effects, [name]: { kind } } };
  for (const usual of USUAL_LINKS[kind] ?? []) next = withLink(next, name, usual, true);
  return { definition: next, name };
}

/** The definition without the effect `name`, or anything that moved its knobs. */
export function withoutEffect(definition: EntityDefinition, name: string): EntityDefinition {
  const { [name]: _, ...effects } = definition.effects ?? {};
  const stays = (item: { readonly to: string }) => !item.to.startsWith(`${name}.`);
  // A mapping left with nothing to set stays, unlinked, so the racks assigned are still there.
  const cut = (use: RackDefinition): RackDefinition =>
    isMapping(use) ? { ...use, targets: use.targets.filter(stays) }
    : isBehaviour(use) ? { ...use, moves: use.moves.filter(stays) }
    : "links" in use && Array.isArray(use.links) ? ({ ...use, links: (use.links as Link[]).filter(stays) } as RackDefinition)
    : use;
  return turned({
    ...definition,
    effects,
    links: definition.links.filter(stays),
    ...(definition.racks === undefined ? {} : { racks: Object.fromEntries(Object.entries(definition.racks).map(([rack, use]) => [rack, cut(use)])) }),
  });
}

/** The definition with the effect `name` switched off, or on again. */
export function effectSwitched(definition: EntityDefinition, name: string, on: boolean): EntityDefinition {
  const { off: _, ...use } = definition.effects![name]!;
  return { ...definition, effects: { ...definition.effects, [name]: on ? use : { ...use, off: true } } };
}

/** The definition with the effect `name` moved `by` places in the order they are done, kept within it. */
export function effectMoved(definition: EntityDefinition, name: string, by: number): EntityDefinition {
  const all = Object.entries(definition.effects ?? {});
  const from = all.findIndex(([it]) => it === name);
  const [moved] = all.splice(from, 1) as [[string, EffectUse]];
  all.splice(Math.min(all.length, Math.max(0, from + by)), 0, moved);
  return { ...definition, effects: Object.fromEntries(all) };
}
