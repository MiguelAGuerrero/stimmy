// Routes: what an event causes, as plain data. A route listens for one event
// of one entity (or of any instance of one template) and does one thing:
//
//   spawn  wake an instance of a template; the event's carried values become
//          its starting inputs, held for its life
//   give   give an entity an input for one step: the next one
//
//   { from: "circle", on: "excited tap", spawn: "ring" }
//   { from: "circle", on: "excited", give: { to: "small", input: "tap", value: 1 } }
//
// Everything a route does takes effect on the next step: a spawned instance
// first steps then, and a given input is read then. So no entity sees another
// within a step, and the order entities step in never changes the result.
// The names follow glTF's KHR_interactivity loosely: events flow out of an
// entity's surface, along routes, into another's inputs.

import type { Event } from "./events.ts";

interface RouteBase {
  /** The entity, or the template whose instances, announce the event. */
  readonly from: string;
  /** The event's name. Every template instance also announces "ended" when its life is up. */
  readonly on: string;
}

export interface SpawnRoute extends RouteBase {
  /** The template to wake an instance of. */
  readonly spawn: string;
}

export interface GiveRoute extends RouteBase {
  readonly give: {
    readonly to: string;
    readonly input: string;
    /** A number, or the name of a value the event carries. */
    readonly value: number | string;
  };
}

export type Route = SpawnRoute | GiveRoute;

/** The event every template instance announces on the step its life is up. */
export const ENDED = "ended";

/** An event, and the entity that announced it: for a template's instance, the template and which instance. */
export interface SceneEvent extends Event {
  readonly entity: string;
  readonly instance?: number;
}

/** What a route did with an event: the instance it woke, or the input it gave. */
export type Routed =
  | { readonly event: SceneEvent; readonly route: SpawnRoute; readonly instance: number }
  | { readonly event: SceneEvent; readonly route: GiveRoute; readonly value: number };

/** The value a give route gives for `event`, or undefined if the event does not carry it. */
export function givenValue(route: GiveRoute, event: Event): number | undefined {
  return typeof route.give.value === "number" ? route.give.value : event.values[route.give.value];
}
