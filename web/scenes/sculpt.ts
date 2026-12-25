// Sculpt: the picture first (docs/visual-grammar.md). It begins with nothing,
// and is played as an instrument is: hands make a figure, and what is heard is
// read off it and nothing else. Nothing is written, unlocked or led to: the
// same touches on the same figure always do the same, and the only thing the
// scene does by itself is to touch again what was touched, as a second hand, a
// light going round once a bar.
//
//   a tap              a petal: a note, as high as it is long; again, a rest
//   a drag             petals drawn out and in under the finger: a tune
//   a hold             a three-cornered shape in the middle: a chord
//   a longer hold      it turns to another, and leaves where it was drawn: a
//                      progression, further from home the longer
//   let go             it untwists, and what it left closes up: home
//   a tap in the       what was made goes out round the rest, to be played over:
//   middle             a second part, above. With nothing made, it comes back in
//
// What keeps it musical is what the figure can be, each of its rules seen, and
// heard as another:
//
//   petals stand evenly round             there is a beat
//   how long one is comes to a ring       a scale: each ring is a note, p/q of the root
//   those beside it come some of the way  a tune, by small steps
//   three of them bring the middle out    notes together are a chord, and it a ground
//   a corner points to its note, a        a minor chord is a major one mirrored, and a
//     twelfth of the way round a half       corner that stays is a note that is held
//     tone
//   the more there are the narrower       the more there are the shorter they ring
//   open petals are joined, each to the   a phrase, and away from home the same one
//     next; out of true, to the one         out of true
//     after
//
// SCULPT_FREE is the same hands on a figure with none of those rules, so
// whether they do anything can be heard.

