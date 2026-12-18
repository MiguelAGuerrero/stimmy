// Components: a patch with a declared surface. The patch is the component's
// insides; `exposes` is all the rest of the scene may use:
//
//   properties  the values a renderer reads (radius, glow, colour ...)
//   events      named moments, each a flag of the patch, carrying values
//
// Components see each other only through events: nothing outside reads a
// component's nodes or states. A change of state that matters outside is
// announced as an event ("excited"), so its insides can be renamed or rebuilt
// without breaking anything that listens.

import { compose, type Behaviour } from "./behaviour.ts";
import { checkEvents, type EventRule } from "./events.ts";
import type { Patch } from "../core/index.ts";
import type { State } from "../core/index.ts";

/** An event a component announces: on steps where `when` is non-zero, carrying the named nodes' values. */
export interface ExposedEvent {
  readonly when: string;
  readonly carry?: Readonly<Record<string, string>>;
}

export interface Surface {
  readonly properties: readonly string[];
  readonly events: Readonly<Record<string, ExposedEvent>>;
}

export interface Component {
  readonly patch: Patch;
  readonly exposes: Surface;
}

/**
 * The component `base` with `behaviours` assigned: their nodes and links
 * composed into its patch (see `compose`), and the events they announce added
 * to its surface. An event name used twice is an error.
 */
export function assemble(base: Component, behaviours: readonly Behaviour[]): Component {
  const events: Record<string, ExposedEvent> = { ...base.exposes.events };
  for (const behaviour of behaviours) {
    for (const [name, event] of Object.entries(behaviour.events ?? {})) {
      if (name in events) throw new Error(`the event "${name}" is announced twice`);
      events[name] = event;
    }
  }
  return {
    patch: compose(base.patch, behaviours),
    exposes: { properties: base.exposes.properties, events },
  };
}

/** The component's events as rules for the events module. */
export function eventRules(component: Component): EventRule[] {
  return Object.entries(component.exposes.events).map(([name, event]) => ({ name, ...event }));
}

/** Check that every exposed property is a property of the patch and every event reads nodes that exist. */
export function checkComponent(component: Component): void {
  for (const name of component.exposes.properties) {
    if (!(name in component.patch.properties)) throw new Error(`the exposed property "${name}" is not a property of the patch`);
  }
  checkEvents(component.patch, eventRules(component));
}

/** The exposed properties' values in `state`: all a renderer should read. */
export function exposedValues(component: Component, state: State): Record<string, number> {
  return Object.fromEntries(component.exposes.properties.map((name) => [name, state.values[name]!]));
}
