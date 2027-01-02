// Acts: what the person does, at the edge where the person meets the app
// (docs/loops-plan.md). Every act passes through here: a finger or key
// starting or stopping a hold of an entity's input, and a source started or
// stopped (a pad, its ■). Each is applied as it always was, and told to
// whoever listens, such as a loop being recorded.
//
// An act names what it acts on, never what follows from it: a sound started
// gives its own signals, which are not acts. So a loop that records acts
// records causes, and plays a sound again by starting it again.

import type { Hand, Place, Way } from "./ui/hand.ts";

/** What an act acts on: an entity's input, held or let go (`place`, where on it the touch landed), or a source, started or stopped. */
export type Target =
  | { readonly entity: string; readonly input: string; readonly place?: Place }
  | { readonly source: string };

export interface Act {
  readonly target: Target;
  /** Starts (a hold, a source) or stops. */
  readonly down: boolean;
  /** How strong: what a hold gives while held. 1 unless said; a stop's is not read. */
  readonly value?: number;
  /** Where a drag is now, given again as it moves: one act carries it all, so a loop records one drag, not four inputs. */
  readonly way?: Way;
  /** Who does it: a finger ("pointer 1"), a key ("key f"), a pad, or a loop ("loop 2 pointer 1"). */
  readonly owner: string;
  /** Made by an effect (an echo, a roll's repeat), not by the person: no loop records it, no effect hears it (web/sources/fx.ts). */
  readonly effect?: boolean;
  /** Which echo this is (1 the first), for an echo: further ones sound further away (`echoColour` in web/sources/fx.ts). */
  readonly echo?: number;
}

/** Owners that are loops, whose acts are never recorded (the feedback guard). */
export const LOOP_OWNER = "loop ";
export const isLoopOwner = (owner: string) => owner.startsWith(LOOP_OWNER);
/** Which hold or sound of whose an act is of: what starts, changes and stops it have the same. */
export const keyOf = (target: Target, owner: string) =>
  "entity" in target ? `e\u0000${target.entity}\u0000${target.input}\u0000${owner}` : `s\u0000${target.source}\u0000${owner}`;

/** A source's name: what kind it is and which, such as `sound:<id>`. */
export const soundSource = (id: string) => `sound:${id}`;

export interface Acts {
  /** Do an act and tell those who listen. */
  apply(act: Act): void;
  /** Hear every act, after it is applied (or held back by the gate). Returns a function that stops listening. */
  listen(listener: (act: Act) => void): () => void;
  /** Hold some acts back from the hand and the sources, still told to listeners: a roll's off beats (web/sources/fx.ts). */
  gate(passes: ((act: Act) => boolean) | undefined): void;
  /** A Hand whose holds are acts, for the gestures, the keys and the pads. Reading is the hand's own. */
  readonly hand: Hand;
}

/**
 * Acts on `hand` and on the sources: `source(name, down, value, effect, echo)`
 * starts or stops the source called `name`, a start at its strength (a loop
 * fading starts a sound quieter); an effect's start sounds it once more,
 * over what plays, never stopping a looping sound; `echo` says which echo it
 * is (0, none).
 */
export function createActs(hand: Hand, source: (name: string, down: boolean, value: number, effect: boolean, echo: number) => void): Acts {
  const listeners = new Set<(act: Act) => void>();
  let passes: ((act: Act) => boolean) | undefined;
  const apply = (act: Act, at?: number) => {
    const target = act.target;
    if (passes !== undefined && !passes(act)) {
      // Held back: not done, but still heard (a loop records what the person did).
    } else if ("entity" in target) hand.set(target.entity, target.input, act.owner, act.down, act.value, target.place, act.way, at);
    else source(target.source, act.down, act.value ?? 1, act.effect === true, act.echo ?? 0);
    for (const listener of listeners) listener(act);
  };
  return {
    apply: (act) => apply(act),
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    gate(gate) {
      passes = gate;
    },
    hand: {
      set: (entity, input, owner, down, value, place, way, at) => apply({ target: { entity, input, ...(place === undefined ? {} : { place }) }, down, owner, ...(value === undefined ? {} : { value }), ...(way === undefined ? {} : { way }) }, at),
      read: (...of) => hand.read(...of),
      isHeld: (entity, input) => hand.isHeld(entity, input),
      releaseAll: () => hand.releaseAll(),
    },
  };
}
