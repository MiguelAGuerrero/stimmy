// What was done to a scene, a step at a time: how it was after each edit, as
// text, and which of those it is at. Edits close together (a slider dragged)
// are one step. Nothing of the page is known here; main.ts says what the scene
// is now, and puts it back (undo-kept.ts keeps it over a reload).

import type { History } from "./undo-kept.ts";

/** How close together two edits are one, in milliseconds. */
const TOGETHER = 700;

export interface Steps extends History {
  /** While the scene is put back to another step: what changes is no new edit. */
  replaying: boolean;
  /** The scene is `now`, after an edit: one more step, or the last one if it came just after. False if nothing changed. */
  add(now: string, when: number): boolean;
  /** The next edit is a step of its own, however soon it comes. */
  apart(): void;
  /** The scene is at step `at` again. */
  went(at: number): void;
  /** What was done before the page was loaded again goes first. */
  follow(before: History): void;
}

export function createSteps(first: string): Steps {
  let [states, at] = [[first], 0];
  let last = -Infinity;
  return {
    get states() { return states; },
    get at() { return at; },
    replaying: false,
    add(now, when) {
      if (now === states[at]) return false;
      const same = when - last < TOGETHER && at > 0 && at === states.length - 1;
      states = [...states.slice(0, same ? at : at + 1), now];
      at = states.length - 1;
      last = when;
      return true;
    },
    apart() {
      last = -Infinity;
    },
    went(to) {
      at = to;
      last = -Infinity;
    },
    follow(before) {
      const since = states.slice(1);
      states = [...before.states.slice(0, before.at + 1), ...(since.length > 0 ? since : before.states.slice(before.at + 1))];
      at += before.at;
    },
  };
}
