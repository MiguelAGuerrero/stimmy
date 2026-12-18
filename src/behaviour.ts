// Behaviours: what a component does, as a piece of patch that can be assigned
// to it. A preset writes nodes; a behaviour is nodes *and* the links that let
// them drive the component's properties, with how much each one moves.
//
// `compose` assigns behaviours to a component: it merges their nodes and links
// into the component's own patch. The result is an ordinary patch, so it
// compiles to the same primitives as one written by hand.

import type { Node } from "./graph.ts";
import type { Link, Patch } from "./link.ts";
import type { ExposedEvent } from "./component.ts";
import { oscillator } from "./presets/index.ts";

export interface Behaviour {
  readonly nodes: Readonly<Record<string, Node>>;
  readonly links: readonly Link[];
  /** Events it announces when assigned to a component (see `assemble` in component.ts). */
  readonly events?: Readonly<Record<string, ExposedEvent>>;
}

/** Which properties a behaviour drives, and how much: property name → scale. */
export type Drives = Readonly<Record<string, number>>;

/** One link from `from` to each driven property, scaled by its amount. */
export function drive(from: string, drives: Drives): Link[] {
  return Object.entries(drives).map(([to, scale]) => ({ from, to, scale }));
}

/**
 * The component `base` with `behaviours` assigned: their nodes added to its
 * nodes and their links after its links. A name used twice is an error, so a
 * behaviour can never quietly replace a node of the component or of another
 * behaviour.
 */
export function compose(base: Patch, behaviours: readonly Behaviour[]): Patch {
  const nodes: Record<string, Node> = { ...base.nodes };
  const links: Link[] = [...base.links];
  for (const behaviour of behaviours) {
    for (const [id, node] of Object.entries(behaviour.nodes)) {
      if (id in nodes || id in base.properties) throw new Error(`a behaviour's node "${id}" is already in the patch`);
      nodes[id] = node;
    }
    links.push(...behaviour.links);
  }
  return { properties: base.properties, nodes, links };
}

// ---------------------------------------------------------------- the library's behaviours

/**
 * Breathing: one slow, smooth cycle every `period` seconds on the component's
 * own clock, whatever the inputs are doing. `id` goes from 0 to 1 and back;
 * `drives` says which properties it moves and how far at the top of a breath.
 */
export function breathing(id: string, { period = 4.5, drives }: { period?: number; drives: Drives }): Behaviour {
  return { nodes: oscillator(id, { low: 0, high: 1, period }), links: drive(id, drives) };
}
