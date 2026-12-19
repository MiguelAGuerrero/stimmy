// Sources: patches that produce the same inputs a hand does, on their own
// schedule. Each is stepped like any patch, with its settings as its inputs,
// and its patch gives `out`; which input that is, is a setting of the source. The page merges a
// source with the hand by taking the larger value, so the main patch cannot
// tell a source from a finger. A source is broadcast: every entity that
// listens to its input hears it.

import { cycle } from "../../src/library/index.ts";
import type { Patch } from "../../src/core/index.ts";

/** How long a metronome's hit stays on, in seconds: as short as a real tap. */
export const TAP_LENGTH = 0.08;

/** What a source gives, as the property of its patch: the input it gives is a setting of the source, not of the patch. */
export const OUT = "out";

/** Taps every `period` seconds (input `period`), starting at once: a moment, such as `hit`. */
export const metronomePatch: Patch = {
  properties: { [OUT]: { rest: 0, range: { min: 0, max: 1 } } },
  nodes: {
    gap: { op: "add", a: "period", b: -TAP_LENGTH },
    ...cycle("beat", { on: TAP_LENGTH, off: "gap" }),
  },
  links: [{ from: "beat", to: OUT, scale: 1 }],
};

/** Holds for `hold` seconds, then lets go for `release` seconds, repeating: a span, such as `note`. */
export const holderPatch: Patch = {
  properties: { [OUT]: { rest: 0, range: { min: 0, max: 1 } } },
  nodes: { ...cycle("hand", { on: "hold", off: "release" }) },
  links: [{ from: "hand", to: OUT, scale: 1 }],
};
