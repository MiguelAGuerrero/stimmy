// Edits to the effects on a scene's root (docs/effects-plan.md), as pure
// functions of its definition: one added, taken off, switched off, moved in
// the order, or its usual links put on and taken off. The focus bar
// (ui/focus.ts) makes them.

import type { Link } from "../../src/core/index.ts";
import { isBehaviour, isMapping, type BehaviourUse, type EffectUse, type EntityDefinition, type RackDefinition } from "../../src/scene/index.ts";
import { HELD, TAPPED, turnsBy } from "../scenes/build.ts";
import { freshRack } from "./links.ts";
import { playedBy } from "./motion-links.ts";

/** A link an effect of some kind usually has, in words: what plays it, and the knob it moves. */
export interface UsualLink {
  readonly label: string;
  /** A tap's pulse, a hold's swell, or a slow spin a hold's swell hurries. */
  readonly by: "tap" | "hold" | "turn";
  readonly knob: string;
  readonly scale: number;
}

/** What moves each kind when it is added: an effect is played, not only set. */
export const USUAL_LINKS: Readonly<Record<string, readonly UsualLink[]>> = {
  kaleidoscope: [
    { label: "hold turns it", by: "turn", knob: "angle", scale: 360 },
    { label: "tap zooms it", by: "tap", knob: "zoom", scale: 0.3 },
  ],
  trails: [
    { label: "hold lengthens them", by: "hold", knob: "length", scale: 1.2 },
    { label: "tap throws them out", by: "tap", knob: "drift", scale: 1 },
  ],
  bloom: [
    { label: "hold brightens it", by: "hold", knob: "amount", scale: 0.6 },
    { label: "tap flares it", by: "tap", knob: "amount", scale: 0.6 },
  ],
};

const PLAYS = { tap: TAPPED, hold: HELD } as const;
/** Whether `use` is the kind of motion a usual link is made of. */
const isBy = (use: RackDefinition, by: UsualLink["by"]): use is BehaviourUse =>
  isBehaviour(use) && (by === "turn" ? use.behaviour === "spins"
    : use.behaviour === PLAYS[by].behaviour && (by === "tap" ? use.in?.beat === TAPPED.in.beat : use.in?.hold === HELD.in.hold));
const racksOf = (definition: EntityDefinition) => Object.entries(definition.racks ?? {});

/** Whether the root's effect has this usual link. */
export const hasLink = (definition: EntityDefinition, effect: string, usual: UsualLink): boolean =>
  racksOf(definition).some(([, use]) => isBy(use, usual.by) && use.moves.some((move) => move.to === `${effect}.${usual.knob}`));

/** `definition` with these racks, less the motions that neither move nor play anything: a clock left running would never let the page rest. */
function withRacks(definition: EntityDefinition, racks: Readonly<Record<string, RackDefinition>>): EntityDefinition {
  const { racks: _, ...rest } = definition;
  let left: EntityDefinition = { ...rest, racks };
  for (;;) {
    const idle = racksOf(left).find(([name, use]) => isBehaviour(use) && use.moves.length === 0 && use.events === undefined && !playedBy(left, name).some((played) => played.rack !== name) && !JSON.stringify([left.nodes, left.links]).includes(`"${name}.`));
    if (idle === undefined) break;
    left = { ...rest, racks: Object.fromEntries(racksOf(left).filter(([name]) => name !== idle[0])) };
  }
  return Object.keys(left.racks!).length === 0 ? rest : left;
}

/** The definition with the motion a tap or a hold plays, and its name: the one it has, or one made on `effect`, moving nothing yet. */
function played(definition: EntityDefinition, by: "tap" | "hold", effect: string): { definition: EntityDefinition; rack: string } {
  const has = racksOf(definition).find(([, use]) => isBy(use, by));
  if (has !== undefined) return { definition, rack: has[0] };
  const rack = freshRack(definition, PLAYS[by].behaviour);
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: { ...PLAYS[by], on: effect, moves: [] } } }, rack };
}

/** The definition with one of an effect's usual links put on, or taken off. */
export function withLink(definition: EntityDefinition, effect: string, usual: UsualLink, on: boolean): EntityDefinition {
  const to = `${effect}.${usual.knob}`;
  const cut = Object.fromEntries(racksOf(definition).map(([name, use]) => [name, isBy(use, usual.by) ? { ...use, moves: use.moves.filter((move) => move.to !== to) } : use]));
  if (!on) return withRacks(definition, cut);
  const { definition: next, rack } = played({ ...definition, racks: cut }, usual.by === "turn" ? "hold" : usual.by, effect);
  if (usual.by === "turn") return withRacks(next, { ...next.racks, [freshRack(next, "turn")]: turnsBy(effect, rack) });
  const use = next.racks![rack] as BehaviourUse;
  return withRacks(next, { ...next.racks, [rack]: { ...use, moves: [...use.moves, { to, scale: usual.scale }] } });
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
  const other = Object.keys(effects)[0];
  // A mapping left with nothing to set stays, unlinked, so the racks assigned are still there.
  const cut = (use: RackDefinition): RackDefinition => {
    if (isMapping(use)) return { ...use, targets: use.targets.filter(stays) };
    if (!isBehaviour(use)) return "links" in use && Array.isArray(use.links) ? ({ ...use, links: (use.links as Link[]).filter(stays) } as RackDefinition) : use;
    const moves = use.moves.filter(stays);
    // On the effect that goes, it is on what it still moves, or beside what it plays.
    const on = use.on !== name ? use.on : moves[0] === undefined ? other ?? name : moves[0].to.slice(0, moves[0].to.indexOf("."));
    return { ...use, on, moves };
  };
  return withRacks({ ...definition, effects, links: definition.links.filter(stays) }, Object.fromEntries(racksOf(definition).map(([rack, use]) => [rack, cut(use)])));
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
