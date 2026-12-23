// The hand: what the person is holding down, per entity and input. Fingers
// and keys both hold inputs; each is an owner, so letting go of a key does not
// let go of a finger still holding the same input.
//
// A hold carries a value, its strength: 1 unless said (docs/loops-plan.md).
// Each owner's hold is read by itself, so two fingers land in two places. A hold that
// starts and ends between two frames still reads its value for one frame
// (`latched`), so no tap is lost.

/** What one owner gives an input: how strong, and where it landed, from the middle of the entity, if it was somewhere. */
export interface HandHold {
  readonly owner: string;
  readonly value: number;
  readonly place?: Place;
  /** Where it has moved to, for a drag: the latest, whatever its strength was. */
  readonly way?: Way;
}
/**
 * Where a drag is and how fast it goes: `across` and `up` from -1 to 1, the
 * edges of what it is on, 0 its middle; `speed` from 0 to 1 (`FULL_SPEED`, web/sources/path.ts).
 */
export interface Way {
  readonly across: number;
  readonly up: number;
  readonly speed: number;
  /** Where it is in the scene's pixels, from the middle of what it is on, past its edges too. */
  readonly at?: Place;
}
/** A place on an entity, from its middle, in the scene's pixels. */
export interface Place {
  readonly x: number;
  readonly y: number;
}

export interface Hand {
  /** Owner `owner` starts (`down`) or stops holding `input` of `entity`, with a strength (`value`, 1 unless given), where it landed on it (`place`), and where it is now, for a drag (`way`). */
  set(entity: string, input: string, owner: string, down: boolean, value?: number, place?: Place, way?: Way): void;
  /** Each owner's hold, or its last since the last read (reading clears that). A `peek` clears nothing: the next read still has it. */
  read(entity: string, input: string, peek?: boolean): HandHold[];
  /** Is anyone holding it now (for drawing a button as pressed)? */
  isHeld(entity: string, input: string): boolean;
  /** Let go of everything, such as when the window loses focus. */
  releaseAll(): void;
}

export function createHand(): Hand {
  const holders = new Map<string, Map<string, HandHold>>();
  const latched = new Map<string, Map<string, HandHold>>();
  const key = (entity: string, input: string) => `${entity}\u0000${input}`;
  return {
    set(entity, input, owner, down, value = 1, place, way) {
      const k = key(entity, input);
      let owners = holders.get(k);
      if (owners === undefined) holders.set(k, (owners = new Map()));
      if (down) {
        const hold: HandHold = { owner, value, ...(place === undefined ? {} : { place }), ...(way === undefined ? {} : { way }) };
        owners.set(owner, hold);
        let since = latched.get(k);
        if (since === undefined) latched.set(k, (since = new Map()));
        // The strongest it was since the last read.
        const was = since.get(owner);
        since.set(owner, was !== undefined && was.value > value ? { ...hold, value: was.value } : hold);
      } else {
        owners.delete(owner);
      }
    },
    read(entity, input, peek = false) {
      const k = key(entity, input);
      // What is still held was latched at least as strong, unless read since.
      const now = new Map(holders.get(k));
      for (const [owner, hold] of latched.get(k) ?? []) now.set(owner, hold);
      if (!peek) latched.delete(k);
      return [...now.values()];
    },
    isHeld(entity, input) {
      return (holders.get(key(entity, input))?.size ?? 0) > 0;
    },
    releaseAll() {
      holders.clear();
    },
  };
}
