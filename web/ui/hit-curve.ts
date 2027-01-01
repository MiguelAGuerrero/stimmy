// What a curve lands on: the scene's beat (beat-curve.ts) or a sound of the
// scene, chosen in a row over it; and a curve on a sound
// (docs/mockups/land-on-sound.html), drawn over the sound's wave with its
// build-ups and tails. Under it are its hits, each pressed to land on it or
// not, and the places between them. Each way is as long as it is by itself, or
// fitted to the sound. What is changed is heard with the scene at once.
//
// The helpers at the top are pure, for the tests; the rest builds DOM.

import { createState, step, type Curve } from "../../src/core/index.ts";
import { buildNodes, type BehaviourUse, type ExpressionDefinition, type Json, type Registry, type SoundLanding } from "../../src/scene/index.ts";
import { landedOn, landingsOn, muchOf, placesOf, secondsInto, type Place, type Timing } from "../sources/on-sound.ts";
import { beatCurve, comes, curveRows, farAt, landing, LABELS, mark, MOMENTS, pressOf, rowOf, SAYS, steepest, type BeatHooks, type Moment, type Way } from "./beat-curve.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

// ---------------------------------------------------------------- pure

/** A curve on a sound, as its editor holds it. */
export interface OnHits {
  readonly up: Curve;
  readonly home: Curve;
  readonly upTime: number;
  readonly homeTime: number;
  /** Seconds each takes instead; 0, its own. */
  readonly upLong: number;
  readonly homeLong: number;
  readonly lands: number;
  readonly shakes: number;
  readonly fits: number;
  /** Which hits, by `Place.which`; 0, every one. */
  readonly hits: 0 | readonly number[];
}
export const onHitsOf = (use: Pick<BehaviourUse, "knobs">, { knobs = {} }: ExpressionDefinition): OnHits =>
  Object.fromEntries((["up", "home", "upTime", "homeTime", "upLong", "homeLong", "lands", "shakes", "fits", "hits"] as const).map((key) => [key, use.knobs?.[key] ?? knobs[key]!.default])) as unknown as OnHits;

const tidy = (x: number) => +x.toFixed(4);
export const longOf = (it: OnHits): Record<Way, number> => ({ up: it.upLong || it.upTime, home: it.homeLong || it.homeTime });
/** Where each of its moments is along it (`momentsOf` in beat-curve.ts, in seconds). */
export function momentsOn(it: OnHits): Readonly<Record<Moment, number>> {
  const long = longOf(it);
  const [up, home] = [steepest(it.up), steepest(it.home)];
  return { leaves: 0, fastest: tidy(up.by / long.up >= (0.8 * home.by) / long.home ? up.at : 1 + home.at), peak: 1, home: 2 };
}
/** `next`, where it moves fastest found again if that is what lands. */
const resettled = (next: OnHits): OnHits => (landing(next) === "fastest" ? { ...next, lands: momentsOn(next).fastest } : next);
/** Begun again as the motion `start` is, landing as it does and on the same hits. */
export const begun = (it: OnHits, start: Readonly<Record<string, Json>>): OnHits => resettled({ ...it, ...start, upLong: 0, homeLong: 0 } as OnHits);
export const naturally = (it: OnHits): OnHits => resettled({ ...it, fits: 0, upLong: 0, homeLong: 0 });
export const fittedTo = (it: OnHits): OnHits => resettled({ ...it, fits: 1, upLong: 0, homeLong: 0 });
/** No longer fitted, each way as long as it was for the landing `now`. */
export const loosened = (it: OnHits, now: Pick<SoundLanding, "up" | "home"> | undefined): OnHits => (it.fits === 0 || now === undefined ? it : { ...it, fits: 0, upLong: tidy(now.up), homeLong: tidy(now.home) });

const LENGTHS = [0.06, 0.1, 0.15, 0.25, 0.4, 0.6, 0.8, 1, 1.5, 2, 3, 5, 7];
const [LEAST, MOST] = [0.03, 8];
/** The next length up or down for one way, in seconds; undefined at the end of them. */
export function longer(it: OnHits, way: Way, by: 1 | -1): OnHits | undefined {
  const now = longOf(it)[way];
  const next = by > 0 ? LENGTHS.find((v) => v > now + 0.01) : LENGTHS.filter((v) => v < now - 0.01).at(-1);
  return next === undefined ? undefined : resettled({ ...it, [`${way}Long`]: next });
}