import type { Arrangement, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { hash } from "../../src/core/index.ts";
import { written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { BEHIND, SCORE_READS, table, TOUCHED } from "./score.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

const PETALS = 16;
/** The rings a petal comes to: the first, from one to the next, and how many. */
const [FIRST, APART, RINGS] = [64, 11, 9];
/** How far out the chord reaches, and its petals begin. */
const HEART = 40;
const LAST = FIRST + APART * (RINGS - 1);
/** No petal stands out from the one beside it by more, in rings. */
const LEAP = 3;
/** How long a petal is before it has been anywhere. */
const UNMADE = FIRST + 3 * APART;

type Ratio = readonly [p: number, q: number];
const semitones = ([p, q]: Ratio) => +(12 * Math.log2(p / q)).toFixed(4);
const MAJOR: readonly Ratio[] = [[1, 1], [9, 8], [5, 4], [3, 2], [5, 3]];
const MINOR: readonly Ratio[] = [[1, 1], [6, 5], [4, 3], [3, 2], [9, 5]];
/** The chords: home; the first away, to the left and to the right; further; and the last, which only leads home. */
const PLACES: readonly { readonly root: Ratio; readonly minor?: true; readonly to: string; readonly tense: number; readonly hue: number }[] = [
  { root: [1, 1], to: "1 + right", tense: 0, hue: 25 },
  { root: [5, 6], minor: true, to: "3", tense: 0.35, hue: -25 },
  { root: [4, 3], to: "3", tense: 0.35, hue: 75 },
  { root: [10, 9], minor: true, to: "4", tense: 0.65, hue: -75 },
  { root: [3, 4], to: "4", tense: 1, hue: -120 },
];
const KEY = 48;
const perChord = (of: (place: (typeof PLACES)[number]) => number | string, which = "chord") => table(which, PLACES.map(of));
/** How many chords a progression shows before the one there is. */
const WENT = 3;
/** The note of a ring of the figure, over the key. */
const ofRing = (ring: string) => `12 + root + 12 * floor((${ring}) / 5) + mix(${table(`(${ring}) % 5`, MAJOR.map(semitones))}, ${table(`(${ring}) % 5`, MINOR.map(semitones))}, minor)`;

const all = several(PETALS, (k) => k);
const sum = (of: (k: number) => string) => all.map(of).join(" + ");
/** What petal `which` has. */
const its = (what: string, which: string) => sum((k) => `${what}${k} * (${which} == ${k})`);
/** A petal, or one beside it, as it was: how long, and whether it is open. */
interface Beside { readonly is: string; readonly open: string }
/** Where each stands without the rules, in petals. */
const STRAY = all.map((k) => +(k + 1.5 * (hash(k + 3) - 0.5)).toFixed(3));

/**
 * Where a figure's petals end, and what each open one is joined to: the next
 * that is open (`A`), and the one after that (`B`), each going there rather than
 * being there.
 */
const joined = (figure: "" | "round", stands: (k: number) => number, long: string, size: number, turned: string, rules: boolean): Record<string, string> => {
  const open = (k: number) => (figure === "" ? `open${k % PETALS}` : `roundOpen${k % PETALS}`);
  const reads = (what: string, k: number) => `${figure}${what}${k % PETALS}`;
  const nextOf = (k: number, by = 1): string => (by === PETALS ? "0" : `(1 - ${open(k + by)}) * (1 + ${nextOf(k, by + 1)})`);
  const at = (what: string, k: number) => several(PETALS, (by) => `${reads(what, k + by + 1)} * (${figure}Gap${k} == ${by + 1})`).join(" + ");
  return Object.assign({}, ...all.map((k) => ({
    [`${figure}Way${k}`]: `6.28318 * (${stands(k)} + ${turned}) / ${PETALS} - 1.5708 + curl * ${long}${k} / ${LAST}`,
    [`${figure}X${k}`]: `was(${figure}X${k}) + (${size} * ${long}${k} * cos(${figure}Way${k}) - was(${figure}X${k})) * 0.2`,
    [`${figure}Y${k}`]: `was(${figure}Y${k}) + (${size} * ${long}${k} * sin(${figure}Way${k}) - was(${figure}Y${k})) * 0.2`,
    [`${figure}Gap${k}`]: rules ? `1 + ${nextOf(k)}` : `1 + floor(${PETALS} * hash(${k} + ${figure.length}))`,
    ...Object.assign({}, ...["X", "Y"].map((way) => ({
      [`${figure}A${way}${k}`]: `was(${figure}A${way}${k}) + (${at(way, k)} - was(${figure}A${way}${k})) * 0.09`,
      ...(figure === "round" ? {} : { [`B${way}${k}`]: `was(B${way}${k}) + (${at(`A${way}`, k)} - was(B${way}${k})) * 0.09` }),
    }))),
  })));
};

const lines = (rules: boolean): Record<string, string> => {
  const stands = (k: number) => (rules ? k : STRAY[k]!);
  // How far the finger is round from a petal.
  const off = (k: number) => `abs((round - ${stands(k)} + ${2.5 * PETALS}) % ${PETALS} - ${PETALS / 2})`;
  return {
    ...STIMULUS,
    ...HERE,
    // What the hand does: it moves, or it stays, or it was only a tap.
    far: "sqrt(hereX * hereX + hereY * hereY)",
    gone: "sqrt((hereX - tapX) * (hereX - tapX) + (hereY - tapY) * (hereY - tapY))",
    moved: "down and (was(moved) and not byFinger or gone > 14)",
    // Not before it has been drawn somewhere.
    draws: "moved and far > 46",
    twists: "down and not moved and hereAgo > 0.3",
    tapped: "was(down) and not down and hereAgo < 0.45 and not was(moved) and far > 40",
    round: `(${PETALS} * (atan2(hereY, hereX) / 6.28318 + 1.25)) % ${PETALS}`,
    many: sum((k) => `was(open${k})`),
    swaps: `was(down) and not down and hereAgo < 0.45 and not was(moved) and far <= ${HEART}`,
    aim: `clamp(far, ${FIRST}, ${LAST})`,

    ...Object.assign({}, ...all.map((k) => {
      const [long, ...by] = [0, -1, 1].map((by) => ({ is: `was(long${(k + by + PETALS) % PETALS}, ${UNMADE})`, open: `was(open${(k + by + PETALS) % PETALS})` })) as [Beside, Beside, Beside];
      // How far it stands out from those beside it, which one that is folded has no say in.
      const out = by.map((it) => `max(${it.open}, 1 - ${long.open}) * (max(0, ${it.is} - ${long.is} - ${LEAP * APART}) - max(0, ${long.is} - ${it.is} - ${LEAP * APART}))`).join(" + ");
      return {
        [`by${k}`]: off(k),
        [`led${k}`]: `draws * 2.718 ^ (0 - (by${k} / 0.62) ^ 2)`,
        [`ring${k}`]: `clamp(round((${long.is} - ${FIRST}) / ${APART}), 0, ${RINGS - 1})`,
        [`picked${k}`]: `(tapped or draws) and by${k} < 0.5`,
        // Opened, it is as long as where it was touched.
        [`long${k}`]: `clamp(mix(${long.is} + 0.14 * led${k} * (aim - ${long.is})${rules ? ` + (1 - led${k}) * (0.12 * (${out}) + 0.05 * (${FIRST} + ${APART} * ring${k} - ${long.is}))` : ""}, mix(aim, was(roundLong${k}, ${UNMADE}), swaps), picked${k} and ${long.open} < 0.5 or swaps and many == 0), ${FIRST}, ${LAST})`,
        [`open${k}`]: `keep(mix(max(draws, 1 - ${long.open}), (many == 0) * was(roundOpen${k}), swaps), picked${k} or swaps)`,
        [`sounds${k}`]: rules ? `onStep and at16 == ${k} and open${k} > 0.5` : `passed >= ${STRAY[k]! + 1} and was(passed) < ${STRAY[k]! + 1} and open${k} > 0.5`,
        [`hot${k}`]: `max(was(hot${k}) * 0.972, sounds${k})`,
      };
    })),
    // Put round, to be played over; or with nothing made, taken in again.
    ...Object.assign({}, ...all.map((k) => ({
      [`roundOpen${k}`]: `keep(was(open${k}), swaps)`,
      [`roundLong${k}`]: `keep(was(long${k}, ${UNMADE}), swaps, ${UNMADE})`,
    }))),
    ...joined("", stands, "long", 1, "0", rules),
    ...joined("round", stands, "roundLong", 1.2, "0", rules),

    // The light, and what it passes.
    turned: "beat / 4",
    sixteenth: "floor(beat * 4)",
    onStep: "sixteenth > was(sixteenth, -1)",
    at16: "sixteenth % 16",
    passed: "(beat * 4 + 1) % 16 + 0.5",
    plays: sum((k) => `sounds${k}`) + " > 0",
    hardness: rules ? "0.45 + 0.4 * (at16 % 4 == 0) + 0.15 * (at16 % 4 == 2)" : "0.35 + 0.5 * hash(sixteenth)",
    // Which chord: a step further on each half bar it is held twisted, and home on the next once it is not.
    half: "floor(beat / 2)",
    right: "tapX > 0",
    moves: rules ? "half > was(half) and (twists and was(chord) < 4 or not twists and was(chord) > 0)" : "twists and since(was(moves)) > 0.8",
    chord: rules ? `keep(mix(0, ${perChord(({ to }) => to, "was(chord)")}, twists), moves)` : "0",
    // It is there while it is held, away, or has three petals round it.
    chorded: "twists or chord > 0 or many >= 3",
    chordOn: `was(chordOn) + (chorded - was(chordOn)) * 0.04`,
    grown: "was(grown) + (min(1, many / 3) - was(grown)) * 0.02",
    comesHome: rules ? "moves and chord == 0" : "0",
    ground: `(moves or floor(beat / 4) > was(barNow, -1)) and chorded`,
    barNow: "floor(beat / 4)",
    turns: "was(turns) + moves",
    minor: `(${PLACES.flatMap(({ minor }, k) => (minor ? [`(chord == ${k})`] : [])).join(" + ")})`,
    root: rules ? perChord(({ root }) => semitones(root)) : "keep(12 * hash(turns + 5) - 6, moves)",
    tense: `was(tense) + (min(1.15, ${rules ? perChord(({ tense }) => tense) : "min(1, turns / 3) * twists"} + 0.22 * twists) - was(tense)) * mix(0.09, 0.025, twists)`,
    side: "keep(2 * right - 1, twists and not was(twists), 1)",
    curl: "side * 1.15 * tense",
    hue: `was(hue, 25) + (${rules ? perChord(({ hue }) => hue) : "25 + 200 * hash(turns)"} - was(hue, 25)) * 0.03`,

    // What is heard: read off the figure.
    at: rules ? its("ring", "at16") : sum((k) => `long${k} * sounds${k}`),
    tone: rules ? `${KEY} + ${ofRing("at")}` : `${KEY} + 6 + keep(at, plays, 80) * 0.24`,
    // The one round it, on the same steps, above.
    follows: rules ? `onStep and (${its("roundOpen", "at16")}) > 0.5` : `since(plays) > 0.13 and was(due) and (${sum((k) => `roundOpen${k}`)}) > 0`,
    due: "since(plays) <= 0.13",
    ringOut: `clamp(round((${its("roundLong", "at16")} - ${FIRST}) / ${APART}), 0, ${RINGS - 1})`,
    outerTone: rules ? `${KEY} + 12 + ${ofRing("ringOut")}` : `${KEY} + 18 + keep(at, plays, 80) * 0.2 + 4 * hash(turned * 3)`,
    broad: "was(broad, 1.5) + (1.5 - 0.95 * clamp((many - 2) / 12, 0, 1) - was(broad, 1.5)) * 0.03",
    ringing: "0.5 + 0.8 * broad ^ 2",
    groundTone: `${KEY} - 12 + root + 12 * (root < -3)`,
    thirdTone: `${KEY} + 12 + root + ${rules ? `mix(${semitones([5, 4])}, ${semitones([6, 5])}, minor)` : "keep(1 + 4 * hash(turns + 6), moves, 3)"}`,
    fifthTone: `${KEY} + 12 + root + ${rules ? semitones([3, 2]) : "keep(5 + 4 * hash(turns + 7), moves, 6)"}`,
    // The chord as it is seen: each corner points to its note, and goes round to the next the short way.
    chordSounds: `chorded and (ground or moves or byFinger and far <= ${HEART} or twists and not was(twists))`,
    around: sum((k) => `roundOpen${k}`),
    playing: "was(playing) + ((many + around > 0) - was(playing)) * 0.03",
    chordHit: "2.718 ^ (0 - 2.6 * since(chordSounds)) * (since(chordSounds) < 50)",
    ...Object.assign({}, ...["groundTone", "thirdTone", "fifthTone"].map((tone, c) => ({
      [`corner${c}`]: `was(corner${c}, ${[0, 4, 7][c]}) + ((${tone} - was(corner${c}, ${[0, 4, 7][c]}) + 1206) % 12 - 6) * 0.05`,
      [`cornerX${c}`]: `${HEART - 6} * sin(6.28318 * corner${c} / 12)`,
      [`cornerY${c}`]: `0 - ${HEART - 6} * cos(6.28318 * corner${c} / 12)`,
    }))),
    // Where it has been since home: each as it stood when it was left, home the furthest out, and closing up when it is home again.
    steps: "was(steps) * (1 - was(settled)) + moves",
    settled: "chord == 0 and since(moves) > 1.6",
    ...Object.assign({}, ...several(WENT, (n) => ({
      [`wentOn${n}`]: `was(wentOn${n}) + ((steps > ${n}) * (chord > 0) - was(wentOn${n})) * 0.03`,
      [`wentHue${n}`]: `keep(hue, moves and was(steps) == ${n}, 25)`,
      ...Object.assign({}, ...several(3, (c) => ({
        [`left${n}Of${c}`]: `keep(was(corner${c}, ${[0, 4, 7][c]}), moves and was(steps) == ${n})`,
        ...Object.assign({}, ...["X", "Y"].map((way) => ({ [`went${n}${way}${c}`]: `${way === "X" ? "" : "0 - "}(${HEART - 6} + ${LAST + 34 - HEART} * wentOn${n} * ${+((WENT - n) / WENT).toFixed(3)}) * ${way === "X" ? "sin" : "cos"}(6.28318 * left${n}Of${c} / 12)` }))),
      }))),
    }))),
    padTone: `${KEY} + 12 + root`,
    padUp: "chordOn * (0.04 + 0.004 * many + 0.2 * pressed * twists)",
    // The petal under the finger, at once: as it is touched, and at each ring it is drawn to.
    under: rules ? `round((aim - ${FIRST}) / ${APART})` : `floor((aim - ${FIRST}) / 7)`,
    felt: "(byFinger and far > 40 or draws and (under != was(under)))",
    feltTone: rules ? `${KEY} + ${ofRing("under")}` : `${KEY} + 6 + aim * 0.24`,
    feltHard: "0.2 + byFinger * (0.1 + 0.35 * hard)",

    tapHue: "hue + 14",
    sinceTap: "since(struck) * 1.5",
    leadHit: "0",
    groundHit: "2.718 ^ (0 - 2.6 * since(ground)) * (since(ground) < 50)",
    homeHit: "2.718 ^ (0 - 1.5 * since(comesHome)) * (since(comesHome) < 50)",
  };
};

const sculpt = (rules: boolean): SceneDefinition => {
  const PLACED = rules ? "i" : table("i", STRAY);
  const petals: Arrangement = {
    count: PETALS,
    steps: [{ set: {
      long: its("long", "i"), open: its("open", "i"), hot: its("hot", "i"),
      ends: "long * (1 + 0.05 * homeHit)",
      way: `tau * ${PLACED} / ${PETALS} - tau / 4`,
      lean: `curl * long / ${LAST}`,
      // Leaning, it goes out along a bend: its middle turned less than its end.
      arm: `(ends - ${HEART}) / 2`,
      middle: "ends - arm",
    } }],
    each: {
      petal: { kind: "disc", properties: {
        x: "middle * cos(way + 0.55 * lean)", y: "middle * sin(way + 0.55 * lean)", angle: "deg(way + 1.05 * lean) + 90",
        radius: "max(2, arm * (0.25 + 0.75 * open))", stretch: "clamp(broad * 13 * (0.35 + 0.65 * open) / max(2, arm * (0.25 + 0.75 * open)) * (1 + 0.35 * hot), 0.06, 4)",
        "fill.l": "0.56 + 0.08 * open + 0.28 * hot", "fill.c": "0.05 + 0.13 * open", "fill.h": `hue + 75 * (long - ${FIRST}) / ${LAST - FIRST}`,
        opacity: "0.67 * open + 0.3 * hot",
      } },
      tip: { kind: "disc", properties: { x: "ends * cos(way + lean)", y: "ends * sin(way + lean)", radius: "3 + 3.4 * open + 7 * hot", opacity: "max(open, 0.3 * grown)", "fill.l": "0.55 + 0.3 * open + 0.14 * hot", "fill.c": "0.05 + 0.09 * open", "fill.h": `hue + 75 * (long - ${FIRST}) / ${LAST - FIRST}` } },
    },
  };
  /** What joins a figure's open petals, one to the next, or as far as it is out of true the one after. */
  const joins = (figure: "" | "round", width: number, alpha: number): Arrangement => ({
    count: 1,
    each: Object.assign({}, ...all.map((k) => {
      const open = figure === "" ? `open${k}` : `roundOpen${k}`;
      const to = (way: string) => `${figure === "" ? `mix(A${way}${k}, B${way}${k}, clamp(tense * 1.6, 0, 1))` : `roundA${way}${k}`}`;
      const [dx, dy] = ["X", "Y"].map((way) => `(${to(way)} - ${figure}${way}${k})`) as [string, string];
      const colour = { "fill.l": figure === "" ? 0.8 : 0.72, "fill.c": 0.11, "fill.h": `hue + ${figure === "" ? 60 : -40}` };
      return {
        [`join ${figure}${k}`]: { kind: "line", properties: { x: `${figure}X${k}`, y: `${figure}Y${k}`, angle: `deg(atan2(${dy}, ${dx}))`, length: `max(0.1, sqrt(${dx} * ${dx} + ${dy} * ${dy}))`, width, alpha: `${alpha} * ${open}${figure === "" ? ` * (0.55 + 0.45 * hot${k})` : ""}`, ...colour } },
        ...(figure === "" ? {} : { [`bead ${k}`]: { kind: "ring", properties: { x: `${figure}X${k}`, y: `${figure}Y${k}`, radius: `7 + 5 * (at16 == ${k}) * (1 - (beat * 4) % 1)`, width: 2.4, alpha: `0.7 * ${open}`, ...colour } } }),
      };
    })),
  });
  /** Three corners joined. */
  const side = (name: string, corner: (c: number) => readonly [x: string, y: string], properties: Record<string, number | string>) => Object.assign({}, ...several(3, (c) => {
    const [[x, y], [tx, ty]] = [corner(c), corner((c + 1) % 3)];
    return { [`${name} side ${c}`]: { kind: "line", properties: { x, y, angle: `deg(atan2(${ty} - ${y}, ${tx} - ${x}))`, length: `max(0.1, sqrt((${tx} - ${x}) ^ 2 + (${ty} - ${y}) ^ 2))`, ...properties } } };
  }));
  const definition: EntityDefinition = {
    components: {
      reach: everywhere,
      felt: voice("kalimba", ["felt"], 72, { bright: 3600, strike: 0.6, ring: 0.7, space: 0.3 }),
      tune: voice("marimba", ["plays"], 72, { bright: 4200, strike: 0.8, ring: 1.1, space: 0.35, echo: 0.15 }),
      kept: voice("glass", ["follows"], 84, { bright: 4200, strike: 0.2, ring: 1.3, space: 0.4 }),
      deep: voice("harp", ["ground"], 36, { bright: 1500, strike: 0.8, ring: 3, space: 0.3 }),
      under: voice("sine", ["ground"], 36, { bright: 900, strike: 0.45, ring: 2.2 }),
      third: voice("keys", ["chorded"], 64, { bright: 2000, strike: 0.34, ring: 2.2, space: 0.4 }),
      fifth: voice("keys", ["chorded"], 67, { bright: 2000, strike: 0.34, ring: 2.2, space: 0.4 }),
      bell: voice("bell", ["home"], 72, { bright: 5000, strike: 0.2, ring: 2.6, space: 0.7 }),
      pad: voice("strings", [], 60, { bright: 1300, space: 0.5 }),
      "pad over": voice("strings", [], 67, { bright: 1300, space: 0.5 }),
    },
    order: ["reach", "behind", "halo", "rings", "round joins", "petals", "joins", "light", "path", "chord", "touched by"],
    arrangements: {
      behind: BEHIND,
      halo: { count: 1, each: { halo: { kind: "glow", properties: { spread: "200 + 20 * groundHit + 40 * homeHit", strength: "0.12 + 0.28 * grown", "fill.l": 0.34, "fill.c": 0.1, "fill.h": "hue" } } } },
      // Where a petal comes to rest: lit under the finger as it draws.
      rings: { count: RINGS, each: { ring: { kind: "ring", properties: { radius: rules ? `${FIRST} + ${APART} * i` : `${FIRST} + ${APART} * i + 9 * (hash(i + 2) - 0.5)`, width: "0.8 + 1.6 * draws * (i == under)", alpha: `${rules ? 1 : 0} * (0.1 * grown + 0.05 * grown * (i % 5 == 0) + 0.5 * draws * (i == under))`, "fill.l": 0.8, "fill.c": 0.07, "fill.h": "hue" } } } },
      "round joins": joins("round", 1.4, 0.35),
      joins: joins("", 2.2, 0.8),
      petals,
      // What goes round and reads it.
      light: {
        count: 1,
        steps: [{ set: { way: "tau * turned - tau / 4" } }],
        each: {
          ray: { kind: "line", properties: { x: "24 * cos(way)", y: "24 * sin(way)", angle: "deg(way)", length: `${LAST - 6}`, width: 1.4, alpha: "0.4 * playing", "fill.l": 0.95, "fill.c": 0.05, "fill.h": "hue" } },
          lamp: { kind: "glow", blend: "add", properties: { x: `${LAST + 18} * cos(way)`, y: `${LAST + 18} * sin(way)`, radius: 0.1, spread: 16, strength: "0.9 * playing", "fill.l": 0.9, "fill.c": 0.09, "fill.h": "hue" } },
          bulb: { kind: "disc", properties: { x: `${LAST + 18} * cos(way)`, y: `${LAST + 18} * sin(way)`, radius: 3.4, opacity: "playing", "fill.l": 0.97, "fill.c": 0.03, "fill.h": "hue" } },
        },
      },
      // The chords gone through since home, each as it was, and what leads from one to the next.
      path: { count: 1, each: Object.assign({}, ...several(WENT, (n) => ({
        ...side(`was at ${n}`, (c) => [`went${n}X${c}`, `went${n}Y${c}`], { width: 2.6, alpha: `0.9 * wentOn${n}`, "fill.l": 0.8, "fill.c": 0.1, "fill.h": `wentHue${n}` }),
      }))) },
      chord: { count: 1, each: {
        glow: { kind: "glow", blend: "add", properties: { radius: 4, spread: "22 + 4 * sin(time * 1.5) + 26 * chordHit + 20 * homeHit", strength: "0.4 + 0.3 * chordHit", "fill.l": 0.8, "fill.c": 0.1, "fill.h": "hue" } },
        seed: { kind: "disc", properties: { radius: "3 + 0.6 * sin(time * 1.5)", opacity: "1 - 0.7 * chordOn", "fill.l": 0.9, "fill.c": 0.07, "fill.h": "hue" } },
        ...side("chord", (c) => [`cornerX${c}`, `cornerY${c}`], { width: "3.4 + 3 * chordHit", alpha: "chordOn", "fill.l": "0.86 + 0.1 * chordHit", "fill.c": 0.08, "fill.h": "hue" }),
        ...Object.assign({}, ...several(3, (c) => ({ [`corner ${c}`]: { kind: "disc", properties: { x: `cornerX${c}`, y: `cornerY${c}`, radius: `${c === 0 ? 6 : 4} + 3 * chordHit`, opacity: "chordOn", "fill.l": 0.95, "fill.c": 0.05, "fill.h": "hue" } } }))),
      } },
      "touched by": TOUCHED,
    },
    properties: {},
    nodes: written(lines(rules), SCORE_READS),
    links: [
      set("feltTone", "felt.note"), set("tone", "tune.note"), set("outerTone", "kept.note"), set("ringing", "tune.ring"), set("groundTone", "deep.note"), set("groundTone", "under.note"), set("thirdTone", "third.note"), set("fifthTone", "fifth.note"),
      set("padTone", "pad.note"), set("padTone", "bell.note"), set("fifthTone", "pad over.note"), set("padUp", "pad.level"), set("padUp", "pad over.level"),
    ],
    exposes: {
      properties: [],
      events: {
        felt: { when: "felt", carry: { strength: "feltHard" } },
        plays: { when: "plays", carry: { strength: "hardness" } },
        follows: { when: "follows" },
        ground: { when: "ground" },
        chorded: { when: "chordSounds" },
        home: { when: "comesHome" },
      },
    },
  };
  return { beat: { bpm: 92, bar: 4 }, ...heardScene("figure", definition) };
};
export const SCULPT = sculpt(true);
export const SCULPT_FREE = sculpt(false);
