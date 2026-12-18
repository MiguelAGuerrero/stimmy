// Racks: a named bundle of devices (preset instances and primitives) and the
// links that let them drive an entity's properties, assigned and removed as
// one, like a DAW's rack. A preset writes nodes; a rack is nodes *and* links,
// with how much each one moves. (Called behaviours before step 35.)
//
// `compose` assigns racks to an entity: it merges their nodes and links
// into the entity's own patch. The library's racks, such as breathing,
// are in src/library/racks/. The result is an ordinary patch, so it
// compiles to the same primitives as one written by hand.

import type { Node } from "../core/index.ts";
import type { Link, Patch } from "../core/index.ts";
import type { ExposedEvent } from "./entity.ts";

export interface Rack {
  readonly nodes: Readonly<Record<string, Node>>;
  readonly links: readonly Link[];
  /** Events it announces when assigned to an entity (see `assemble` in entity.ts). */
  readonly events?: Readonly<Record<string, ExposedEvent>>;
}

/** Which properties a rack drives, and how much: property name → scale. */
export type Drives = Readonly<Record<string, number>>;

/** One link from `from` to each driven property, scaled by its amount. */
export function drive(from: string, drives: Drives): Link[] {
  return Object.entries(drives).map(([to, scale]) => ({ from, to, scale }));
}

/**
 * The entity `base` with `racks` assigned: their nodes added to its
 * nodes and their links after its links. A name used twice is an error, so a
 * rack can never quietly replace a node of the entity or of another
 * rack.
 */
export function compose(base: Patch, racks: readonly Rack[]): Patch {
  const nodes: Record<string, Node> = { ...base.nodes };
  const links: Link[] = [...base.links];
  for (const rack of racks) {
    for (const [id, node] of Object.entries(rack.nodes)) {
      if (id in nodes || id in base.properties) throw new Error(`a rack's node "${id}" is already in the patch`);
      nodes[id] = node;
    }
    links.push(...rack.links);
  }
  return { properties: base.properties, nodes, links };
}
