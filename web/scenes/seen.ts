// One piece of music (./score.ts) seen five ways, each a guess at what makes a
// picture musical, made to be tried against the others with the sound off
// (docs/visual-grammar.md). The sixth, Chase, is a crowd (./chase.ts).
//
//   Rings    harmony is how patterns fit: a chord is where the pools are
//   Arms     harmony is ratio: a chord is a whole number of arms, and tension
//            is a number that is not whole
//   Strands  music is lines: parts moving as little as they need to
//   Canon    music is repeating: one figure, passed round
//   Measure  music is counting: what lasts twice as long is twice as large

import type { Arrangement, ArrangementRoot } from "../../src/scene/index.ts";
import { byChord, CHANGED, CHORDS, COLOUR, eased, FIGURE, LIGHT, OFF, PARTS, PER, seen, table, tint, TURNS, type Part } from "./score.ts";
import { several } from "./stimulus.ts";

// ---------------------------------------------------------------- Rings
//
// Five pools: one of the ground, two of the middle and two of the lead. Each
// sends a ring on every note of its part, wide apart or close by how long its
// notes are, so where two parts' rings meet is their rhythm against each
// other. A chord is where the pools stand: evenly, and the lattice between
// them is still; unevenly, and it breaks up.
//
//   a tap     a stone: rings from there, that go to the nearest even place
//   a hold    draws the pools together under the finger

/** Between two even places. */
const EVEN = 60;
const POOLS: readonly { readonly part: Part; readonly at: readonly (readonly [number, number])[] }[] = [
  { part: "ground", at: [[0, 0], [0, 60], [0, 0], [24, -15]] },
  { part: "middle", at: [[-60, 0], [-60, -60], [-120, -60], [-83, 31]] },
  { part: "middle", at: [[60, 0], [60, -60], [120, 60], [52, 79]] },
  { part: "lead", at: [[0, -60], [-120, 60], [60, -120], [-41, -97]] },
  { part: "lead", at: [[0, 60], [120, 60], [-60, 120], [107, -44]] },
];
const SENDS: Readonly<Record<Part, { readonly gap: number; readonly out: number; readonly wide: number; readonly sum: string }>> = {
  ground: { gap: 60, out: 540, wide: 14, sum: "1" },
  // How hard the note a ring was sent on is, by which of its bar it was.
  middle: { gap: 30, out: 270, wide: 7, sum: "1 - 0.45 * (born % 2)" },
  lead: { gap: 15, out: 150, wide: 3.4, sum: "1 - 0.6 * (born % 2 > 0) - 0.35 * (born % 4 == 2)" },
};
const pool = (k: number): Arrangement => {
  const { part, at } = POOLS[k]!;
  const { gap, out, wide, sum } = SENDS[part];
  const place = (axis: 0 | 1) => byChord(at.map((spot) => spot[axis]));
  return {
    count: Math.round(out / gap),
    steps: [{ set: {
      x: `mix(${place(0)}, drawX, 0.5 * drawn)`, y: `mix(${place(1)}, drawY, 0.5 * drawn)`,
      off: `i + fract(${part}N)`, share: `off * ${gap / out}`, born: `floor(${part}N) - i`, hard: sum, up: `${part}Hit * (i == 0)`,
    } }],
    each: { ring: { kind: "ring", blend: "add", properties: {
      radius: `${gap} * off + 2`, width: `${wide} * (0.35 + 0.8 * hard) * (1 + 0.6 * up)`,
      alpha: `min(1, 3 * off) * min(0.95, (0.16 + 0.5 * hard) * sqrt(max(0, 1 - share)) * ${{ ground: 1, middle: 0.7, lead: 0.4 }[part]} + 0.35 * up)`, ...tint(part, "up"),
    } } },
  };
};
const HEARTS: Arrangement = {
  count: POOLS.length,
  steps: [{ set: {
    p: `pick(i + 1, ${POOLS.map(({ part }) => PARTS.indexOf(part)).join(", ")}, 0, 0, 0)`,
    x: `mix(${byChord(several(CHORDS.length, (c) => `pick(i + 1, ${POOLS.map(({ at }) => at[c]![0]).join(", ")}, 0, 0, 0)`))}, drawX, 0.5 * drawn)`,
    y: `mix(${byChord(several(CHORDS.length, (c) => `pick(i + 1, ${POOLS.map(({ at }) => at[c]![1]).join(", ")}, 0, 0, 0)`))}, drawY, 0.5 * drawn)`,
    up: table("p", PARTS.map((part) => `${part}Hit`)),
  } }],
  each: { heart: { kind: "glow", blend: "add", properties: { radius: "5 - p", spread: "(34 - 8 * p) * (1 + 0.5 * up)", strength: "0.4 + 0.55 * up", "fill.l": table("p", PARTS.map((part) => LIGHT[part])), "fill.c": 0.13, "fill.h": `hue + ${table("p", PARTS.map((part) => OFF[part]))}` } } },
};
export const RINGS = seen({
  // Drawn by a hold and not by a tap, and never faster than an eye follows: many quick ones would shake the whole field.
  lines: {
    drawn: "was(drawn) + ((down and hereAgo > 0.25) - was(drawn)) * 0.025",
    drawX: "was(drawX) + (hereX - was(drawX)) * 0.04 * (down and hereAgo > 0.25)",
    drawY: "was(drawY) + (hereY - was(drawY)) * 0.04 * (down and hereAgo > 0.25)",
  },
  arrangements: {
    ...Object.fromEntries(several(POOLS.length, (k) => [`pool ${k + 1}`, pool(k)])),
    hearts: HEARTS,
    stone: {
      count: 6,
      steps: [{ set: {
        x: `mix(tapX, ${EVEN} * round(tapX / ${EVEN}), settled)`, y: `mix(tapY, ${EVEN} * round(tapY / ${EVEN}), settled)`,
        off: "sinceTap * 2 - i",
      } }],
      each: { ring: { kind: "ring", blend: "add", properties: { radius: "max(0, 30 * off)", width: "8 * (1 - 0.1 * i)", alpha: "touched * (off > 0) * 0.85 * max(0, 1 - sinceTap / 8) * max(0, 1 - off / 12)", "fill.l": 0.88, "fill.c": 0.11, "fill.h": "tapHue" } } },
    },
  },
  components: { lattice: { kind: "contour", properties: { level: { rest: 0.6 }, lines: { rest: 0 }, opacity: { rest: 0.3 } } } },
});

