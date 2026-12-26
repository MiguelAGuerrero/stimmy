// Overtone: the picture as its own instrument (docs/visual-grammar.md). Nothing
// in it stands for a note. A body of light has waves round its edge, and like a
// string it comes to rest only where a whole number of them fits, from 4 to 12.
// What is heard is the same number: so many waves, that overtone of one deep
// note. What two bodies are to each other is seen and heard of the same two
// numbers too:
//
//   the crests that meet, as many as      the note they make between them, deep,
//     the greatest number that goes in      which neither has: a tone of
//     both, and a shape of so many in       difference
//     the middle
//   how soon the two patterns come round  how sweet it is: soon, they lie still;
//     together                              late, they shiver
//   colours: twice the waves, the same    an octave is the same colour, and a major
//     colour; and lights add                chord's three come near to white
//
// It is one instrument, there twice. OVERTONE_GUIDED has guardrails, on where a
// hand can leave things and on nothing else: a body comes to rest at a whole
// number of waves, and lying on another, at one that fits it; and one laid
// nearly on another lies on it. OVERTONE has none. A body stays as it was left,
// between two forms too, its waves flat and its note between two notes, and two
// that shiver go on shivering. So it can be played badly, and so well: all that
// the first can come to, the second can be brought to by hand.
//
// One after another: a body that is struck sends its form out as a wave, so
// what was played is seen crossing what is; and a body the wave comes to
// answers, as much as the two fit, after as long as it took to get there.
//
//   a tap on nothing      a body
//   a tap on one          it is as large as that at once: an exact form
//   its edge drawn        it goes through its forms, one after another
//   its middle drawn      it is moved, with what lies on it
//   a finger kept still   it swells, its waves deeper and its tone brighter,
//                         and what fits it, lying on it, swells along
//   its edge drawn in     gone
//     to nothing

