// Weave: two instruments that know nothing of each other (docs/visual-grammar.md).
// In Overtone what two bodies are to each other is worked out from both, so
// nothing of another kind could join it. Here no line reads two patterns: they
// meet only in what carries them, as two instruments meet only in the air.
//
//   an instrument   a way to make a pattern of lines: ripples from a point,
//                   or threads side by side
//   a note          how close its lines are: half as far apart, an octave up
//   loud            how bright
//   its tone        their shape and colour: round ripples and straight threads
//                   are soft and plain, pointed ones and nets bright and vivid
//   the medium      carries every pattern's lines across it as fast; adds
//                   their light; and where they add to enough, keeps it a while
//
// The medium is all there is of harmony. A place where a ripple crosses a
// thread moves as they do, and as both go as fast, always along one curve: a
// parabola about the ripples' middle. What the medium keeps is those curves.
// How many there are is the ratio of the two spacings: one for each line where
// they are alike, two for an octave, three for a fifth, and for two that do not
// fit so many that they run into one grey. Two of a kind draw others, two
// ripples hyperbolas and two threads straight lines. None of it is written here.
//
//   a tap on nothing          ripples
//   a pull across nothing     threads, across the pull; let go, they sound
//   its heart drawn           it is moved
//   it is pulled elsewhere    out, its lines go further apart, and in, closer
//   and round its heart       clockwise its shape sharpens, and back it softens
//   a finger kept still       it swells
//   left alone                it dies away, as a note does

