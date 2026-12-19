// The hand: what the person is holding down, per entity and input. Fingers
// and keys both hold inputs; each is an owner, so letting go of a key does not
// let go of a finger still holding the same input.
//
// A hold carries a value, its strength: 1 unless said (docs/loops-plan.md).
// Where several owners hold one input, the strongest is read. A hold that
// starts and ends between two frames still reads its value for one frame
// (`latched`), so no tap is lost.

export interface Hand {
  /** Owner `owner` starts (`down`) or stops holding `input` of `entity`, with a strength (`value`, 1 unless given). */
  set(entity: string, input: string, owner: string, down: boolean, value?: number): void;
  /** The strongest value held, or held since the last read (reading clears that); 0 if none. */
  read(entity: string, input: string): number;
  /** Is anyone holding it now (for drawing a button as pressed)? */
  isHeld(entity: string, input: string): boolean;
  /** Let go of everything, such as when the window loses focus. */
  releaseAll(): void;
}

export function createHand(): Hand {
  const holders = new Map<string, Map<string, number>>();
  const latched = new Map<string, number>();
  const key = (entity: string, input: string) => `${entity}\u0000${input}`;
  return {
    set(entity, input, owner, down, value = 1) {
      const k = key(entity, input);
      let owners = holders.get(k);
      if (owners === undefined) holders.set(k, (owners = new Map()));
      if (down) {
        owners.set(owner, value);
        latched.set(k, Math.max(latched.get(k) ?? 0, value));
      } else {
        owners.delete(owner);
      }
    },
    read(entity, input) {
      const k = key(entity, input);
      let value = latched.get(k) ?? 0;
      for (const held of holders.get(k)?.values() ?? []) value = Math.max(value, held);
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
