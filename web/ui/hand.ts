// The hand: what the person is holding down, per entity and input. Fingers
// and keys both hold inputs; each is an owner, so letting go of a key does not
// let go of a finger still holding the same input.
//
// A hold that starts and ends between two frames still reads as 1 for one
// frame (`latched`), so no tap is lost.

export interface Hand {
  /** Owner `owner` starts (`down`) or stops holding `input` of `entity`. */
  set(entity: string, input: string, owner: string, down: boolean): void;
  /** 1 while anyone holds it, or if it was held since the last read; reading clears that. */
  read(entity: string, input: string): number;
  /** Is anyone holding it now (for drawing a button as pressed)? */
  isHeld(entity: string, input: string): boolean;
  /** Let go of everything, such as when the window loses focus. */
  releaseAll(): void;
}

export function createHand(): Hand {
  const holders = new Map<string, Set<string>>();
  const latched = new Set<string>();
  const key = (entity: string, input: string) => `${entity}\u0000${input}`;
  return {
    set(entity, input, owner, down) {
      const k = key(entity, input);
      let owners = holders.get(k);
      if (owners === undefined) holders.set(k, (owners = new Set()));
      if (down) {
        owners.add(owner);
        latched.add(k);
      } else {
        owners.delete(owner);
      }
    },
    read(entity, input) {
      const k = key(entity, input);
      const value = (holders.get(k)?.size ?? 0) > 0 || latched.has(k) ? 1 : 0;
      latched.delete(k);
      return value;
    },
    isHeld(entity, input) {
      return (holders.get(key(entity, input))?.size ?? 0) > 0;
    },
    releaseAll() {
      holders.clear();
    },
  };
}