import type { Arrangement, EntityDefinition } from "../../src/scene/index.ts";
import { written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

/** How many of each there may be: the ripples first, then the threads. */
const [RIPPLES, THREADS] = [3, 3];
const all = several(RIPPLES + THREADS, (k) => k);
const isRipple = (k: number) => k < RIPPLES;
/** How many points ripples have, sharpened. */
const POINTS = 5;
/** The closest lines may be, the furthest, and as they are when new, in pixels: two octaves, the new one in the middle. */
export const [CLOSE, APART, NEW] = [16, 64, 32];
/** The note of lines `APART` from each other. */
export const LOWEST = 48;
/** How far a pattern reaches from its heart, how near one is touched, and how near its heart is that. */
const [REACH, NEAR, HEART] = [150, 125, 28];
/** How fast the medium carries lines, in pixels a second. */
export const CARRIES = 16;
/** How far threads turn either way from where they lie, at their sharpest, in radians. */
const BENDS = 0.5;
/** A corner can only be so round, so ripples are drawn smaller and enlarged. */
const LARGER = 1.6;
/** How far a pull across nothing goes for threads `NEW` apart. */
const PULL = 96;

const least = (terms: readonly string[]) => terms.reduce((a, b) => `min(${a}, ${b})`);
const any = (terms: readonly string[]) => `(${terms.join(" + ")}) > 0`;
/** The first of `ks` of which `is` is so. */
const which = (ks: readonly number[], is: (k: number) => string) => ks.reduceRight((other, k) => `mix(${other}, ${k}, ${is(k)})`, "9");
/** The faintest of `ks`, for a new one to take its place. */
const spare = (ks: readonly number[]) => which(ks, (k) => `was(light${k}) == ${least(ks.map((it) => `was(light${it})`))}`);

const LINES: Record<string, string> = {
  ...STIMULUS,
  ...HERE,
  // Which one a touch is on: the nearest heart, the one last touched a little nearer than it is.
  ...Object.assign({}, ...all.map((k) => ({
    [`off${k}`]: `sqrt((tapX - was(x${k})) ^ 2 + (tapY - was(y${k})) ^ 2)`,
    [`score${k}`]: `mix(999, off${k} - 40 * (was(who, 9) == ${k}), was(light${k}) > 0 and off${k} < ${NEAR})`,
  }))),
  best: least(all.map((k) => `score${k}`)),
  onAny: "best < 900",
  gone: "sqrt((hereX - tapX) ^ 2 + (hereY - tapY) ^ 2)",
  moved: "down and (was(moved) and not byFinger or gone > 5)",
  // Let go for more than a moment: a press becoming a hold is none.
  up: "mix(was(up) + 1 / 120, 0, down)",
  lifted: "up > 0.025 and was(up) <= 0.025",
  still: "down and not moved and hereAgo > 0.4",
  // On nothing, it is ripples once it is let go or kept still, and threads once it is pulled.
  stretched: "was(waits) and moved",
  dropped: "was(waits) and not stretched and (lifted or still)",
  waits: "byFinger and not onAny or was(waits) and not stretched and not dropped",
  who: `keep(mix(mix(mix(9, ${which(all, (k) => `score${k} == best`)}, onAny), ${spare(all.filter(isRipple))}, dropped), ${spare(all.filter((k) => !isRipple(k)))}, stretched), byFinger or dropped or stretched, 9)`,
  middled: `keep(${any(all.map((k) => `(who == ${k}) * (off${k} < ${HEART})`))} and not stretched and not dropped, byFinger or dropped or stretched)`,

  ...Object.assign({}, ...all.map((k) => {
    const starts = isRipple(k) ? "dropped" : "stretched";
    return {
      [`mine${k}`]: `who == ${k}`,
      [`starts${k}`]: `${starts} and mine${k}`,
      [`grabbed${k}`]: `mine${k} and byFinger`,
      [`pulled${k}`]: `mine${k} and moved and not middled`,
      [`x${k}`]: `mix(mix(was(x${k}), clamp(hereX, -170, 170), mine${k} and moved and middled), tapX, starts${k})`,
      [`y${k}`]: `mix(mix(was(y${k}), clamp(hereY, -330, 330), mine${k} and moved and middled), tapY, starts${k})`,
      // From its heart to the finger, now and as it was taken: all of it is scaled, and threads turned, as that is.
      [`from${k}`]: `max(1, sqrt((hereX - x${k}) ^ 2 + (hereY - y${k}) ^ 2))`,
      [`tookFrom${k}`]: `keep(mix(from${k}, ${PULL}, starts${k}), grabbed${k} or starts${k}, 1)`,
      [`tookGap${k}`]: `keep(mix(was(gap${k}, ${NEW}), ${NEW}, starts${k}), grabbed${k} or starts${k}, ${NEW})`,
      [`gap${k}`]: `mix(mix(was(gap${k}, ${NEW}), clamp(tookGap${k} * from${k} / tookFrom${k}, ${CLOSE}, ${APART}), pulled${k}), ${NEW}, starts${k} and ${isRipple(k) ? 1 : 0})`,
      [`way${k}`]: `atan2(hereY - y${k}, hereX - x${k})`,
      [`tookWay${k}`]: `keep(way${k}, grabbed${k} or starts${k})`,
      [`round${k}`]: `way${k} - tookWay${k} - 6.283185 * floor((way${k} - tookWay${k}) / 6.283185 + 0.5)`,
      // The pull that makes threads says which way they lie; every one after it, how sharp they are, as with ripples.
      [`laying${k}`]: `starts${k} or was(laying${k}) and down and not byFinger`,
      [`tookSharp${k}`]: `keep(was(sharp${k}) * (1 - starts${k}), grabbed${k} or starts${k})`,
      [`sharp${k}`]: `mix(mix(was(sharp${k}), clamp(tookSharp${k} + round${k} / 1.8, 0, 1), pulled${k}${isRipple(k) ? "" : ` and not laying${k}`}), 0, starts${k})`,
      ...(isRipple(k) ? {} : {
        [`lean${k}`]: `mix(was(lean${k}), way${k}, laying${k})`,
        [`bent${k}`]: `${BENDS} * sharp${k}`,
      }),
      // Carried on, at the medium's speed, whatever its lines.
      [`carried${k}`]: `was(carried${k}) + ${CARRIES} / 120 / gap${k}`,
      [`on${k}`]: `carried${k} - floor(carried${k})`,
      // Ripples sound as they are touched, threads as they are let go.
      [`strikes${k}`]: isRipple(k) ? `starts${k} or grabbed${k}` : `mine${k} and lifted and not middled`,
      [`hit${k}`]: `strikes${k} * (0.45 + 0.5 * hard)`,
      [`light${k}`]: `(was(light${k}) > 0.03 or strikes${k} or starts${k}) * max(max(was(light${k}) * ${isRipple(k) ? 0.9997 : 0.9994}, hit${k}), max(0.4 * pulled${k}, min(1, was(light${k}) + 0.006) * (mine${k} and still)))`,
      [`since${k}`]: `since(starts${k})`,
      // A logarithm, guessed and put right twice, as a tune is exact.
      [`up${k}`]: `${APART} / gap${k}`,
      [`near${k}`]: `(up${k} - 1) * (1.31 - 0.31 * (up${k} - 1) + 0.045 * (up${k} - 1) ^ 2)`,
      [`nearer${k}`]: `near${k} + (up${k} / 2 ^ near${k} - 1) * 1.442695`,
      [`octaves${k}`]: `nearer${k} + (up${k} / 2 ^ nearer${k} - 1) * 1.442695`,
      [`tone${k}`]: `${LOWEST} + 12 * octaves${k}`,
      [`hum${k}`]: `0.16 * light${k}`,
      [`bright${k}`]: `(700 + 5200 * sharp${k} ^ 1.5) * (0.6 + 0.4 * light${k})`,
    };
  })),
  none: `was(none, 1) + (((${all.map((k) => `light${k}`).join(" + ")}) == 0) - was(none, 1)) * 0.03`,
};

/** The lines of one, as thick and bright as is said: `lit` is how far one shows, fainter further out. */
const pattern = (k: number, width: number, colour: Readonly<Record<"l" | "c" | "h", number | string>>, shows: string): Arrangement => {
  const count = Math.ceil(REACH / CLOSE);
  const of = (which: "fill" | "stroke") => Object.fromEntries(Object.entries(colour).map(([key, value]) => [`${which}.${key}`, value]));
  // Rounded all it can be, a polygon is the circle in it; sharp, its points go out past that and its sides draw in.
  if (isRipple(k)) return {
    count,
    steps: [{ set: { out: `(i + on${k}) * gap${k}`, lit: `clamp(1 - (out / ${REACH}) ^ 2, 0, 1) * clamp((since${k} * 210 - out) / 24, 0, 1) * clamp(out / 9, 0, 1)` } }],
    each: { line: { kind: "polygon", blend: "add", properties: {
      x: `x${k}`, y: `y${k}`, sides: POINTS, radius: `max(1, out * (lit > 0) * ${+(1 / Math.cos(Math.PI / POINTS) / LARGER).toFixed(4)} * (1 + 0.12 * sharp${k}))`, rounding: `out / ${LARGER} * (1 - sharp${k}) ^ 1.5`, star: `0.42 * sharp${k}`,
      scale: LARGER, alpha: shows, fillAmount: 0, strokeWidth: width / LARGER, ...of("stroke"),
    } } },
  };
  return {
    count: 2 * count,
    steps: [{ set: { out: `(i - ${count} + on${k}) * gap${k}`, lit: `clamp(1 - (out / ${REACH}) ^ 2, 0, 1) * clamp((since${k} * 700 - abs(out)) / 24, 0, 1)` } }],
    // Long needles; sharpened, as many again come across them, and the two turn apart to a net.
    each: Object.fromEntries([1, -1].map((side) => {
      const way = `(lean${k} ${side > 0 ? "+" : "-"} bent${k})`;
      return [side > 0 ? "line" : "across", { kind: "disc", blend: "add" as const, properties: {
        // Its middle as near the scene's as it goes, so that both ends are off the screen.
        x: `cos(${way}) * (x${k} * cos(${way}) + y${k} * sin(${way}) + out)`, y: `sin(${way}) * (x${k} * cos(${way}) + y${k} * sin(${way}) + out)`, angle: `57.29578 * ${way} + 90`, radius: `max(0.1, ${10 * width} * (lit > 0))`, stretch: 20, tall: 0.05, opacity: `${shows}${side > 0 ? "" : ` * min(1, 2.5 * sharp${k})`}`, ...of("fill"),
      } }];
    })),
  };
};
/** Ripples are cool and threads warm, so where they meet is near white; the sharper, the more vivid. */
const hue = (k: number) => (isRipple(k) ? `${225 + 14 * k} + 85 * sharp${k}` : `${95 - 8 * (k - RIPPLES)} - 65 * sharp${k}`);
const colourOf = (k: number, l: number) => ({ l, c: `0.09 + 0.1 * sharp${k}`, h: hue(k) });
const named = (k: number) => (isRipple(k) ? `ripples ${k + 1}` : `threads ${k + 1 - RIPPLES}`);

const DEFINITION: EntityDefinition = {
  components: {
    reach: everywhere,
    // The medium: only what adds to more than one line gives is left, and that is kept a while.
    adds: { kind: "adjust", properties: { contrast: { rest: 4 }, brightness: { rest: 1 }, saturation: { rest: 0 } } },
    enough: { kind: "adjust", properties: { contrast: { rest: 4 }, brightness: { rest: 1.25 } } },
    keeps: { kind: "trails", properties: { length: { rest: 2.2 } } },
    dims: { kind: "adjust", properties: { brightness: { rest: 0.7 } } },
    ...Object.fromEntries(all.map((k) => [`strike ${k + 1}`, isRipple(k) ? voice("kalimba", [`struck ${k + 1}`], 60, { bright: 3000, strike: 0.75, ring: 1.8, space: 0.4 }) : voice("harp", [`struck ${k + 1}`], 60, { bright: 2600, strike: 0.75, ring: 2, space: 0.4 })])),
    ...Object.fromEntries(all.map((k) => [`hum ${k + 1}`, voice(isRipple(k) ? "flute" : "strings", [], 60, { bright: 1600, space: 0.45 })])),
  },
  order: ["reach", ...all.map((k) => `under ${named(k)}`), "adds", "enough", "keeps", "dims", "behind", "seed", ...all.map(named), "hearts"],
  arrangements: {
    ...Object.fromEntries(all.map((k) => [`under ${named(k)}`, pattern(k, 2.4, { l: 0.52, c: 0, h: 0 }, `min(1, 2.6 * lit * light${k})`)])),
    behind: { count: 1, each: { dark: { kind: "free", blend: "add", properties: { radius: 700, corners: 4, stretch: 5, tall: 1.4, "fill.l": 0.08, "fill.c": 0.02, "fill.h": 270 } } } },
    seed: { count: 1, steps: [{ set: { x: "mix(hereX, 0, none)", y: "mix(hereY, 0, none)" } }], each: { seed: { kind: "glow", blend: "add", properties: { radius: 0, spread: "16 + 3 * sin(time * 1.5)", strength: "max(0.5 * none, 0.7 * pressed)", "fill.l": 0.8, "fill.c": 0.06, "fill.h": 270 } } } },
    ...Object.fromEntries(all.map((k) => [named(k), pattern(k, 2.4, colourOf(k, 0.62), `0.75 * lit * light${k}`)])),
    hearts: { count: 1, each: Object.fromEntries(all.map((k) => [`heart ${k + 1}`, { kind: "disc", blend: "add" as const, properties: { x: `x${k}`, y: `y${k}`, radius: `(5 + 3 * light${k}) * min(1, 6 * light${k})`, "fill.l": 0.85, "fill.c": 0.1, "fill.h": hue(k) } }])) },
  },
  properties: {},
  nodes: written(LINES),
  links: all.flatMap((k) => [set(`tone${k}`, `strike ${k + 1}.note`), set(`bright${k}`, `strike ${k + 1}.bright`), set(`tone${k}`, `hum ${k + 1}.note`), set(`hum${k}`, `hum ${k + 1}.level`), set(`bright${k}`, `hum ${k + 1}.bright`)]),
  exposes: { properties: [], events: Object.fromEntries(all.map((k) => [`struck ${k + 1}`, { when: `strikes${k}`, carry: { strength: `hit${k}` } }])) },
};
export const WEAVE = heardScene("patterns", DEFINITION);