import type { Arrangement, EntityDefinition } from "../../src/scene/index.ts";
import { written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { table } from "./score.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

const BODIES = 5;
/** Waves that fit: the fewest and the most; how large a body of the fewest is, and how much larger with each more. */
export const [LEAST, MOST] = [4, 12];
const [SMALL, WIDER] = [42, 10];
const COUNTS = several(MOST - LEAST + 1, (k) => LEAST + k);
/** The deep note all are overtones of: a body of one wave would have it. */
const DEEP = 36;
/** As near the middle as this, a body is moved; and drawn in this far it is gone. */
const MIDDLE = 24;
/** How many waves of each are seen at once, how fast they go, in pixels a second, and for how long. */
const [WAVES, FAST, LASTS] = [2, 85, 3];

const all = several(BODIES, (k) => k);
const pairs = all.flatMap((a) => all.filter((b) => b > a).map((b) => [a, b] as const));
const ofCount = (n: string, of: (n: number) => number) => table(`(${n} - ${LEAST})`, COUNTS.map((it) => +of(it).toFixed(4)));
/** The greatest number that goes in both. */
const shared = (n: string, m: string) => several(MOST, (k) => `((${n} % ${k + 1} == 0) * (${m} % ${k + 1} == 0) * ${k + 1})`).reduce((most, it) => `max(${most}, ${it})`);
const clashOf = (n: number, m: number) => { const g = several(MOST, (k) => (n % (k + 1) === 0 && m % (k + 1) === 0 ? k + 1 : 1)).reduce((a, b) => Math.max(a, b)); return Math.min(1, Math.max(0, ((n * m) / (g * g) - 20) / 52)); };
/** How far two are from fitting, 0 to 1: how many waves of both go by before the pattern of the two comes round, of which 20 (a major third) is none. */
const clash = (n: string, m: string, g: string) => `clamp((${n} * ${m} / (${g} * ${g}) - 20) / 52, 0, 1)`;
const pairOf = (a: number, b: number) => (a < b ? `${a}${b}` : `${b}${a}`);
const least = (terms: readonly string[]) => terms.reduce((a, b) => `min(${a}, ${b})`);
/** The first body of which `is` is so. */
const which = (is: (k: number) => string) => all.reduceRight((other, k) => `mix(${other}, ${k}, ${is(k)})`, `${BODIES}`);
const some = (terms: readonly string[]) => terms.join(" + ");

const lines = (guided: boolean): Record<string, string> => ({
  ...STIMULUS,
  ...HERE,
  // Which body a touch is on: the one whose edge is nearest, if it is on any. In the middle of one, that is moved.
  ...Object.assign({}, ...all.map((k) => ({
    [`off${k}`]: `sqrt((tapX - was(x${k})) ^ 2 + (tapY - was(y${k})) ^ 2)`,
    [`on${k}`]: `was(alive${k}) > 0.5 and off${k} < was(size${k}) + 26`,
    [`score${k}`]: `mix(999, min(abs(off${k} - was(size${k})), mix(999, off${k} / 9, off${k} < ${MIDDLE})), on${k})`,
  }))),
  onAny: some(all.map((k) => `on${k}`)) + " > 0",
  best: least(all.map((k) => `score${k}`)),
  nearest: which((k) => `score${k} == best`),
  // On none, there is a new one: where there is none yet, or else in the place of the faintest.
  faintest: least(all.map((k) => `(was(light${k}) + was(alive${k}))`)),
  spare: which((k) => `was(light${k}) + was(alive${k}) == faintest`),
  born: "byFinger and onAny == 0",
  // A new one keeps its size until it is drawn.
  fresh: "keep(born, byFinger)",
  who: "keep(mix(spare, nearest, onAny), byFinger, 9)",
  middled: `keep((onAny > 0) * (${some(all.map((k) => `(nearest == ${k}) * (off${k} < ${MIDDLE})`))}), byFinger)`,
  gone: "sqrt((hereX - tapX) ^ 2 + (hereY - tapY) ^ 2)",
  moved: "down and (was(moved) and not byFinger or gone > 12)",
  still: "down and not moved and hereAgo > 0.25",
  clock: "was(clock) + 1 / 120",
  turn: "was(turn) + 7 / 120",

  ...Object.assign({}, ...all.map((k) => {
    const others = all.filter((it) => it !== k);
    const waves = others.flatMap((it) => several(WAVES, (w) => `reach${it}w${w}to${k}`));
    return {
      [`mine${k}`]: `who == ${k}`,
      [`starts${k}`]: `born and mine${k}`,
      [`drawn${k}`]: `mine${k} and down and middled == 0 and (fresh == 0 and hereAgo < 0.02 or moved or was(drawn${k}))`,
      [`from${k}`]: `sqrt((hereX - was(x${k})) ^ 2 + (hereY - was(y${k})) ^ 2)`,
      // As large as where the finger is; let go, as large as so many waves are.
      [`size${k}`]: `mix(mix(was(size${k}) + (${SMALL} + ${WIDER} * (was(waves${k}, 6) - ${LEAST}) - was(size${k})) * 0.09, was(size${k}) + (clamp(from${k}, 8, ${SMALL + WIDER * (MOST - LEAST) + 4}) - was(size${k})) * 0.2, drawn${k}), 14, starts${k})`,
      [`fits${k}`]: `clamp((mix(was(size${k}), from${k}, drawn${k}) - ${SMALL}) / ${WIDER} + ${LEAST}, ${LEAST}, ${MOST})`,
      ...(guided
        ? {
            // The nearest number of waves that fits what it lies on.
            ...Object.assign({}, ...COUNTS.map((n) => ({
              [`costs${k}for${n}`]: `abs(fits${k} - ${n}) + 99 * (${others.map((it) => `max(0, over${pairOf(k, it)} - 0.1) * ${ofCount(`was(count${it}, 6)`, (m) => (clashOf(n, m) > 0.45 ? 1 : 0))}`).join(" + ")})`,
            }))),
            [`cheapest${k}`]: COUNTS.map((n) => `costs${k}for${n}`).reduce((least, it) => `min(${least}, ${it})`),
            [`takes${k}`]: COUNTS.reduceRight((other, n) => (n === MOST ? `${n}` : `mix(${other}, ${n}, costs${k}for${n} == cheapest${k})`), ""),
            // Another only once it is well nearer, or where the one it has does not fit.
            [`has${k}`]: COUNTS.map((n) => `costs${k}for${n} * (was(count${k}, 6) == ${n})`).join(" + "),
            [`waves${k}`]: `mix(keep(takes${k}, was(alive${k}) > 0 and (drawn${k} and has${k} > cheapest${k} + 0.24 or has${k} > 3), 6), 6, starts${k})`,
          }
        : { [`waves${k}`]: `mix(keep(fits${k}, drawn${k}, 6), 6, starts${k})` }),
      [`count${k}`]: `mix(keep(round(waves${k}), abs(waves${k} - was(count${k}, 6)) > 0.55, 6), 6, starts${k})`,
      // How far it is from a form: only where nothing brings it to one.
      [`loose${k}`]: `abs(waves${k} - count${k})`,
      [`alive${k}`]: `keep(starts${k}, starts${k} or was(drawn${k}) and not drawn${k} and from${k} < ${SMALL - 16})`,
      [`shown${k}`]: `was(shown${k}) + (alive${k} - was(shown${k})) * 0.06`,
      [`changes${k}`]: `alive${k} and (count${k} != was(count${k}, 6))`,
      [`sends${k}`]: `alive${k} and (mine${k} and byFinger or changes${k})`,
      // Struck: by a finger, or as it comes to another form, or by what fits it.
      [`answers${k}`]: `alive${k} * max(${waves.reduce((most, it) => `max(${most}, ${it})`)}, ${others.map((it) => `sends${it} * over${pairOf(k, it)} * (1 - clash${pairOf(k, it)}) * 0.7`).reduce((a, b) => `max(${a}, ${b})`)})`,
      [`hit${k}`]: `max(sends${k} * mix(0.55, 0.45 + 0.5 * hard, byFinger), answers${k} * 0.7)`,
      [`strikes${k}`]: `hit${k} > 0.06`,
      [`light${k}`]: `alive${k} * max(max(was(light${k}) * 0.9966, hit${k}), 0.9 * swell${k})`,
      [`swell${k}`]: `was(swell${k}) + (alive${k} * max(mine${k} * still, 0.7 * (${others.map((it) => `was(over${pairOf(k, it)}) * (1 - was(clash${pairOf(k, it)})) * mine${it} * still`).reduce((a, b) => `max(${a}, ${b})`)})) - was(swell${k})) * 0.012`,
      // Its waves are deep where they fit, and flatten between.
      [`settled${k}`]: guided ? `mix(1, 1 - 1.7 * abs(fits${k} - count${k}), drawn${k})` : `1 - 1.7 * loose${k}`,
      [`deep${k}`]: `was(deep${k}) + (clamp(settled${k}, 0, 1) * (0.4 + 0.9 * swell${k} + 0.35 * light${k}) - was(deep${k})) * 0.08`,
      [`hue${k}`]: `was(hue${k}, 235.6) + (${ofCount(`count${k}`, (n) => 25 + 360 * (Math.log2(n) % 1))} - was(hue${k}, 235.6)) * 0.06`,
      [`tone${k}`]: `${DEEP} + mix(${ofCount(`floor(waves${k})`, (n) => 12 * Math.log2(n))}, ${ofCount(`min(${MOST}, floor(waves${k}) + 1)`, (n) => 12 * Math.log2(n))}, waves${k} - floor(waves${k}))`,
      [`bright${k}`]: `900 + 3600 * deep${k}`,
      [`hum${k}`]: `0.22 * swell${k} * shown${k}`,
      [`angle${k}`]: `turn + shiver${k}`,
      [`shiver${k}`]: some(others.map((it) => `${k < it ? "" : "0 - "}7 * shake${pairOf(k, it)}`)).replaceAll("+ 0 -", "-"),
      ...Object.assign({}, ...["x", "y"].map((way) => {
        const here = way === "x" ? "hereX" : "hereY";
        const pulls = some(others.map((it) => {
          const p = pairOf(k, it);
          // Laid nearly on one another, they lie on one another.
          return guided ? `(over${p} > 0 and apart${p} < 34) * (was(${way}${it}) - was(${way}${k})) * 0.03` : "0";
        }));
        return { [`${way}${k}`]: `mix(clamp(was(${way}${k}) + mix((1 - mine${k} * down) * (${pulls}), (${here} - was(${way}${k})) * 0.22, mine${k} * down * middled), ${way === "x" ? "-150, 150" : "-260, 260"}), ${here}, starts${k})` };
      })),
      ...Object.assign({}, ...several(WAVES, (w) => ({
        [`goes${k}w${w}`]: `sends${k} and was(sent${k}) % ${WAVES} == ${w}`,
        [`ago${k}w${w}`]: `since(goes${k}w${w})`,
        [`ofX${k}w${w}`]: `keep(x${k}, goes${k}w${w})`,
        [`ofY${k}w${w}`]: `keep(y${k}, goes${k}w${w})`,
        [`ofSize${k}w${w}`]: `keep(max(${SMALL}, size${k}), goes${k}w${w})`,
        [`ofCount${k}w${w}`]: `keep(count${k}, goes${k}w${w}, 6)`,
        [`ofHue${k}w${w}`]: `keep(${ofCount(`count${k}`, (n) => 25 + 360 * (Math.log2(n) % 1))}, goes${k}w${w})`,
        [`ofTurn${k}w${w}`]: `keep(turn, goes${k}w${w})`,
        [`out${k}w${w}`]: `ofSize${k}w${w} + ${FAST} * ago${k}w${w}`,
        // What it comes to, that is not already lying with it.
        ...Object.assign({}, ...others.map((it) => ({
          [`far${k}w${w}to${it}`]: `sqrt((ofX${k}w${w} - x${it}) ^ 2 + (ofY${k}w${w} - y${it}) ^ 2)`,
          [`reach${k}w${w}to${it}`]: `(was(out${k}w${w}) < was(far${k}w${w}to${it}) and was(out${k}w${w}) + ${FAST} / 120 >= was(far${k}w${w}to${it})) * (was(ago${k}w${w}, 100) < ${LASTS}) * (1 - was(ago${k}w${w}, 100) / ${LASTS}) * (1 - clash${pairOf(k, it)})`,
        }))),
      }))),
      [`sent${k}`]: `was(sent${k}) + sends${k}`,
    };
  })),

  // What two are to each other.
  ...Object.assign({}, ...pairs.map(([a, b]) => ({
    [`apart${a}${b}`]: `sqrt((was(x${a}) - was(x${b})) ^ 2 + (was(y${a}) - was(y${b})) ^ 2)`,
    [`over${a}${b}`]: `was(shown${a}) * was(shown${b}) * clamp(1.25 * (1 - apart${a}${b} / (was(size${a}) + was(size${b}) + 1)), 0, 1)`,
    [`shares${a}${b}`]: shared(`was(count${a}, 6)`, `was(count${b}, 6)`),
    [`clash${a}${b}`]: `clamp(${clash(`was(count${a}, 6)`, `was(count${b}, 6)`, `shares${a}${b}`)} + 3 * (was(loose${a}) + was(loose${b})), 0, 1)`,
    [`shake${a}${b}`]: `was(uneasy${a}${b}) * sin(clock * 9)`,
    [`uneasy${a}${b}`]: `was(uneasy${a}${b}) + (over${a}${b} * clash${a}${b} * (0.3 + 0.7 * max(was(light${a}), was(light${b}))) - was(uneasy${a}${b})) * 0.05`,
    [`joined${a}${b}`]: `was(joined${a}${b}) + (over${a}${b} ^ 2 * (1 - clash${a}${b}) - was(joined${a}${b})) * 0.05`,
    [`met${a}${b}`]: `joined${a}${b} > 0.35 and (was(joined${a}${b}) <= 0.35 or changes${a} or changes${b} or (sends${a} or sends${b}))`,
  }))),
  meets: some(pairs.map(([a, b]) => `met${a}${b}`)) + " > 0",
  between: `keep(${pairs.map(([a, b]) => `met${a}${b} * shares${a}${b}`).reduce((most, it) => `max(${most}, ${it})`)}, meets, 1)`,
  betweenTone: `${DEEP + 12} + ${table("(between - 1)", several(MOST, (k) => +(12 * Math.log2(k + 1)).toFixed(4)))}`,
  none: `was(none, 1) + ((${some(all.map((k) => `alive${k}`))} == 0) - was(none, 1)) * 0.03`,
});

/** Nested, so where two cross there are many edges to fit or not. */
const SHELLS = 5;
const body = (k: number): Arrangement => ({
  count: SHELLS,
  steps: [{ set: { x: `x${k}`, y: `y${k}`, angle: `angle${k} + i * (3 + 9 * swell${k})` } }],
  each: {
    shell: { kind: "form", blend: "add", properties: {
      points: `count${k}`, round: 3, pinch: `clamp(1 / (0.04 + deep${k} * (1 - 0.1 * i)), 0.55, 20)`, radius: `max(1, (shown${k} > 0.01) * size${k} * (1 - 0.17 * i) * (1 + 0.05 * light${k}))`,
      alpha: `shown${k}`, fillAmount: `0.05 + 0.13 * light${k}`, strokeWidth: 1.7, "stroke.l": `0.55 + 0.3 * light${k}`, "stroke.c": 0.13, "stroke.h": `hue${k} + 7 * i`, "fill.l": 0.7, "fill.c": 0.16, "fill.h": `hue${k} + 7 * i`,
    } },
  },
});
const sent = (k: number): Arrangement => {
  const its = (what: string) => several(WAVES, (w) => `${what}${k}w${w} * (i == ${w})`).join(" + ");
  return {
    count: WAVES,
    steps: [{ set: { x: its("ofX"), y: its("ofY"), angle: its("ofTurn"), left: `max(0, 1 - (${its("ago")}) / ${LASTS})` } }],
    each: { wave: { kind: "form", blend: "add", properties: { points: its("ofCount"), round: 3, pinch: "1 / (0.1 + 0.6 * left)", radius: `max(1, (${its("out")}) * (left > 0))`, alpha: "0.55 * left * left", fillAmount: 0, strokeWidth: "0.6 + 2.6 * left", "stroke.l": 0.75, "stroke.c": 0.13, "stroke.h": its("ofHue") } } },
  };
};

const overtone = (guided: boolean) => {
  const definition: EntityDefinition = {
  components: {
    reach: everywhere,
    ...Object.fromEntries(all.map((k) => [`note ${k + 1}`, voice("harp", [`struck ${k + 1}`], 67, { bright: 2600, strike: 0.75, ring: 1.9, space: 0.45 })])),
    ...Object.fromEntries(all.map((k) => [`swell ${k + 1}`, voice("strings", [], 67, { bright: 1800, space: 0.5 })])),
    between: voice("bowl", ["met"], 48, { bright: 1600, strike: 0.6, ring: 3, space: 0.4 }),
    lattice: { kind: "contour", properties: { level: { rest: 0.5 }, lines: { rest: 0 }, opacity: { rest: 0.4 } } },
  },
  order: ["reach", "behind", "seed", ...all.map((k) => `sent ${k + 1}`), ...all.map((k) => `body ${k + 1}`), "cores", "lattice"],
  arrangements: {
    behind: { count: 1, each: { dark: { kind: "free", properties: { radius: 700, corners: 4, stretch: 5, tall: 1.4, "fill.l": 0.09, "fill.c": 0.025, "fill.h": 270 } } } },
    seed: { count: 1, each: { seed: { kind: "glow", blend: "add", properties: { radius: 0, spread: "16 + 3 * sin(time * 1.5)", strength: "0.5 * none", "fill.l": 0.8, "fill.c": 0.06, "fill.h": 270 } } } },
    ...Object.fromEntries(all.map((k) => [`sent ${k + 1}`, sent(k)])),
    ...Object.fromEntries(all.map((k) => [`body ${k + 1}`, body(k)])),
    // The shape two make between them: as many points as crests that meet.
    cores: { count: 1, each: Object.assign({}, ...pairs.map(([a, b]) => ({
      [`core ${a}${b}`]: { kind: "form", blend: "add", properties: {
        x: `(x${a} + x${b}) / 2`, y: `(y${a} + y${b}) / 2`, angle: `turn * -2`, points: `mix(shares${a}${b}, 0, shares${a}${b} == 1)`, round: 3, pinch: 0.8,
        radius: `max(1, 26 * joined${a}${b} * (1 + 0.25 * max(light${a}, light${b})))`, alpha: `joined${a}${b}`, fillAmount: 0.75, strokeWidth: 0, "fill.l": `0.6 + 0.3 * max(light${a}, light${b})`, "fill.c": 0.1, "fill.h": `25 + 360 * (${table(`(shares${a}${b} - 1)`, several(MOST, (k) => +(Math.log2(k + 1) % 1).toFixed(4)))})`,
      } },
    }))) },
  },
  properties: {},
  nodes: written(lines(guided)),
  links: [
    ...all.flatMap((k) => [set(`tone${k}`, `note ${k + 1}.note`), set(`bright${k}`, `note ${k + 1}.bright`), set(`tone${k}`, `swell ${k + 1}.note`), set(`hum${k}`, `swell ${k + 1}.level`), set(`bright${k}`, `swell ${k + 1}.bright`)]),
    set("betweenTone", "between.note"),
  ],
  exposes: { properties: [], events: { ...Object.fromEntries(all.map((k) => [`struck ${k + 1}`, { when: `strikes${k}`, carry: { strength: `hit${k}` } }])), met: { when: "meets" } } },
  };
  return heardScene("bodies", definition);
};
export const OVERTONE = overtone(false);
export const OVERTONE_GUIDED = overtone(true);
