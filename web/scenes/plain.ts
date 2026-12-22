// Scenes kept before step 212, brought forward. Until then every scene of
// one's own was made with three values built in, "energy", "heat" and "build":
// a tap pulsed the first, a hold built the second, the build-up slider gave
// the third, and links read them. They were expressions under another name, so
// that is what they become: a pulse a tap plays, a swell a hold plays, each
// moving what read it, and the build-up read as the input it is. One that
// nothing read was doing nothing, and goes.

import { isBehaviour, isMapping, type BehaviourMove, type BehaviourUse, type EntityDefinition, type Json, type NodeDefinition, type Placement, type RackDefinition } from "../../src/scene/index.ts";
import type { Link } from "../../src/core/index.ts";
import { HELD, TAPPED, turnsBy } from "./build.ts";

/** The nodes that turned a kaleidoscope: a spin, written out. */
const TURNING = ["held", "hurry", "pushed", "pace", "wheel.dt", "wheel.by", "wheel.was", "wheel", "turns"];

const componentOf = (property: string) => property.slice(0, property.indexOf("."));

/** Every string in `value` that is `from`, made `to`. */
function renamed<T>(value: T, names: Readonly<Record<string, string>>): T {
  if (typeof value === "string") return (Object.hasOwn(names, value) ? names[value] : value) as T;
  if (Array.isArray(value)) return value.map((item) => renamed(item, names)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, renamed(item, names)])) as T;
}

/** `placement` with nothing built in; one that has nothing of the kind is returned as it is. */
export function withoutPresets(placement: Placement): Placement {
  const { feeds, ...definition } = placement.definition;
  if (feeds === undefined || !["energy", "heat"].every((name) => Object.hasOwn(feeds.gives, name))) return placement;

  const racks = definition.racks ?? {};
  const taken = { ...definition.nodes, ...definition.properties, ...racks };
  const fresh = (name: string): string => {
    let at = name;
    for (let n = 2; Object.hasOwn(taken, at); n++) at = `${name} ${n}`;
    (taken as Record<string, unknown>)[at] = true;
    return at;
  };
  const turned = definition.links.filter((link) => link.from === "turns");
  const nodes = turned.length === 0 ? definition.nodes : Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !TURNING.includes(id)));
  const pulse = fresh("pulse");
  const swell = fresh("swell");
  const names = { energy: `${pulse}.amount`, heat: `${swell}.amount`, build: "mod" };

  // A link that only says how far becomes one of the motion's moves; any other stays a link, from the motion.
  const moves: Record<string, BehaviourMove[]> = { energy: [], heat: [] };
  const links: Link[] = [];
  for (const link of definition.links) {
    if (link.from === "turns") continue;
    const plain = Object.keys(link).every((key) => ["from", "to", "scale", "blend", "toward"].includes(key)) && link.blend !== "set" && link.blend !== "multiply";
    if (typeof link.from === "string" && Object.hasOwn(moves, link.from) && plain) {
      const { from, ...move } = link;
      moves[from as string]!.push(move as BehaviourMove);
    } else links.push(typeof link.from === "string" ? { ...link, from: renamed(link.from, names) } : link);
  }
  // Only what reads: a rack's own name, or what it moves, is never one of these.
  const kept: Record<string, RackDefinition> = Object.fromEntries(Object.entries(racks).map(([name, use]) => [name,
    isBehaviour(use) ? { ...use, moves: renamed(use.moves, names), ...(use.in === undefined ? {} : { in: renamed(use.in, names) }), ...(use.adds === undefined ? {} : { adds: renamed(use.adds, names) }) }
    : isMapping(use) ? { ...use, map: renamed(use.map, names) }
    : renamed(use, names)]));

  // Where a motion that moves nothing itself is: beside the first thing that reads it.
  const beside = (ref: string): string | undefined => {
    for (const use of Object.values(kept)) {
      if (isBehaviour(use) && JSON.stringify([use.in, use.adds, use.moves]).includes(`"${ref}"`)) return use.on;
      if (isMapping(use) && use.map === ref && use.targets.length > 0) return componentOf(use.targets[0]!.to);
    }
    const link = links.find((l) => l.from === ref) ?? (JSON.stringify(nodes).includes(`"${ref}"`) ? links[0] : undefined);
    return link === undefined ? undefined : componentOf(link.to);
  };
  const plainNodes = renamed(nodes as unknown as Json, names) as unknown as Record<string, NodeDefinition>;
  const added: Record<string, BehaviourUse> = {};
  const turns = turned.map((link): [string, BehaviourUse] => {
    const use = turnsBy(componentOf(link.to), swell);
    return [fresh("turn"), { ...use, moves: [{ to: link.to, scale: 360 * link.scale }] }];
  });
  const add = (name: string, how: typeof TAPPED | typeof HELD, own: readonly BehaviourMove[], knobs: unknown) => {
    const plays = how === HELD && turns.length > 0 ? turns[0]![1].on : undefined;
    const on = own.length > 0 ? componentOf(own[0]!.to) : beside(`${name}.amount`) ?? plays;
    if (on === undefined) return;
    added[name] = { ...how, on, ...(knobs === undefined ? {} : { knobs: knobs as NonNullable<BehaviourUse["knobs"]> }), moves: own };
  };
  const knobsOf = (id: string) => (feeds.nodes[id] as { knobs?: unknown } | undefined)?.knobs;
  add(pulse, TAPPED, moves.energy!, knobsOf("pulse"));
  add(swell, HELD, moves.heat!, knobsOf("swell"));
  Object.assign(added, Object.fromEntries(turns));

  const { energy: _e, heat: _h, build: _b, ...parameters } = definition.exposes.parameters ?? {};
  const { parameters: _p, ...exposes } = definition.exposes;
  const next: EntityDefinition = {
    ...definition,
    nodes: plainNodes,
    links,
    ...(Object.keys(added).length === 0 ? {} : { racks: { ...added, ...kept } }),
    ...(Object.keys(added).length === 0 && definition.racks !== undefined ? { racks: kept } : {}),
    exposes: Object.keys(parameters).length === 0 ? exposes : { ...exposes, parameters },
  };
  return { ...placement, definition: next, racks: [...Object.keys(added), ...placement.racks] };
}