// ---------------------------------------------------------------- Arms
//
// Dots in two hands, each the other's mirror, every dot turned from the last by
// the chord's ratio (after John Whitney). A simple ratio is a few arms; tense
// is the golden one, which no whole number is near, and so has none.
//
//   a tap     a wave out from the finger, through whatever arms there are
//   a hold    draws the ratio off true, for as long as it lasts

const DOTS = 300;
const RATIOS = [1 / 6, 1 / 5, 3 / 8, 0.381966];
const ARMS_OF = [6, 5, 8, 8];
const BENDS = [0.2, 0.34, 0.12, 0];
const armed = (which: string) => `j * ${table(which, RATIOS)} + turned / ${table(which, ARMS_OF)} + ${table(which, BENDS)} * share`;
export const ARMS = seen({
  arrangements: {
    halo: { count: 1, each: { halo: { kind: "glow", properties: { spread: "210 + 30 * groundHit", strength: "0.34", "fill.l": 0.36, "fill.c": 0.11, "fill.h": "hue" } } } },
    dots: {
      count: DOTS,
      steps: [{ set: {
        j: "floor(i / 2)", hand: "2 * (i % 2) - 1", share: `i / ${DOTS}`,
        // Out from the middle: the lead, the middle and the ground, each turning on its own notes.
        p: "(share < 0.66) + (share < 0.33)",
        turned: `0.25 * ${table("p", PARTS.map((part) => `${part}N * ${1 / PER[part]} * ${{ ground: 1, middle: 1.5, lead: 2 }[part]}`))}`,
        one: armed("chord"), other: armed("then"),
        round: "one + (fract(other - one + 0.5) - 0.5) * go + 0.022 * pressed * j / 10",
        way: "tau * hand * round - tau / 4",
        out: "20 + 185 * share",
        x: "out * cos(way)", y: "out * sin(way)",
        // Each note of the lead goes out through them, and so does a touch.
        up: `${table("p", PARTS.map((part) => `${part}Hit`))} + 0.8 * leadHard * 2.718 ^ (0 - ((share - 0.9 * (beat - leadLast)) / 0.08) ^ 2) + touched * max(0, 1 - sinceTap / 3) * 2.718 ^ (0 - ((sqrt((x - tapX) ^ 2 + (y - tapY) ^ 2) - 110 * sinceTap) / 22) ^ 2)`,
      } }],
      each: {
        shine: { kind: "glow", blend: "add", properties: { spread: "6 + 5 * min(1.5, up)", strength: "0.3 * min(1, up)", "fill.l": 0.75, "fill.c": 0.15, "fill.h": `hue + ${table("p", PARTS.map((part) => OFF[part]))}` } },
        dot: { kind: "disc", properties: { radius: "(4.6 - 1.2 * p) * (1 + 0.5 * min(1.6, up))", "fill.l": `min(0.98, ${table("p", PARTS.map((part) => LIGHT[part]))} + 0.2 * up)`, "fill.c": table("p", PARTS.map((part) => COLOUR[part])), "fill.h": `hue + ${table("p", PARTS.map((part) => OFF[part]))}` } },
      },
    },
  },
});

