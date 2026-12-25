// The hand: what the person is holding down, per entity and input. Fingers
// and keys both hold inputs; each is an owner, so letting go of a key does not
// let go of a finger still holding the same input.
//
// A hold carries a value, its strength: 1 unless said (docs/loops-plan.md).
// Each owner's hold is read by itself, so two fingers land in two places. A hold that
// starts and ends between two frames still reads its value for one frame
// (`latched`), so no tap is lost.
//
// A frame runs several steps of the engine. A touch may say when it happened, on
// the page's clock, and a step that says when it is hears it only once it has
// happened: so it is told apart by a step rather than by a frame.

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
  /** Owner `owner` starts (`down`) or stops holding `input` of `entity`, with a strength (`value`, 1 unless given), where it landed on it (`place`), and where it is now, for a drag (`way`). `at`: when, in the page's milliseconds; not given, at once. */
  set(entity: string, input: string, owner: string, down: boolean, value?: number, place?: Place, way?: Way, at?: number): void;
  /** Each owner's hold, or its last since the last read (reading clears that). A `peek` clears nothing: the next read still has it. `until`: only what had happened by then, in the page's milliseconds; not given, all of it. */
  read(entity: string, input: string, peek?: boolean, until?: number): HandHold[];
  /** Is anyone holding it now (for drawing a button as pressed)? */
  isHeld(entity: string, input: string): boolean;
  /** Let go of everything, such as when the window loses focus. */
  releaseAll(): void;
}

/** The most that waits to be read, of one input of one entity. */
const MOST_WAITING = 32;

export function createHand(): Hand {
  const holders = new Map<string, Map<string, HandHold>>();
  const latched = new Map<string, Map<string, HandHold>>();
  /** What has been done and not yet read, in the order it was. */
  const waiting = new Map<string, { readonly hold: HandHold; readonly down: boolean; readonly at: number }[]>();
  const key = (entity: string, input: string) => `${entity}\u0000${input}`;
  const apply = (k: string, down: boolean, hold: HandHold) => {
    const { owner, value } = hold;
    let owners = holders.get(k);
    if (owners === undefined) holders.set(k, (owners = new Map()));
    if (down) {
      owners.set(owner, hold);
      let since = latched.get(k);
      if (since === undefined) latched.set(k, (since = new Map()));
      // The strongest it was since the last read.
      const was = since.get(owner);
      since.set(owner, was !== undefined && was.value > value ? { ...hold, value: was.value } : hold);
    } else {
      owners.delete(owner);
    }
  };
  return {
    set(entity, input, owner, down, value = 1, place, way, at) {
      const k = key(entity, input);
      const hold: HandHold = { owner, value, ...(place === undefined ? {} : { place }), ...(way === undefined ? {} : { way }) };
      const before = waiting.get(k);
      // Never ahead of what the same owner did before it.
      const after = before?.filter((one) => one.hold.owner === owner).at(-1)?.at;
      if (at === undefined && after === undefined) return apply(k, down, hold);
      const one = { hold, down, at: Math.max(at ?? -Infinity, after ?? -Infinity) };
      if (before === undefined) waiting.set(k, [one]);
      else {
        before.push(one);
        // Of an input nothing hears, nothing reads it.
        if (before.length > MOST_WAITING) {
          const { hold: first, down: was } = before.shift()!;
          apply(k, was, first);
        }
      }
    },
    read(entity, input, peek = false, until = Infinity) {
      const k = key(entity, input);
      const done = waiting.get(k);
      if (done !== undefined && !peek) {
        for (const { hold, down, at } of done) if (at <= until) apply(k, down, hold);
        const left = done.filter(({ at }) => at > until);
        if (left.length === 0) waiting.delete(k);
        else waiting.set(k, left);
      }
      // What is still held was latched at least as strong, unless read since.
      const now = new Map(holders.get(k));
      for (const [owner, hold] of latched.get(k) ?? []) now.set(owner, hold);
      if (peek) for (const { hold, down } of done ?? []) if (down) now.set(hold.owner, hold);
      if (!peek) latched.delete(k);
      return [...now.values()];
    },
    isHeld(entity, input) {
      const k = key(entity, input);
      const now = new Set(holders.get(k)?.keys());
      for (const { hold, down } of waiting.get(k) ?? []) now[down ? "add" : "delete"](hold.owner);
      return now.size > 0;
    },
    releaseAll() {
      // What was done and not read is still heard once.
      for (const [k, done] of waiting) for (const { hold, down } of done) apply(k, down, hold);
      waiting.clear();
      holders.clear();
    },
  };
}
