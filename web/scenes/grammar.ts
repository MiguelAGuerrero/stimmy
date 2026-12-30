// The one way ten scenes made of patterns are drawn (docs/patterns.md,
// patterned.ts), so that what is seen in one can be read in the next:
//
//   an outline   waits          filled    is playing
//   bone         left alone
//   orange       what a touch began
//   blue         what one of them began, in answer
//   larger       stronger       thinner   older, or farther off
//
// All of it flat, on one dark ground: no light, no shading, no pictures.

import { chartRef, SELF, shareRef, type BehaviourUse, type Chart, type LibraryEntry, type Selector } from "../../src/scene/index.ts";
import { after, chartBy, TAPS } from "./build.ts";
import { backdrop } from "./pictured.ts";

interface Colour { readonly l: number; readonly c: number; readonly h: number }
export const DARK: Colour = { l: 0.16, c: 0.012, h: 280 };
export const BONE: Colour = { l: 0.93, c: 0.025, h: 90 };
export const YOURS: Colour = { l: 0.7, c: 0.19, h: 42 };
export const THEIRS: Colour = { l: 0.7, c: 0.13, h: 240 };

const as = (what: "fill" | "stroke", { l, c, h }: Colour) => ({ [`${what}.l`]: l, [`${what}.c`]: c, [`${what}.h`]: h });
export const ground = backdrop(DARK.l, DARK.c, DARK.h);
/** Waiting: a line round nothing, so thick; filled, it would be orange. */
export const waits = (line: number | string = 2, colour = BONE) => ({ fillAmount: 0, ...as("fill", YOURS), strokeWidth: line, ...as("stroke", colour) });
/** Playing, or simply solid. */
export const solid = (colour = BONE) => ({ ...as("fill", colour), strokeWidth: 0 });
/**
 * A shape that waits, plays when it is touched, and plays when the nearest to
 * it did a moment ago; then rests a while, and cannot. Wherever a pattern puts
 * it, in however many patterns, each is one of its own beside all the others.
 */
export const cell = (sides: number, { every = 0.12, lasts = 0.35, rests = 2.4, beside = "nearest" as Selector } = {}): LibraryEntry => {
  const began = (state: string) => ({ of: beside, read: chartRef(SELF, state), test: ">" as const, at: 0.5, ago: every });
  const chart: Chart = chartBy({
    waits: { at: [0, 0], comes: 0.9, goes: [{ to: "yours", when: [TAPS] }, { to: "theirs", when: [began("yours"), began("theirs")] }] },
    yours: { at: [240, -80], comes: 0.06, goes: [{ to: "rests", when: [after(lasts * 1.6)] }] },
    theirs: { at: [240, 80], comes: 0.1, goes: [{ to: "rests", when: [after(lasts)] }] },
    rests: { at: [120, 220], comes: 0.9, goes: [{ to: "waits", when: [after(rests)] }] },
  });
  // Filled from its middle, each in the colour of what began it.
  const fills = (state: "yours" | "theirs"): BehaviourUse => ({ behaviour: "follows", on: `${SELF} › ${state} (each)`, in: { value: shareRef(SELF, state) }, moves: [{ to: `${SELF} › ${state} (each).scale`, scale: 1 }] });
  const shape = (looks: object) => ({ kind: "polygon", properties: { radius: "size", sides, rounding: 0.12, ...looks } });
  return {
    group: "component",
    label: "Cell",
    about: "waits, and plays when it is touched or when the nearest to it has",
    knobs: { size: { default: 20, min: 1, max: 400 }, line: { default: 2.4, min: 0.5, max: 40 } },
    makes: { count: 1, each: { waiting: shape(waits("line")), yours: shape({ ...solid(YOURS), scale: 0 }), theirs: shape({ ...solid(THEIRS), scale: 0 }) } },
    racks: { "played by you": fills("yours"), "played by another": fills("theirs") },
    charts: { [SELF]: chart },
  };
};