// ---------------------------------------------------------------- Strands
//
// The piece itself, rising: what has sounded above, what will below, and now a
// line between them. Four strands, higher notes further out, and the same
// again on the left. From one chord to the next each goes to its nearest note,
// so a chord changes as strands lean together.
//
//   a tap     plucks them where it is, and its note rises with the rest
//   a hold    spreads them

const BEAT = 27;
const NOW = 150;
/** Bars drawn: three to come, and what is left of those gone. */
const [TO_COME, DRAWN] = [3, 10];
/** How far out a note is. */
const outOf = (note: number) => Math.round((note - 38) * 4.4);
/** Within a bar of chord `c`: what a strand goes through, and when. */
const LEADS = [FIGURE, CHANGED].map((landings) => several(CHANGED.length + 1, (k) => (landings[k] === undefined ? 4 : landings[k]![0])));
const leadAt = (c: number, k: number) => outOf(CHORDS[c]!.notes[TURNS[k]!] + 12);
/** Its values as numbers of the copy: `v0` to `v8`, each come to at `w0` to `w8`. */
const LEAD_STEPS = Object.fromEntries(several(CHANGED.length + 1, (k) => {
  const last = "c2";
  const home = table(last, CHORDS.map((_, c) => leadAt(c, 0)));
  const its = k === CHANGED.length ? home : table("c", CHORDS.map((_, c) => leadAt(c, k)));
  return [
    [`v${k}`, k >= FIGURE.length ? `mix(${home}, ${its}, turn)` : its],
    [`w${k}`, `mix(${LEADS[0]![k]}, ${LEADS[1]![k]}, turn)`],
  ] as const;
}).flat());
const BAR_OF = { b: `bar + ${TO_COME} - j`, turn: "b % 4 == 3", c: "floor(b / 2) % 4", c2: "floor((b + 1) / 2) % 4" };
const glide = (at: string, k: number) => eased(`(${at} - w${k}) / 0.4 + 1`);
const leadWhere = (at: string) => `v0 + ${several(CHANGED.length, (k) => `(v${k + 1} - v${k}) * ${glide(at, k + 1)}`).join(" + ")}`;
const OWN = {
  // How far a pluck moves what is `x` out and `y` down.
  pluck: { params: ["x", "y"], body: "touched * max(0, 1 - sinceTap / 3) * 26 * sin(9 * sinceTap) * 2.718 ^ (0 - ((x - tapX) / 70) ^ 2 - ((y - tapY) / 60) ^ 2)" },
};
const strands = (part: Part, note: 0 | 1 | 2 | 3, wide: number): ArrangementRoot => {
  const lead = part === "lead";
  const at = "(4 - 4 * along)";
  const where = lead ? leadWhere(at) : `mix(v0, v1, ${eased(`(${at} - 4) / 0.9 + 1`)})`;
  return {
    count: 2 * DRAWN,
    functions: OWN,
    steps: [{ set: {
      side: "2 * (i % 2) - 1", j: "floor(i / 2)", ...BAR_OF,
      ...(lead ? LEAD_STEPS : { v0: table("c", CHORDS.map(({ notes }) => outOf(notes[note]!))), v1: table("c2", CHORDS.map(({ notes }) => outOf(notes[note]!))) }),
      y: `${NOW} - (beat - 4 * b - 2) * ${BEAT}`,
      old: `clamp((${NOW} - y) / 560, 0, 1)`,
      spread: "1 + 0.16 * pressed",
      up: `${part}Hit * (b == bar)`,
    } }],
    each: { strand: { kind: "ribbon", properties: {
      angle: -90, radius: 2 * BEAT + 0.6, width: `${wide} * (1 + 0.25 * up)`,
      rise: `side * spread * (${where}) + pluck(side * v0, y + (0.5 - along) * ${4 * BEAT})`,
      ...tint(part, "0.6 * up"), "fill.h": `${table("c", CHORDS.map(({ hue }) => hue))} + ${OFF[part]}`, alpha: "1 - 0.75 * old",
    } } },
  };
};
export const STRANDS = seen({
  arrangements: {
    bands: {
      count: 7,
      steps: [{ set: { b: "2 * (floor(bar / 2) + 1 - i)", c: "floor(b / 2) % 4", y: `${NOW} - (beat - b * 4 - 4) * ${BEAT}` } }],
      each: { band: { kind: "free", properties: { corners: 4, radius: 4 * BEAT * Math.SQRT2 + 0.5, stretch: 14, "fill.l": `0.17 + 0.05 * ${table("c", CHORDS.map(({ tense }) => tense))}`, "fill.c": 0.075, "fill.h": table("c", CHORDS.map(({ hue }) => hue)) } } },
    },
    bars: {
      count: DRAWN + 1,
      steps: [{ set: { y: `${NOW} - (beat - 4 * (bar + ${TO_COME} - i)) * ${BEAT}` } }],
      each: { bar: { kind: "line", properties: { length: 2000, x: -1000, width: "1 + ((bar - i) % 2 == 0)", "fill.l": 0.7, "fill.c": 0.05, "fill.h": "hue", alpha: 0.16 } } },
    },
    "ground strand": strands("ground", 0, 20),
    "middle strand": strands("middle", 1, 9),
    "middle strand over": strands("middle", 2, 9),
    "lead strand": strands("lead", 3, 5),
    // Each of the lead's notes, on its strand.
    beads: {
      count: 2 * DRAWN * CHANGED.length,
      steps: [{ set: {
        side: "2 * (i % 2) - 1", m: "floor(i / 2) % 8", j: "floor(i / 16)", ...BAR_OF, ...LEAD_STEPS,
        w: `pick(m + 1, ${several(8, (k) => `w${k}`).join(", ")})`, v: `pick(m + 1, ${several(8, (k) => `v${k}`).join(", ")})`,
        late: "beat - 4 * b - w", here: "w < 3.9",
        x: "side * v * (1 + 0.16 * pressed)", y: `${NOW} - late * ${BEAT}`,
        hot: "(late >= 0) * 2.718 ^ (-2.2 * max(0, late))",
      } }],
      each: { bead: { kind: "disc", properties: { radius: "here * (4.5 + 7 * hot) * (1 - 0.5 * clamp(late / 20, 0, 1))", "fill.l": "0.9 + 0.08 * hot", "fill.c": 0.07, "fill.h": `${table("c", CHORDS.map(({ hue }) => hue))} + ${OFF.lead}`, opacity: "1 - 0.8 * clamp(late / 20, 0, 1)" } } },
    },
    // What is to come is only made out.
    veil: { count: 1, each: { veil: { kind: "free", properties: { corners: 4, radius: 400 * Math.SQRT2, stretch: 8, y: NOW + 400, "fill.l": 0.1, "fill.c": 0.04, "fill.h": "hue", alpha: 0.72 } } } },
    now: {
      count: 1,
      each: {
        line: { kind: "line", properties: { length: 2000, x: -1000, width: 1.6, y: NOW, "fill.l": 0.95, "fill.c": 0.03, "fill.h": "hue", alpha: "0.4 + 0.5 * groundHit" } },
        shine: { kind: "glow", blend: "add", properties: { y: NOW, radius: 0, spread: 60, stretch: 4, tall: 0.5, strength: "0.2 + 0.35 * middleHit", "fill.l": 0.7, "fill.c": 0.14, "fill.h": "hue" } },
      },
    },
    kept: {
      count: 2,
      steps: [{ set: { side: "2 * i - 1", x: "side * tapX", y: `tapY - sinceTap * ${BEAT}` } }],
      each: { bead: { kind: "form", blend: "add", properties: { points: 4, pinch: 0.8, round: 0.8, angle: "90 * settled", radius: "13", alpha: "touched * max(0, 1 - sinceTap / 16)", "fill.l": 0.92, "fill.c": 0.1, "fill.h": "tapHue" } } },
    },
  },
});

