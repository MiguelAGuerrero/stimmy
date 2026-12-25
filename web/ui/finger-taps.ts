// Several fingers tapped together: how many, once all of them have lifted. Two
// undo and three redo in Edit, after drawing apps. Told every finger on the
// page, so one that is somewhere else at the time makes it no tap.

/** Seconds from the first finger down to the last one up. */
const TAP_WITHIN = 0.35;
/** CSS pixels a finger may tremble. */
const TREMBLES = 10;

export interface FingerTaps {
  /** Finger `id` lands. `counts`: whether it is where a tap of several means something; one that is not spoils it. Times are in seconds. */
  down(id: number, x: number, y: number, at: number, counts: boolean): void;
  move(id: number, x: number, y: number): void;
  /** Finger `id` lifts: how many tapped, if it is the last of them. `taken`: it was taken away instead, so none did. */
  up(id: number, at: number, taken?: boolean): number | undefined;
  /** What is down does something else: no tap comes of it. */
  spoil(): void;
  /** Whether more than one finger has been down at once, until all have lifted and another lands. */
  readonly several: boolean;
}

export function createFingerTaps(): FingerTaps {
  const on = new Map<number, { readonly x: number; readonly y: number }>();
  let began = 0;
  let most = 0;
  let spoiled = false;
  return {
    down(id, x, y, at, counts) {
      if (on.size === 0) [began, most, spoiled] = [at, 0, false];
      on.set(id, { x, y });
      most = Math.max(most, on.size);
      if (!counts) spoiled = true;
    },
    move(id, x, y) {
      const from = on.get(id);
      if (from !== undefined && Math.hypot(x - from.x, y - from.y) > TREMBLES) spoiled = true;
    },
    up(id, at, taken = false) {
      if (!on.delete(id)) return undefined;
      if (taken) spoiled = true;
      return on.size > 0 || spoiled || most < 2 || at - began > TAP_WITHIN ? undefined : most;
    },
    spoil() {
      spoiled = true;
    },
    get several() {
      return most > 1;
    },
  };
}
