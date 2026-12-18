// Sources: patches that produce the same inputs a hand does, on their own
// schedule. Each is stepped like any patch, with its settings as its inputs,
// and its property is named after the input it drives. The page merges a
// source with the hand by taking the larger value, so the main patch cannot
// tell a source from a finger.

import { cycle } from "../../src/library/index.ts";
import type { Patch } from "../../src/core/index.ts";

/** How long a metronome's hit stays on, in seconds: as short as a real tap. */
export const TAP_LENGTH = 0.08;

/** Taps every `period` seconds (input `period`), starting at once. Drives `hit`. */
export const metronomePatch: Patch = {
  properties: { hit: { rest: 0, range: { min: 0, max: 1 } } },
  nodes: {
    gap: { op: "add", a: "period", b: -TAP_LENGTH },
    ...cycle("beat", { on: TAP_LENGTH, off: "gap" }),
  },
  links: [{ from: "beat", to: "hit", scale: 1 }],
};

/** Holds for `hold` seconds, then lets go for `release` seconds, repeating. Drives `note`. */
export const holderPatch: Patch = {
  properties: { note: { rest: 0, range: { min: 0, max: 1 } } },
  nodes: { ...cycle("hand", { on: "hold", off: "release" }) },
  links: [{ from: "hand", to: "note", scale: 1 }],
};