// ---------------------------------------------------------------- Canon
//
// One figure, five moves out and back in the rhythm of the lead, danced by six
// in turn, each a beat after the one before. A chord is what is done to the
// figure: as it is; mirrored; larger; small and turned. So it changes one
// dancer at a time, going round, and is whole again when all are home.
//
//   a tap     a leap to the finger, which each in turn then does as well
//   a hold    all of them the one figure, at once

const DANCERS = 6;
const TRAIL = 34;
/** Where each move goes: how far out, and how far round, in turns. The changed one's are its own. */
const MOVES: readonly (readonly [number, number])[] = [[42, 0], [128, -0.055], [92, 0.07], [168, 0.045], [84, -0.03]];
const OTHER: readonly (readonly [number, number])[] = [[42, 0], [96, -0.07], [140, -0.02], [96, 0.05], [170, 0], [118, 0.085], [150, 0.03], [80, -0.05]];
const through = (moves: typeof MOVES, landings: typeof FIGURE, axis: 0 | 1, at: string) =>
  `${moves[0]![axis]} + ${several(moves.length, (k) => {
    const [from, to] = [moves[k]![axis], moves[(k + 1) % moves.length]![axis]];
    return `(${to - from}) * ${eased(`(${at} - ${landings[k + 1]?.[0] ?? 4}) / 0.5 + 1`)}`;
  }).join(" + ")}`;
