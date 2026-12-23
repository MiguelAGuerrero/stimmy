// Routes: what an event causes, as plain data. A route listens for one event
// of one entity (or of any instance of one template) and does one thing:
//
//   spawn  wake an instance of a template; the event's carried values become
//          its starting inputs, held for its life
//   give   give an entity an input for one step: the next one
//   clear  bring the live instances of a template that it spawned to their
//          end, at once or `over` a while: each is told so (`cleared`)
//
//   { from: "circle", on: "excited tap", spawn: "ring" }
//   { from: "circle", on: "excited", give: { to: "small", input: "tap", value: 1 } }
//   { from: "caster", on: "volley", spawn: "spark", follows: ["flow"] }
//   { from: "caster", on: "ended", clear: "spark", over: 0.5 }
//
// What a spawned instance is given it keeps as it was, unless the route says
// it follows it: then it has what its spawner has now.
//
// A route is checked when the scene is made, and again when an entity it
// names is given a new definition: it must do one thing of the three; a spawn's
// event must carry every input of the template but "wake" and "cleared"; a give's value must
// be carried by the event, or be a number in the input's range. A carried value
// is held to that range as it is given. Where two gives, or a give and the
// page, set one input on one step, the larger wins.
//
// Everything a route does takes effect on the next step: a spawned instance
// first steps then, and a given or followed value is read then. So no entity sees another
// within a step, and the order entities step in never changes the result.
// The names follow glTF's KHR_interactivity loosely: events flow out of an
// entity's surface, along routes, into another's inputs.

import type { Event } from "./events.ts";

interface RouteBase {
  /** The entity, or the template whose instances, announce the event. */
  readonly from: string;
  /**
   * The event's name. Every template instance also announces "ended" when its
   * life is up, or on the step after a spawn cuts it short; so a template may
   * not announce an event of that name itself.
   */
  readonly on: string;
}

export interface SpawnRoute extends RouteBase {
  /** The template to wake an instance of. */
  readonly spawn: string;
  /**
   * Of the values the event carries, those the instance goes on following: it
   * is given each as its spawner has it now, a step late, for as long as it
   * lives (docs/particles-plan.md). The rest are kept as they were when it was
   * spawned.
   */
  readonly follows?: readonly string[];
}

export interface ClearRoute extends RouteBase {
  /** The template whose live instances, of those `from` spawned, come to their end. */
  readonly clear: string;
  /** Seconds they still have, if they had more: time to go. None if absent. */
  readonly over?: number;
}

export interface GiveRoute extends RouteBase {
  readonly give: {
    readonly to: string;
    readonly input: string;
    /** A number, or the name of a value the event carries. */
    readonly value: number | string;
  };
}

export type Route = SpawnRoute | GiveRoute | ClearRoute;

/** What an instance is told by the pool, never by who spawned it: 1 on its first step, and 1 from when it is cleared. */
export const WAKE = "wake";
export const CLEARED = "cleared";

/** The event every template instance announces on the step its life is up. */
export const ENDED = "ended";

/** An event, and the entity that announced it: for a template's instance, the template and which instance. */
export interface SceneEvent extends Event {
  readonly entity: string;
  readonly instance?: number;
}

/**
 * What a route did with an event: the instance it woke, the input it gave
 * (held to the input's range), or how many instances it cleared. Told apart by `kind`: `instance` here is the
 * instance woken, not `event.instance`, the one that announced the event.
 */
export type Routed =
  | { readonly kind: "spawn"; readonly event: SceneEvent; readonly route: SpawnRoute; readonly instance: number }
  | { readonly kind: "give"; readonly event: SceneEvent; readonly route: GiveRoute; readonly value: number }
  | { readonly kind: "clear"; readonly event: SceneEvent; readonly route: ClearRoute; readonly count: number };

/** The value a give route gives for `event`, or undefined if the event does not carry it. */
export function givenValue(route: GiveRoute, event: Event): number | undefined {
  return typeof route.give.value === "number" ? route.give.value : event.values[route.give.value];
}