const isEvery = (places: readonly Place[], on: readonly Place[]) => on.every(({ which }) => Number.isInteger(which)) && on.length === places.filter(({ which }) => Number.isInteger(which)).length;
/** `it` on these of `places`: every hit told as that, so one marked later is landed on too. */
const on = (it: OnHits, places: readonly Place[], which: readonly number[]): OnHits => {
  const now = places.filter((place) => which.includes(place.which));
  return { ...it, hits: isEvery(places, now) ? 0 : now.map((place) => place.which) };
};
/** `which` landed on, or no longer; always one at least. */
export function toggledHit(it: OnHits, places: readonly Place[], which: number): OnHits {
  const now = landedOn(places, it.hits as Json).map((place) => place.which);
  const next = now.includes(which) ? now.filter((one) => one !== which) : [...now, which];
  return next.length === 0 ? it : on(it, places, next);
}
/** The one on `from` taken to the free place nearest `t`. */
export function movedHit(it: OnHits, places: readonly Place[], from: number, t: number): OnHits {
  const others = landedOn(places, it.hits as Json).map(({ which }) => which).filter((which) => which !== from);
  const to = places.filter(({ which }) => !others.includes(which)).sort((a, b) => Math.abs(a.at - t) - Math.abs(b.at - t))[0]!;
  return on(it, places, [...others, to.which]);
}
/**
 * The moment `moment` of the landing `now` dragged to `t`: the way between it
 * and what lands is as long as that makes it. `it` where it can be no longer.
 */
export function stretchedTo(it: OnHits, moment: Moment, now: SoundLanding, t: number): OnHits {
  const place = momentsOn(it)[moment];
  const away = t - now.on;
  if (Math.sign(away) !== Math.sign(place - it.lands)) return it;
  const [low, high] = [Math.min(it.lands, place), Math.max(it.lands, place)];
  const inUp = Math.min(high, 1) - Math.min(low, 1);
  const inHome = Math.max(high, 1) - Math.max(low, 1);
  const way: Way | undefined = inUp > 0.02 && (inHome === 0 || moment === "leaves") ? "up" : inHome > 0 ? "home" : undefined;
  if (way === undefined) return it;
  const next = way === "up" ? (Math.abs(away) - inHome * now.home) / inUp : (Math.abs(away) - inUp * now.up) / inHome;
  return next < LEAST || next > MOST ? it : { ...loosened(it, now), [`${way}Long`]: tidy(next) };
}