export const CANON = seen({
  arrangements: {
    halo: { count: 1, each: { halo: { kind: "glow", properties: { spread: "190 + 30 * groundHit", strength: 0.4, "fill.l": 0.34, "fill.c": 0.11, "fill.h": "hue" } } } },
    // The ground, under them: one step of a sixth round a bar.
    floor: {
      count: 12,
      steps: [{ set: { way: `tau * (i / 12 + groundN / ${DANCERS})`, x: "205 * cos(way)", y: "205 * sin(way)" } }],
      each: { stone: { kind: "disc", properties: { radius: "(5 + 4 * (i % 2)) * (1 + 0.7 * groundHit)", ...tint("ground", "groundHit") } } },
    },
    dancers: {
      count: DANCERS * TRAIL,
      steps: [{ set: {
        d: `floor(i / ${TRAIL})`, g: `${TRAIL - 1} - i % ${TRAIL}`,
        // When it is, for this one: a beat behind the one before, and its trail behind that.
        when: "beat - d * (1 - pressed) - 0.045 * g",
        its: "floor(when / 4)", at: "when - 4 * its", other: "its % 4 == 3", c: "floor(its / 2) % 4",
        reach: `mix(${through(MOVES, FIGURE, 0, "at")}, ${through(OTHER, CHANGED, 0, "at")}, other) * ${table("c", [1, 1, 1.08, 0.72])}`,
        lean: `mix(${through(MOVES, FIGURE, 1, "at")}, ${through(OTHER, CHANGED, 1, "at")}, other) * ${table("c", [1, -1, 1, 2.2])}`,
        way: `tau * (d / ${DANCERS} + lean) - tau / 4`,
        leap: `touched * ${eased("1 - abs(when - tapBeat + d * pressed - 0.4) / 0.6")} * (0.9 - 0.12 * d)`,
        x: "mix(reach * cos(way), tapX, leap)", y: "mix(reach * sin(way), tapY, leap)",
        left: `1 - g / ${TRAIL}`,
        up: `(g == 0) * ${table("other", [FIGURE, CHANGED].map((all) => all.map(([on, hard]) => `${hard} * (at >= ${on}) * 2.718 ^ (0 - 5 * abs(at - ${on}))`).join(" + ")))}`,
      } }],
      each: {
        shine: { kind: "glow", blend: "add", where: `i % ${TRAIL} == ${TRAIL - 1}`, properties: { spread: "26 + 20 * up", strength: "0.4 + 0.4 * up", "fill.l": 0.7, "fill.c": 0.16, "fill.h": `${table("c", CHORDS.map(({ hue }) => hue))} + 12 * d - 24` } },
        body: { kind: "disc", properties: { radius: "(2 + 17 * left ^ 1.5) * (1 + 0.3 * up)", "fill.l": "0.4 + 0.45 * left + 0.12 * up", "fill.c": "0.15 - 0.05 * left", "fill.h": `${table("c", CHORDS.map(({ hue }) => hue))} + 12 * d - 24`, opacity: "0.2 + 0.8 * left" } },
      },
    },
  },
});

// ---------------------------------------------------------------- Measure
//
// Squares one in another, each twice as large as the one it holds and turning
// half as often: a quarter of a beat at the middle, a bar, and out to a phrase
// of eight bars and beyond. A quarter turn is a square again, so between turns
// all is still and whole, and what turns together is how strong a beat is. A
// tense chord leaves them short of square.
//
//   a tap     the square touched turns once more, on the next beat
//   a hold    lets them all lean, and light through

const LEVELS = 13;
/** The smallest that turns, half as wide as it is, and how long it is between its turns, in beats. */
const [LEAST, SHORTEST] = [15, 0.25];
export const MEASURE = seen({
  arrangements: {
    squares: {
      count: LEVELS,
      steps: [{ set: {
        // The largest at the back.
        k: `${LEVELS - 1} - i`, size: `${LEAST} * sqrt(2) ^ k`, every: `${SHORTEST} * 2 ^ k`,
        gone: "fract(beat / every) * every", way: "min(0.55, 0.8 * every)",
        turn: "1 - (1 - min(1, gone / way)) ^ 3",
        up: "2.718 ^ (-3 * gone) * min(1, 0.45 + 0.09 * k)",
        far: "sqrt(tapX ^ 2 + tapY ^ 2)", mine: "touched * (far < size * 1.2) * (far >= size * 0.85)",
        angle: "45 * k + 90 * turn + 90 * mine * settled + (tense * 5 + 6 * pressed) * (k - 3)",
        lit: "0.8 * mine * max(0, 1 - sinceTap / 4)",
      } }],
      each: {
        square: { kind: "free", properties: {
          corners: 4, radius: "size", rounding: "size * (0.04 + 0.1 * tense)",
          "fill.l": "clamp(0.86 - 0.066 * k + 0.05 * (k % 2) + 0.2 * up + 0.3 * lit + 0.05 * pressed, 0.1, 0.97)", "fill.c": "0.07 + 0.09 * wave(k / 10 + 0.1)", "fill.h": "hue + 34 - 9 * k + 14 * (k % 2)",
          strokeWidth: "0.8 + 2.4 * up", "stroke.l": 0.95, "stroke.c": 0.05, "stroke.h": "hue + 20",
        } },
      },
    },
    corners: {
      count: 4 * 7,
      steps: [{ set: {
        // The lead's figure goes round the corners of the squares a bar and less long.
        k: "floor(i / 4)", size: `${LEAST} * sqrt(2) ^ k`, every: `${SHORTEST} * 2 ^ k`, gone: "fract(beat / every) * every", way: "min(0.55, 0.8 * every)",
        turn: "1 - (1 - min(1, gone / way)) ^ 3",
        round: "tau * (45 * k + 90 * turn + (tense * 5 + 6 * pressed) * (k - 3) + 45 + 90 * (i % 4)) / 360",
        x: "size * 1.3 * cos(round)", y: "size * 1.3 * sin(round)", up: "leadHit * (k == (2 + leadWhich) % 7)",
      } }],
      each: { spot: { kind: "disc", properties: { radius: "(1.2 + 0.45 * k) * (1 + 1.6 * up)", ...tint("lead", "up") } } },
    },
  },
});