/** What it lands on, in words: "Peaks on every hit", "Leaves on hits 1 and 3". */
export function saidOn(it: OnHits, places: readonly Place[]): string {
  const now = landedOn(places, it.hits as Json);
  const hits = places.filter(({ which }) => Number.isInteger(which)).length;
  const named = now.map(({ which }) => `${Math.floor(which) + 1}${Number.isInteger(which) ? "" : "&"}`);
  const where = isEvery(places, now) ? (hits > 1 ? "every hit" : "the hit")
    : now.length > 4 ? `${now.length} places`
    : `hit${named.length > 1 ? "s" : ""} ${named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)!}` : named[0]!}`;
  return `${SAYS[landing(it)]} on ${where}`;
}

/** It over the sound `id`, `count` values from `start` to `end`: worked out by the motion itself, as in the scene. */
export function overSound(it: OnHits, id: string, behaviour: string, registry: Registry, start: number, end: number, count: number): number[] {
  const nodes = buildNodes({ it: { expression: behaviour, in: { beat: 0, tempo: 0 }, knobs: { ...(it as unknown as Record<string, Json>), sound: id } } }, registry);
  const patch = { properties: {}, links: [], nodes };
  const state = createState(patch);
  const out = `it.${Object.keys(registry.expressions![behaviour]!.outputs)[0]!}`;
  return Array.from({ length: count }, (_, i) => {
    step(patch, state, { [secondsInto(id)]: start + (i / (count - 1)) * (end - start), [muchOf(id)]: 1 }, 1 / 60);
    return state.nodes[out]!.output;
  });
}

// ---------------------------------------------------------------- the editor

export interface SoundHooks {
  /** The scene's sounds. */
  readonly offered: () => readonly { readonly id: string; readonly name: string }[];
  readonly nameOf: (id: string) => string | undefined;
  /** When its hits are; undefined while it is read, or where it is gone. */
  readonly timing: (id: string) => Timing | undefined;
  readonly wave: (id: string) => { readonly peaks: readonly number[]; readonly length: number } | undefined;
  /** How far into it the scene is, while it plays. */
  readonly at: (id: string) => number | undefined;
  readonly play: (id: string) => void;
  /** Bring one to the scene; `done` is told which. */
  readonly bring: (done: (id: string) => void) => void;
}

interface Kept { held: number; scroll: number; sources: number }
const kept = new Map<string, Kept>();

/** The editor of a curve that lands: on what, and the curve over that. */
export function landsCurve(name: string, use: BehaviourUse, registry: Registry, beat: BeatHooks, sounds: SoundHooks, set: (knobs: Record<string, Json>) => void): { readonly element: HTMLElement; readonly update: () => void } {
  const own = kept.get(name) ?? { held: 0, scroll: 0, sources: 0 };
  kept.set(name, own);
  const on = typeof use.knobs?.sound === "string" ? use.knobs.sound : undefined;
  const offered = sounds.offered();
  // One taken out of the scene is still what it lands on.
  const all = on === undefined || offered.some(({ id }) => id === on) ? offered : [...offered, { id: on, name: sounds.nameOf(on) ?? "Missing sound" }];
  const { element, update } = on === undefined ? beatCurve(name, use, registry, beat, set) : hitCurve(name, on, use, registry, sounds, own, set);
  const { sound: _, hits: __, ...rest } = use.knobs ?? {};
  const chip = (label: string, picture: "beat" | "sound", lit: boolean, run: () => void) => {
    const button = pressOf(name, `lands on ${label}`, "focus-chip", run, icon(picture), el("span", "", label));
    button.setAttribute("aria-pressed", String(lit));
    return button;
  };
  const sources = rowOf(name, "lands on", "hit-sources scroll-x",
    chip("Beat", "beat", on === undefined, () => on !== undefined && set(rest)),
    ...all.map(({ id, name: label }) => chip(label, "sound", id === on, () => {
      if (id !== on) {
        own.held = 0;
        set({ ...rest, sound: id });
      }
      sounds.play(id);
    })),
    pressOf(name, "a sound brought to the scene", "focus-chip add", () => sounds.bring((id) => {
      own.held = 0;
      set({ ...rest, sound: id });
    }), "＋ Sound"));
  sources.addEventListener("scroll", () => (own.sources = sources.scrollLeft), { passive: true });
  element.prepend(sources);
  let seen = false;
  return {
    element,
    update() {
      if (sources.clientWidth === 0) return void (seen = false);
      if (!seen) {
        seen = true;
        sources.scrollLeft = own.sources;
      }
      update();
    },
  };
}

const EDGE = 16;
function hitCurve(name: string, id: string, use: BehaviourUse, registry: Registry, sounds: SoundHooks, own: Kept, set: (knobs: Record<string, Json>) => void): { readonly element: HTMLElement; readonly update: () => void } {
  const definition = registry.expressions![use.behaviour]!;
  let it = onHitsOf(use, definition);
  let timing = sounds.timing(id);
  let places = timing === undefined ? [] : placesOf(timing);
  const knobs = (): Record<string, Json> => it as unknown as Record<string, Json>;
  const runs = () => (timing === undefined ? [] : landingsOn(knobs(), timing));
  const put = (next: OnHits) => {
    it = next;
    set({ ...use.knobs, ...knobs(), sound: id });
    sounds.play(id);
  };
  const press = (label: string, className: string, run: () => void, ...inside: (Node | string)[]) => pressOf(name, label, className, run, ...inside);

  const said = el("b", "");
  const every = press("every hit", "focus-chip small", () => put({ ...it, hits: 0 }), "Every hit");
  const graph = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  graph.setAttribute("class", "beat-graph");
  graph.setAttribute("role", "img");
  const needle = el("i", "beat-now");
  const plot = el("div", "beat-plot hit-plot");
  plot.append(graph, needle);
  const ruler = el("div", "hit-ruler");

  let [wide, tall] = [0, 0];
  const X = (t: number) => EDGE + ((t - timing!.start) / (timing!.end - timing!.start)) * (wide - 2 * EDGE);
  let points: { readonly moment: Moment; readonly which: number; readonly x: number; readonly y: number }[] = [];
  const draw = () => {
    wide = graph.clientWidth;
    tall = graph.clientHeight;
    if (wide === 0) return;
    points = [];
    if (timing === undefined) {
      said.textContent = sounds.nameOf(id) ?? "Missing sound";
      graph.innerHTML = "";
      ruler.replaceChildren();
      every.hidden = true;
      return;
    }
    const { start, end, hits } = timing;
    const now = runs();
    const landed = landedOn(places, it.hits as Json);
    own.held = Math.min(own.held, now.length - 1);
    // The curve over the wave; one that shakes goes as far down as up.
    const base = tall * (it.shakes > 0 ? 0.33 : 0.54);
    const Y = (v: number) => base - v * (base - 11);
    const [top, mid, amp] = [tall * 0.64, tall * 0.82, tall * 0.15];
    const at = (v: number) => v.toFixed(1);
    let html = "";
    for (const hit of hits) {
      if (hit.build !== undefined) html += `<rect class="build" x="${at(X(Math.max(start, hit.build)))}" y="${at(top)}" width="${at(Math.max(0, X(hit.at) - X(Math.max(start, hit.build))))}" height="${at(tall - top)}"/>`;
      html += `<rect class="tail" x="${at(X(hit.at))}" y="${at(top)}" width="${at(Math.max(0, X(hit.end) - X(hit.at)))}" height="${at(tall - top)}"/>`;
    }
    const wave = sounds.wave(id);
    if (wave !== undefined && wave.peaks.length > 0) {
      const { peaks, length } = wave;
      const most = Math.max(...peaks, 1e-6);
      const bars = Math.floor((wide - 2 * EDGE) / 2);
      let d = "";
      for (let k = 0; k < bars; k++) {
        const from = ((start + (k / bars) * (end - start)) / length) * peaks.length;
        const to = ((start + ((k + 1) / bars) * (end - start)) / length) * peaks.length;
        const high = Math.max(0, ...peaks.slice(Math.floor(from), Math.max(Math.floor(from) + 1, Math.ceil(to)))) / most;
        d += `M${EDGE + 2 * k} ${at(mid - high * amp - 0.4)}V${at(mid + high * amp + 0.4)}`;
      }
      html += `<path class="wave" d="${d}"/>`;
    }
    for (const place of places) html += `<path class="${landed.includes(place) ? "lands" : Number.isInteger(place.which) ? "grid whole" : "grid"}" d="M${at(X(place.at))} 0V${tall}"/>`;
    const count = Math.max(160, Math.round((wide - 2 * EDGE) * (it.shakes > 0 ? 2 : 1)));
    html += `<path class="curve" d="${overSound(it, id, use.behaviour, registry, start, end, count).map((v, i) => `${i === 0 ? "M" : "L"}${at(EDGE + (i / (count - 1)) * (wide - 2 * EDGE))} ${at(Y(v))}`).join("")}"/>`;
    const moment = landing(it);
    const along = momentsOn(it);
    const place = (which: Moment, k: number) => {
      const run = now[k]!;
      const z = which === moment ? it.lands : along[which];
      const t = run.from + comes(z, run);
      if (t > end + 0.01) return;
      const [x, y] = [X(t), Y(run.by * farAt(it, z))];
      points.push({ moment: which, which: k, x, y });
      html += mark(which, x, y, which === moment ? 6.5 : 5, which === moment ? "point on" : "point");
    };
    for (const one of MOMENTS) if (one !== moment) place(one, own.held);
    now.forEach((_, k) => place(moment, k));
    graph.innerHTML = html;
    said.textContent = saidOn(it, places);
    graph.setAttribute("aria-label", said.textContent);
    every.hidden = hits.length < 2;
    every.setAttribute("aria-pressed", String(isEvery(places, landed)));
    ruler.replaceChildren(...places.map((place) => {
      const whole = Number.isInteger(place.which);
      const label = whole ? `hit ${place.which + 1}` : `between ${Math.floor(place.which) + 1} and ${Math.ceil(place.which) + 1}`;
      // Pressed by the ruler, whichever is nearest; by itself from a keyboard.
      const button = press(label, whole ? "" : "between", () => undefined);
      button.style.left = `${at(X(place.at))}px`;
      button.setAttribute("aria-pressed", String(landed.includes(place)));
      return button;
    }));
  };
  ruler.addEventListener("click", (event) => {
    const x = event.clientX - ruler.getBoundingClientRect().left;
    const byKey = event.detail === 0 ? [...ruler.children].indexOf((event.target as Element).closest("button")!) : -1;
    const near = byKey >= 0 ? places[byKey] : places.filter((place) => Math.abs(X(place.at) - x) < 30).sort((a, b) => Math.abs(X(a.at) - x) - Math.abs(X(b.at) - x))[0];
    if (near === undefined) return;
    const next = toggledHit(it, places, near.which);
    if (next === it) return;
    own.held = Math.max(0, landedOn(places, next.hits as Json).findIndex(({ which }) => which === near.which));
    put(next);
  });

  // A point taken hold of: the one that lands is taken to another hit, another stretches the way between. Only touched, it is what lands.
  let drag: { readonly pointer: number; readonly x: number; readonly from: OnHits; readonly moment: Moment; readonly run: SoundLanding; readonly place: Place; moved: boolean } | undefined;
  graph.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag !== undefined || points.length === 0) return;
    const box = graph.getBoundingClientRect();
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - (event.clientX - box.left), (p.y - (event.clientY - box.top)) * 0.6);
    const best = points.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(best) > 32) return;
    graph.setPointerCapture(event.pointerId);
    own.held = best.which;
    drag = { pointer: event.pointerId, x: event.clientX, from: it, moment: best.moment, run: runs()[best.which]!, place: landedOn(places, it.hits as Json)[best.which]!, moved: false };
    draw();
  });
  graph.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId || timing === undefined) return;
    const by = event.clientX - drag.x;
    if (!drag.moved && Math.abs(by) < 6) return;
    drag.moved = true;
    const second = (wide - 2 * EDGE) / (timing.end - timing.start);
    if (drag.moment === landing(drag.from)) {
      it = movedHit(drag.from, places, drag.place.which, drag.place.at + by / second);
      const was = landedOn(places, drag.from.hits as Json).map(({ which }) => which).filter((which) => which !== drag!.place.which);
      own.held = Math.max(0, landedOn(places, it.hits as Json).findIndex(({ which }) => !was.includes(which)));
    } else {
      let t = drag.run.from + comes(momentsOn(drag.from)[drag.moment], drag.run) + by / second;
      // Caught on where something of the sound begins or ends.
      const caught = timing.hits.flatMap(({ at, end, build }) => [at, end, ...(build === undefined ? [] : [build])]).find((edge) => Math.abs(edge - t) * second < 8);
      if (caught !== undefined) t = caught;
      it = stretchedTo(drag.from, drag.moment, drag.run, t);
    }
    draw();
  });
  graph.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { moved, moment, from } = drag;
    drag = undefined;
    if (moved) return it === from ? draw() : put(it);
    if (moment !== landing(it)) put({ ...it, lands: momentsOn(it)[moment] });
  });
  graph.addEventListener("pointercancel", () => {
    if (drag === undefined) return;
    it = drag.from;
    drag = undefined;
    draw();
  });

  const { starts, lands, ways } = curveRows(name, it, landing(it), definition, registry, own, {
    start: (start) => put(begun(it, start)),
    lands: (moment) => put({ ...it, lands: momentsOn(it)[moment] }),
    shape: (way, curve) => put(resettled({ ...it, [way]: curve })),
    longer: (way, by) => {
      const next = longer(loosened(it, [...runs()].sort((a, b) => b.up + b.home - a.up - a.home)[0]), way, by);
      if (next !== undefined) put(next);
    },
    said: (way) => (it.fits > 0 ? "Fitted" : `${longOf(it)[way].toFixed(2)} s`),
  });
  const speed = rowOf(name, "speed", "beat-speed",
    press("natural speed", "focus-chip", () => put(naturally(it)), "Natural speed"),
    press("fit to sound", "focus-chip", () => put(fittedTo(it)), icon("sound"), "Fit to sound"));
  speed.children[0]!.setAttribute("aria-pressed", String(it.fits === 0 && it.upLong === 0 && it.homeLong === 0));
  speed.children[1]!.setAttribute("aria-pressed", String(it.fits > 0));

  let seen = false;
  return {
    element: el("div", "behaviour-sec beat-curve", el("div", "beat-said", said, every), plot, ruler, starts, lands, ways, speed),
    update() {
      if (graph.clientWidth === 0) return void (seen = false);
      const now = sounds.timing(id);
      if (!seen || now !== timing || graph.clientWidth !== wide || graph.clientHeight !== tall) {
        if (!seen) starts.scrollLeft = own.scroll;
        seen = true;
        timing = now;
        places = timing === undefined ? [] : placesOf(timing);
        if (drag === undefined) draw();
      }
      const t = timing === undefined ? undefined : sounds.at(id);
      needle.hidden = t === undefined || t > timing!.end;
      if (!needle.hidden) needle.style.transform = `translateX(${X(t!).toFixed(1)}px)`;
    },
  };
}
