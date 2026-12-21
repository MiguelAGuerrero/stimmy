// The looper: loops of what the person does, played back over and over, and
// the effects on them and on what is played now (docs/loops-plan.md, mockups
// docs/mockups/loops.html, docs/mockups/dj.html and docs/mockups/mix.html).
//
// Play stays quiet (docs/mockups/loop-objects.html). It is always listening
// (web/sources/listen.ts): nothing is armed.
//   the ribbon  what you just did, faint above the pads, older to the left;
//               the phrase a swipe would take is the brighter part. Swiped
//               up, that phrase lifts into the scene as a ghost
//   a ghost     the phrase rehearsed (docs/mockups/rehearse.html): it loops,
//               in step and heard, but is not kept. The ribbon opens into a
//               lane whose handles move where it starts and ends; a pinch
//               halves or doubles it. Flicked up or dragged into the scene,
//               it is kept there, an orb; dragged back down, it is gone
//   an orb      each loop, in the scene where you played it: a playhead going
//               round its rim, a mark for each act (a tick for a moment, an
//               arc for a hold, a dot for a source started). Only its rim is
//               touched; a tap in its middle reaches the scene.
//                 tap      mute or unmute
//                 drag     place it: full in the middle, quieter to the edge
//                 pinch    out doubles, in halves (a second finger anywhere);
//                          let go at once it stays, held it goes back
//                 flick    away, or off the scene: it echoes out (Undo)
//                 hold     Mix, with it chosen
//   Mix         opens Mix; its dot lights while an effect is on
//
// Mix is a sheet of its own over the lower part of the screen, the scene live
// and touchable above it. Its header holds the tempo (tapped three times or
// more, it sets the tempo from the gaps) and the grid, auto or off
// (docs/loops-plan.md, "Alignment"). Four tabs:
//   Loops    a card per loop; a chosen one opens its tools (½, ×2, Fade,
//            Echo out, remove), its stems and Trigs (when each mark plays)
//   Effects  Roll, Echo and Fill, on the loops and on what is played now;
//            ½, ×2, Fade and Mute; the mute groups
//   XY       the tab is the pad: across for speed, up for fade
//   Slices   each sound's waveform, cut at its beats, each piece a pad
// The effects act on the chosen loop, or on every loop when none is chosen.
// Every control is momentary or latched (./momentary.ts): a tap keeps it, a
// hold lasts until the finger lifts.
//
// Loops are timed in beats on one shared clock, moved on with the scene
// (`step`), so pausing pauses them, a tempo change speeds them all, and they
// keep playing in Edit, as the scene does. Acts are timed to the millisecond
// between steps. With the grid on, what a loop records lands on the nearest
// line of the grid its beat chose (eighths, sixteenths or triplets, the
// plainest that fits) and its length on whole beats; a live tap is never
// held back.
// Loops are live only.

import type { Acts, Target } from "../acts.ts";
import { advance, CONDITIONS, rateAt, lastActs, type Condition, letGo, levelOf, marksOf, play, reshape, resize, rollOf, setDecay, silence, stemsOf, targetKey, type Loop, type LoopPlay, type TimedAct } from "../sources/loop.ts";
import { canKeep, forget, hear as listenTo, levelAt, loopOf, ontoBeat, periodFor, phraseOf, phraseStart, pulseOf, retime, startListening, type Phrase } from "../sources/listen.ts";
import { momentary, type Undo } from "./momentary.ts";
import { busy, createFx, due, echoOut, hear, passes, pending, ROLL, setRoll } from "../sources/fx.ts";
import { alignAdaptive, bpm, tapTempo, TAP_RESET, toleranceAt } from "../sources/tempo.ts";

/** Each grid's colour on a ring's beat dots: eighths plain, sixteenths and triplets told apart. */
const GRID_COLOURS: Readonly<Record<string, string>> = { "1/8": "#8a9aff", "1/16": "#6bdfb0", "1/3": "#ffc46b" };
import { plainName, SHAPE_COLOURS, SHAPE_GLYPHS, wordOf } from "../vocabulary.ts";

/** Milliseconds an orb is held before Mix opens on it. */
const HOLD_FOR = 500;
/** Pixels a finger moves before a touch on an orb is a drag, not a tap. */
const DRAG_FROM = 8;
/** A lift this fast, in pixels a millisecond, flicks an orb away. */
const FLICK = 0.9;
/** A pinch this far apart, as a share of where it began, doubles; this close, halves. */
const PINCH_OUT = 1.35;
const PINCH_IN = 0.74;
/** A pinch held this long, in milliseconds, after it doubled or halved, goes back when let go. */
const PINCH_HELD = 1000;
/** Beats of the ribbon: what is shown of what was heard. */
const RIBBON = 8;
/** Pixels a finger moves up from the ribbon before the phrase lifts. */
const LIFT_FROM = 24;
/** Seconds Undo is offered after a loop is flicked away. */
const UNDO_FOR = 6;
/** How fast a loop can fade: the share of strength each pass loses. Slow ends after about 28 passes, fast after about 8. */
const FADES = [
  { name: "off", decay: 0 },
  { name: "slow", decay: 0.1 },
  { name: "fast", decay: 0.3 },
] as const;
/** A ring's length in beats, as shown: whole, or to a sixteenth. */
const beatsText = (beats: number) => (Number.isInteger(beats) ? String(beats) : beats < 1 ? `${+beats.toFixed(3)}`.replace(/^0/, "") : beats.toFixed(2).replace(/0$/, ""));
/** The colour of a source started (a sound): the clip editor's handle yellow. */
const SOURCE_COLOUR = "#ffd35a";
const SVG = "http://www.w3.org/2000/svg";
const R = 27;

export interface LooperHooks {
  /** A source's name for people: a sound's own name for `sound:<id>`. */
  readonly sourceName?: (source: string) => string;
  /** The sounds that have slices (a beat or more): each with its slices in seconds, and its waveform (peaks over its length). */
  readonly sliceable?: () => readonly {
    readonly id: string;
    readonly name: string;
    readonly slices: readonly { readonly start: number; readonly end: number }[];
    readonly peaks: readonly number[];
    readonly length: number;
  }[];
  /** Seconds a beat: the metronome's period. */
  readonly period: () => number;
  /** Set it, from tap tempo. */
  readonly setPeriod: (period: number) => void;
  /** The scene's surface: where it is touched says where a kept loop's orb goes. */
  readonly scene?: HTMLElement;
}

export interface Looper {
  /** Move every loop on by one engine step, doing its acts. */
  step(dt: number): void;
  /** Draw the ribbon and the orbs again. Cheap: call every frame. */
  update(): void;
  /** Whether anything is heard lately or playing, so the page does not rest. */
  active(): boolean;
  /** Play mode ended: Mix closes. */
  leave(): void;
}

const seconds = () => performance.now() / 1000;
const point = (f: number, r: number) => {
  const a = f * 2 * Math.PI - Math.PI / 2;
  return [32 + r * Math.cos(a), 32 + r * Math.sin(a)] as const;
};
const arc = (a: number, b: number, r: number) => {
  const [x1, y1] = point(a, r);
  const [x2, y2] = point(Math.min(b, a + 0.999), r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/** A ring's picture: its track and a mark for each act. The playhead is drawn on top, apart. */
function ringMarks(acts: readonly TimedAct[], length: number, recording: boolean, grids?: ReadonlyMap<number, string>): string {
  let svg = recording
    ? `<circle cx="32" cy="32" r="${R}" stroke="#ff5c6c66" stroke-width="3" fill="#2a0f16"/>`
    : `<circle cx="32" cy="32" r="${R}" stroke="#2e3250" stroke-width="3" fill="#12131c"/>`;
  // A dot at each whole beat, the first brighter: where the loop's beats are.
  if (!recording) {
    for (let beat = 0; beat < length - 1e-6 && beat < 32; beat++) {
      const [x, y] = point(beat / length, R - 8);
      // Coloured by the grid the beat chose; a beat with no tap is plain.
      const grid = grids?.get(beat);
      const chose = grid !== undefined && grid !== "1/8";
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${chose ? 2.4 : beat === 0 ? 2 : 1.4}" fill="${GRID_COLOURS[grid ?? "1/8"] ?? "#8a9aff"}" opacity="${chose || beat === 0 ? 0.95 : 0.5}"/>`;
    }
  }
  for (const mark of marksOf(acts, length)) {
    if (!("entity" in mark.target)) {
      const [x, y] = point(mark.from, R);
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4" fill="${SOURCE_COLOUR}"/>`;
      continue;
    }
    const shape = wordOf(mark.target.input)?.shape ?? "moment";
    const colour = SHAPE_COLOURS[shape];
    if (shape === "span" && mark.to !== undefined && mark.to > mark.from) {
      svg += `<path d="${arc(mark.from, mark.to, R)}" stroke="${colour}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    } else {
      const [x1, y1] = point(mark.from, R - 6);
      const [x2, y2] = point(mark.from, R + 4);
      svg += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${colour}" stroke-width="2.5" stroke-linecap="round"/>`;
    }
  }
  return svg;
}

export function attachLooper(container: HTMLElement, acts: Acts, hooks: LooperHooks): Looper {
  /** The shared clock, in beats: moved on each step; `wallAt` is the page's time it was last read at. */
  let beats = 0;
  let wallAt = seconds();
  /** Now on the shared clock, to the millisecond between steps. */
  const now = () => beats + (seconds() - wallAt) / hooks.period();
  /** Whether what loops record lands on the adaptive grid. */
  let aligned = true;
  /** What the person did lately, for Keep. */
  const listening = startListening();
  /** Whether anything was heard within the ribbon's span: the clock runs, and the ribbon moves. */
  const heardLately = () => listening.acts.length > 0 && now() - listening.acts.at(-1)!.at < RIBBON;
  acts.listen((act) => {
    // The clock may have rested with the page: it carries on from here.
    if (rings.length === 0 && !busy(fx) && !heardLately()) wallAt = seconds();
    listenTo(listening, act, now());
  });
  let count = 0;
  interface Ring {
    play: LoopPlay;
    /** Its orb in the scene. */
    element: HTMLDivElement;
    svg: SVGSVGElement;
    head: SVGCircleElement;
    trail: SVGPathElement;
    length: HTMLSpanElement;
    /** Where its orb sits: a share of the scene's width and height. */
    x: number;
    y: number;
    /** Its card in Mix's Loops. */
    card: HTMLDivElement;
    cardSvg: SVGSVGElement;
    cardHead: SVGCircleElement;
    cardInfo: HTMLElement;
    cardMute: HTMLButtonElement;
    /** Its number, as people call it ("Loop 2"). */
    n: number;
    echoing?: boolean;
  }
  const rings: Ring[] = [];
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const it = document.createElement(tag);
    it.className = className;
    if (text !== undefined) it.textContent = text;
    if (it instanceof HTMLButtonElement) it.type = "button";
    return it;
  };

  // ---- Play: the ribbon, Keep and Mix; the orbs in the scene ----
  const ribbon = document.createElementNS(SVG, "svg");
  ribbon.setAttribute("class", "loop-ribbon");
  ribbon.setAttribute("viewBox", "0 0 160 24");
  ribbon.setAttribute("preserveAspectRatio", "none");
  ribbon.setAttribute("aria-hidden", "true");
  const ribbonHint = el("p", "loop-hint", "Play, then swipe up here to loop it");
  const strip = el("div", "loop-strip");
  const undoButton = el("button", "loop-undo");
  undoButton.hidden = true;
  const mixButton = el("button", "mix-button");
  mixButton.innerHTML = `<i class="mix-dot" aria-hidden="true"></i><span>Mix</span>`;
  mixButton.setAttribute("aria-label", "Mix: the loops and the effects");
  strip.append(undoButton, mixButton);
  const ribbonBox = el("div", "loop-ribbon-box");
  ribbonBox.tabIndex = 0;
  ribbonBox.setAttribute("role", "button");
  ribbonBox.append(ribbon, ribbonHint);
  // Rehearsing: the ribbon opens into a lane, the phrase between two handles.
  const lane = el("div", "loop-lane");
  lane.hidden = true;
  const laneTop = el("div", "lane-top");
  const laneTitle = el("b", "lane-title");
  const laneSay = el("span", "lane-say", "↑ keep · ↓ throw away");
  laneSay.setAttribute("title", "Flick it up into the scene to keep it; drag it back down to throw it away");
  laneTop.append(laneTitle, laneSay);
  const laneTrack = el("div", "lane-track");
  const laneMarks = el("div", "lane-marks");
  const outBefore = el("div", "lane-out");
  const outAfter = el("div", "lane-out");
  const startHandle = el("button", "lane-handle start");
  const endHandle = el("button", "lane-handle end");
  startHandle.setAttribute("aria-label", "Where the loop starts: drag, or use the arrow keys");
  endHandle.setAttribute("aria-label", "Where the loop ends: drag, or use the arrow keys");
  const laneHead = el("span", "lane-head");
  laneTrack.append(laneMarks, outBefore, outAfter, laneHead, startHandle, endHandle);
  const laneChips = el("div", "lane-chips");
  const laneHalve = el("button", "lane-chip", "½");
  const laneLength = el("span", "lane-chip length");
  const laneDouble = el("button", "lane-chip", "×2");
  const laneGrid = el("button", "lane-chip grid");
  laneHalve.setAttribute("aria-label", "Halve it");
  laneDouble.setAttribute("aria-label", "Double it");
  laneChips.append(laneHalve, laneLength, laneDouble, laneGrid);
  lane.append(laneTop, laneTrack, laneChips);
  container.append(ribbonBox, lane, strip);
  /** The orbs' layer: the scene's, under the controls. */
  const layer = el("div", "loop-orbs");
  container.before(layer);

  // ---- Mix: a sheet of its own over the lower part, the scene live above ----
  const sheet = el("section", "mix sheet");
  sheet.hidden = true;
  sheet.setAttribute("aria-label", "Mix");
  const grab = el("div", "mix-grab");
  grab.setAttribute("aria-hidden", "true");
  const head = el("div", "mix-head");
  const title = el("b", "mix-title", "Mix");
  const tempo = el("button", "mix-chip tempo-tap");
  const grid = el("button", "mix-chip tempo-grid");
  const keep = el("button", "mix-chip xy-lock", "🔒 Keep");
  keep.setAttribute("aria-pressed", "false");
  keep.setAttribute("aria-label", "Keep: lifting leaves the loops where the pad put them");
  const closeButton = el("button", "mix-close", "✕");
  closeButton.setAttribute("aria-label", "Close Mix");
  head.append(title, tempo, grid, keep, closeButton);
  const TABS = [
    { id: "loops", name: "Loops" },
    { id: "effects", name: "Effects" },
    { id: "xy", name: "XY" },
    { id: "slices", name: "Slices" },
  ] as const;
  type Tab = (typeof TABS)[number]["id"];
  let tab: Tab = "loops";
  const tabs = el("div", "mix-tabs");
  tabs.setAttribute("role", "tablist");
  const tabButtons = new Map<Tab, HTMLButtonElement>();
  for (const { id, name } of TABS) {
    const it = el("button", `mix-tab ${id}-tab`, name);
    it.setAttribute("role", "tab");
    it.addEventListener("click", () => setTab(id));
    tabButtons.set(id, it);
    tabs.append(it);
  }
  const body = el("div", "mix-body sheet-scroll");
  sheet.append(grab, head, tabs, body);
  // In the scene's own layer, beside the looper: over the strip and the pads, under the top bar.
  container.before(sheet);

  // Loops.
  const loopsPanel = el("div", "mix-panel loops-panel");
  const cards = el("div", "loop-cards");
  const noLoops = el("p", "mix-empty", "No loops yet. Play something, then press Keep: what you just did loops.");
  loopsPanel.append(noLoops, cards);
  /** The chosen loop's tools, under its card. */
  const tools = el("div", "loop-tools");
  const halve = el("button", "halve", "½");
  const double = el("button", "double", "×2");
  const fade = el("button", "fade");
  const echoOutButton = el("button", "echo-out", "Echo out");
  const remove = el("button", "remove", "✕");
  halve.setAttribute("aria-label", "Halve: play its first half, twice as often. Hold for only while held");
  double.setAttribute("aria-label", "Double: play twice as much, half as often. Hold for only while held");
  echoOutButton.setAttribute("aria-label", "Echo out: stop it softly, its last beat echoing a beat apart, weaker each time, until it is gone");
  remove.setAttribute("aria-label", "Remove this loop");
  const toolRow = el("div", "tool-row");
  toolRow.append(halve, double, fade, echoOutButton, remove);
  const stems = el("div", "loop-stems");
  const trigsLink = el("button", "trigs-link");
  trigsLink.innerHTML = `<span>Trigs: when each mark plays</span><span aria-hidden="true">›</span>`;
  tools.append(toolRow, stems, trigsLink);

  // Trigs: the chosen loop large, a mark touched, then when it plays.
  const trigsPanel = el("div", "mix-panel trigs-panel");
  const trigsHead = el("div", "trigs-head");
  const trigsBack = el("button", "trigs-back", "‹ Loop");
  const trigsPass = el("span", "mix-chip trigs-pass");
  trigsHead.append(trigsBack, el("b", "", "Trigs"), trigsPass);
  const trigsRing = document.createElementNS(SVG, "svg");
  trigsRing.setAttribute("viewBox", "0 0 64 64");
  trigsRing.setAttribute("class", "trigs-ring");
  const trigsSay = el("p", "mix-hint");
  const trigsChips = el("div", "trigs-chips");
  trigsPanel.append(trigsHead, trigsRing, trigsSay, trigsChips);

  // Effects.
  const effectsPanel = el("div", "mix-panel effects-panel");
  const effectsHint = el("p", "mix-hint", "Tap keeps it on · hold: only while held · on the loops and on what you play");
  const fxGrid = el("div", "fx-grid");
  const fxPad = (name: string, text: string, small: string, label: string) => {
    const it = el("button", `fx-pad ${name}`);
    it.innerHTML = `<span>${text}</span><small>${small}</small>`;
    it.setAttribute("aria-label", `${label}. Tap to keep, hold for only while held`);
    it.setAttribute("aria-pressed", "false");
    fxGrid.append(it);
    return it;
  };
  const rollFx = fxPad("roll", "Roll", "¼ beat repeats", "Roll: loops repeat their next quarter beat, and a hold repeats every quarter beat");
  const echoFx = fxPad("echo", "Echo", "½ beat · fading", "Echo: every tap and hold, yours and the loops', comes again half a beat later, weaker each time");
  const fillFx = fxPad("fill", "Fill", "fill trigs play", "Fill: marks set to play in a fill play now");
  const everyLabel = el("p", "mix-label", "Every loop");
  const everyRow = el("div", "every-row");
  const halveFx = el("button", "halve", "½");
  const doubleFx = el("button", "double", "×2");
  const fadeFx = el("button", "fade", "Fade off");
  const muteFx = el("button", "mute", "Mute");
  everyRow.append(halveFx, doubleFx, fadeFx, muteFx);
  const groupsLabel = el("p", "mix-label", "Mute groups");
  const fxStems = el("div", "loop-stems fx-stems");
  effectsPanel.append(effectsHint, fxGrid, everyLabel, everyRow, groupsLabel, fxStems);

  // XY.
  const xyPanel = el("div", "mix-panel xy-panel");
  const xy = el("div", "xy-pad");
  xy.innerHTML = `<span class="xy-label left">½</span><span class="xy-label right">×2</span><span class="xy-label top">fades fast</span><span class="xy-label bottom">steady</span><span class="xy-readout"></span><i class="xy-puck" hidden></i>`;
  xyPanel.append(xy);
  const xyReadout = xy.querySelector<HTMLElement>(".xy-readout")!;
  const xyPuck = xy.querySelector<HTMLElement>(".xy-puck")!;

  // Slices.
  const slicesPanel = el("div", "mix-panel slices-panel");

  const panels: Record<Tab, HTMLElement> = { loops: loopsPanel, effects: effectsPanel, xy: xyPanel, slices: slicesPanel };
  body.append(loopsPanel, trigsPanel, effectsPanel, xyPanel, slicesPanel);
  /** Trigs is open, in place of the loops. */
  let trigsOpen = false;
  const setTab = (next: Tab) => {
    tab = next;
    if (next !== "loops") trigsOpen = false;
    for (const [id, it] of tabButtons) {
      it.classList.toggle("on", id === tab);
      it.setAttribute("aria-selected", String(id === tab));
    }
    for (const id of Object.keys(panels) as Tab[]) panels[id].hidden = id !== tab || (id === "loops" && trigsOpen);
    trigsPanel.hidden = !(tab === "loops" && trigsOpen);
    body.dataset.tab = trigsOpen ? "trigs" : tab;
    keep.hidden = tab !== "xy";
    grid.hidden = tab === "xy";
    if (trigsOpen && chosen !== undefined) showTrigs(chosen);
    slicesPanel.dataset.look = "";
    showAll();
  };
  const openMix = (at: Tab = tab) => {
    sheet.hidden = false;
    container.hidden = true;
    setTab(at);
  };
  const closeMix = () => {
    sheet.hidden = true;
    container.hidden = false;
    trigsOpen = false;
    showAll();
  };
  mixButton.addEventListener("click", () => openMix());
  closeButton.addEventListener("click", closeMix);

  /** Tap tempo's taps, in the page's seconds. */
  const taps: number[] = [];
  const tapped = () => {
    const t = seconds();
    if (taps.length > 0 && t - taps.at(-1)! > TAP_RESET) taps.length = 0;
    taps.push(t);
    const period = tapTempo(taps);
    if (period !== undefined) {
      // The clock keeps its place: what has passed was at the old tempo.
      beats = now();
      wallAt = t;
      hooks.setPeriod(period);
    }
    showAll();
  };
  tempo.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    tapped();
  });
  tempo.addEventListener("click", (event) => {
    if (event.detail === 0) tapped();
  });
  grid.addEventListener("click", () => {
    aligned = !aligned;
    showAll();
  });

  // ---- Keep: what was just played becomes a loop ----
  /** Where the person touched the scene lately, in the layer's pixels, at a beat: where a kept loop's orb goes. */
  const touches: { x: number; y: number; at: number }[] = [];
  hooks.scene?.addEventListener("pointerdown", (event) => {
    const box = layer.getBoundingClientRect();
    touches.push({ x: event.clientX - box.left, y: event.clientY - box.top, at: now() });
    if (touches.length > 64) touches.shift();
  }, { capture: true });
  /** The grid the loops land on, if it is on. */
  const alignNow = () => {
    const tolerance = toleranceAt(hooks.period());
    return aligned ? { place: (times: readonly number[], votes: readonly boolean[]) => alignAdaptive(times, votes, tolerance), beat: 1 } : undefined;
  };
  /** Where it was played: the middle of the touches on the scene since `from`. */
  const playedAt = (from: number) => {
    const near = touches.filter((t) => t.at >= from - 0.05);
    return near.length === 0 ? undefined : { x: near.reduce((sum, t) => sum + t.x, 0) / near.length, y: near.reduce((sum, t) => sum + t.y, 0) / near.length };
  };

  // ---- Loops ----
  /** The loop chosen in Mix: its tools open, and the effects act on it alone. None: they act on every loop. */
  let chosen: Ring | undefined;
  const alive = (ring: Ring) => rings.includes(ring);
  /** The rings still playing: not echoing out. */
  const playing = () => rings.filter((ring) => !ring.echoing);
  /** What the effects act on: the chosen loop, or every loop. */
  const targets = () => (chosen !== undefined && !chosen.echoing ? [chosen] : playing());
  const setMuted = (ring: Ring, muted: boolean) => {
    ring.play.muted = muted;
    if (muted) for (const act of letGo(ring.play)) acts.apply(act);
    show();
  };
  const ringSvg = () => {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    return svg;
  };
  const playhead = () => {
    const it = document.createElementNS(SVG, "circle");
    it.setAttribute("r", "4.5");
    it.setAttribute("fill", "#fff");
    return it;
  };
  const choose = (ring: Ring | undefined) => {
    chosen = ring;
    trigsOpen = false;
    trigMark = undefined;
    for (const r of rings) r.card.classList.toggle("sel", r === ring);
    if (ring === undefined) tools.remove();
    else ring.card.after(tools);
    stems.dataset.look = "";
    if (!sheet.hidden) setTab(tab);
    showAll();
  };
  // ---- Orbs: where they sit, and what that does ----
  /** The scene's size in the layer, above the controls: the last seen while they are hidden (Mix open). */
  let area = { w: 360, h: 560 };
  const measure = () => {
    const box = layer.getBoundingClientRect();
    if (box.width === 0) return area;
    const controls = container.hidden ? undefined : container.getBoundingClientRect();
    const bottom = controls === undefined || controls.height === 0 ? area.h : controls.top - box.top - 8;
    area = { w: box.width, h: Math.max(120, Math.min(box.height, bottom)) };
    return area;
  };
  /** An orb's size in pixels: larger the longer its loop. */
  const orbSize = (ring: Ring) => Math.round(Math.min(100, Math.max(46, 58 + 10 * Math.log2(ring.play.loop.length / 4))));
  /** How loud an orb plays where it sits (web/sources/listen.ts). */
  const gainAt = (x: number, y: number) => {
    const { w, h } = area;
    return levelAt(Math.hypot(x * w - w / 2, y * h - h / 2) / (Math.min(w, h) / 2));
  };
  const TOP = 56;
  /** Kept inside the scene, below the top bar. */
  const clampTo = (px: number, py: number, half: number) => {
    const { w, h } = area;
    return { x: Math.min(w - half, Math.max(half, px)) / w, y: Math.min(h - half, Math.max(TOP + half, py)) / h };
  };
  /** A place for a new orb: where it was played if that is clear of the others, else the nearest clear spot around the middle. */
  const placeFor = (where: { x: number; y: number } | undefined, size: number) => {
    const { w, h } = area;
    const clear = (px: number, py: number) => rings.every((r) => Math.hypot(r.x * w - px, r.y * h - py) > (size + orbSize(r)) / 2 + 6);
    if (where !== undefined && clear(where.x, where.y)) return clampTo(where.x, where.y, size / 2);
    const from = where ?? { x: w / 2, y: h / 2 };
    for (let k = 1; k < 48; k++) {
      const angle = k * 2.399;
      const r = (size * 0.9) * Math.sqrt(k);
      const px = from.x + r * Math.cos(angle);
      const py = from.y + r * Math.sin(angle);
      if (px > size / 2 && px < w - size / 2 && py > TOP + size / 2 && py < h - size / 2 && clear(px, py)) return clampTo(px, py, size / 2);
    }
    return clampTo(from.x, from.y, size / 2);
  };
  const moveTo = (ring: Ring, x: number, y: number) => {
    ring.x = x;
    ring.y = y;
    ring.play.gain = gainAt(x, y);
  };

  /** An orb and its card, not yet in the scene. */
  const makeOrb = (playing: LoopPlay) => {
    const element = el("div", "loop-orb");
    element.tabIndex = 0;
    element.setAttribute("role", "button");
    const svg = ringSvg();
    svg.setAttribute("class", "orb-marks");
    const trail = document.createElementNS(SVG, "path");
    trail.setAttribute("stroke", "#ffffff40");
    trail.setAttribute("stroke-width", "3");
    trail.setAttribute("fill", "none");
    const head = playhead();
    const length = el("span", "loop-length");
    // Only the rim is touched: a tap in the middle reaches the scene.
    const hit = ringSvg();
    hit.setAttribute("class", "orb-hit");
    hit.innerHTML = `<circle cx="32" cy="32" r="${R}" fill="none" stroke="transparent" stroke-width="22" pointer-events="stroke"/>`;
    const rim = hit.firstElementChild as SVGCircleElement;
    element.append(svg, length, hit);
    playing.fill = filling;
    // Its card in Mix.
    const card = el("div", "loop-card");
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    const cardSvg = ringSvg();
    cardSvg.setAttribute("class", "card-ring");
    const cardHead = playhead();
    const cardInfo = el("span", "card-info");
    const cardMute = el("button", "card-mute");
    card.append(cardSvg, cardInfo, cardMute);
    const ring: Ring = { play: playing, element, svg, head, trail, length, x: 0.5, y: 0.5, card, cardSvg, cardHead, cardInfo, cardMute, n: count };
    drawRing(ring);
    return { ring, rim };
  };
  const addRing = (playing: LoopPlay, where?: { x: number; y: number }) => {
    const { ring, rim } = makeOrb(playing);
    const { element, card, cardMute } = ring;
    measure();
    const spot = placeFor(where, orbSize(ring));
    moveTo(ring, spot.x, spot.y);
    rings.push(ring);
    layer.append(element);
    element.classList.add("born");
    window.setTimeout(() => element.classList.remove("born"), 600);
    cards.append(card);
    card.addEventListener("click", (event) => {
      if (cardMute.contains(event.target as Node)) return;
      choose(chosen === ring ? undefined : ring);
    });
    card.addEventListener("keydown", (event) => {
      if (event.target === card && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        choose(chosen === ring ? undefined : ring);
      }
    });
    cardMute.addEventListener("click", () => {
      if (!ring.echoing) setMuted(ring, !ring.play.muted);
    });
    orbGestures(ring, rim);
    showAll();
  };

  /** Mix, opened on a loop. */
  const openOn = (ring: Ring) => {
    choose(ring);
    openMix("loops");
  };

  /** The touch on an orb now, if any: one at a time, and a second finger anywhere makes it a pinch. */
  interface Touch {
    ring: Ring;
    id: number;
    /** Where the finger came down, and the orb's centre then, in the layer's pixels. */
    from: { x: number; y: number };
    orbFrom: { x: number; y: number };
    at: number;
    /** Where it is now, and lately, for the flick's speed. */
    last: { x: number; y: number; t: number }[];
    dragged: boolean;
    held: boolean;
    timer: number | undefined;
    pinch?: { id: number; from: number; at: { x: number; y: number }; done?: { undo: Undo; at: number } };
    /** Pulled up out of the ribbon: let go in the scene, the ghost rests there to be rehearsed. */
    lifting?: boolean;
  }
  let touch: Touch | undefined;
  const local = (event: PointerEvent) => {
    const box = layer.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const orbGestures = (ring: Ring, rim: SVGCircleElement) => {
    rim.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || touch !== undefined || ring.echoing) return;
      event.preventDefault();
      event.stopPropagation();
      rim.setPointerCapture(event.pointerId);
      measure();
      const p = local(event);
      touch = {
        ring, id: event.pointerId, from: p, orbFrom: { x: ring.x * area.w, y: ring.y * area.h }, at: performance.now(),
        last: [{ ...p, t: performance.now() }], dragged: false, held: false,
        timer: window.setTimeout(() => {
          if (touch?.ring !== ring || touch.dragged || touch.pinch !== undefined || isGhost(ring)) return;
          touch.held = true;
          openOn(ring);
        }, HOLD_FOR),
      };
      ring.element.classList.add("touched");
    });
    rim.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (touch?.ring === ring) window.clearTimeout(touch.timer);
      if (!isGhost(ring)) openOn(ring);
    });
    // A wheel over it doubles (up) or halves (down), and stays.
    let wheeled = 0;
    rim.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (performance.now() - wheeled < 250 || ring.echoing) return;
      wheeled = performance.now();
      resizeRing(ring, event.deltaY < 0 ? 2 : 0.5);
      showAll();
    }, { passive: false });
    ring.element.addEventListener("keydown", (event) => {
      if (event.target !== ring.element || ring.echoing) return;
      if (isGhost(ring) && (event.key === "Enter" || event.key === " ")) keepGhost();
      else if (isGhost(ring) && (event.key === "Delete" || event.key === "Backspace" || event.key === "Escape")) throwGhost();
      else if (event.key === "Enter" || event.key === " ") setMuted(ring, !ring.play.muted);
      else if (event.key === "+" || event.key === "=") resizeRing(ring, 2);
      else if (event.key === "-") resizeRing(ring, 0.5);
      else if (event.key === "Delete" || event.key === "Backspace") flickAway(ring, 0, 1);
      else return;
      event.preventDefault();
      showAll();
    });
  };
  // A second finger, anywhere, while an orb is touched: a pinch. It is the
  // orb's, never the scene's.
  const otherFinger = (event: PointerEvent) => {
    if (touch === undefined || event.pointerId === touch.id) return false;
    return touch.pinch === undefined || touch.pinch.id === event.pointerId;
  };
  window.addEventListener("pointerdown", (event) => {
    if (!otherFinger(event) || touch === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    window.clearTimeout(touch.timer);
    const at = local(event);
    const finger = touch.last.at(-1)!;
    touch.pinch = { id: event.pointerId, from: Math.max(20, Math.hypot(at.x - finger.x, at.y - finger.y)), at };
    // A pinch is not a drag: the orb goes back where it was.
    if (touch.dragged) {
      touch.dragged = false;
      touch.ring.x = touch.orbFrom.x / area.w;
      touch.ring.y = touch.orbFrom.y / area.h;
    }
  }, { capture: true });
  // The finger on an orb, followed wherever it goes: off the rim, and off the orb.
  window.addEventListener("pointermove", (event) => {
    if (swipe !== undefined && event.pointerId === swipe.id) {
      const p = local(event);
      // Up out of the ribbon: the phrase lifts, and the finger carries its ghost.
      if (swipe.y - p.y > LIFT_FROM) {
        swipe = undefined;
        const ghost = startRehearsal(now(), p);
        if (ghost !== undefined) {
          touch = { ring: ghost, id: event.pointerId, from: p, orbFrom: p, at: performance.now(), last: [{ ...p, t: performance.now() }], dragged: true, held: false, timer: undefined, lifting: true };
          ghost.element.classList.add("touched", "dragging");
        }
      }
      return;
    }
    if (touch === undefined) return;
    if (touch.pinch !== undefined && event.pointerId === touch.pinch.id) {
      event.stopPropagation();
      touch.pinch.at = local(event);
      pinchMove();
      return;
    }
    if (event.pointerId !== touch.id) return;
    const ring = touch.ring;
    const p = local(event);
    touch.last.push({ ...p, t: performance.now() });
    if (touch.last.length > 6) touch.last.shift();
    if (touch.pinch !== undefined) return pinchMove();
    if (!touch.dragged && Math.hypot(p.x - touch.from.x, p.y - touch.from.y) > DRAG_FROM && !touch.held) {
      touch.dragged = true;
      window.clearTimeout(touch.timer);
      ring.element.classList.add("dragging");
    }
    if (!touch.dragged) return;
    // Free while dragged, off the edge too: off the scene, it goes.
    const { w, h } = area;
    ring.x = (touch.orbFrom.x + p.x - touch.from.x) / w;
    ring.y = (touch.orbFrom.y + p.y - touch.from.y) / h;
    ring.play.gain = gainAt(Math.min(1, Math.max(0, ring.x)), Math.min(1, Math.max(0, ring.y)));
    show();
  }, { capture: true });
  const lift = (event: PointerEvent) => {
    if (touch === undefined) return;
    const t = touch;
    const ring = t.ring;
    if (t.pinch !== undefined && event.pointerId === t.pinch.id) event.stopPropagation();
    else if (event.pointerId !== t.id) return;
    touch = undefined;
    window.clearTimeout(t.timer);
    ring.element.classList.remove("touched", "dragging");
    if (t.pinch !== undefined) return pinchEnd(t);
    if (t.held) return;
    if (event.type === "pointercancel") {
      if (t.lifting && isGhost(ring)) throwGhost();
      return;
    }
    if (!t.dragged) {
      if (isGhost(ring)) nudgeSay();
      else setMuted(ring, !ring.play.muted);
      return;
    }
    // How fast it was moving as it was let go: over the last tenth of a second, a pause before lifting counting as still.
    const at = performance.now();
    const recent = t.last.filter((q) => q.t >= at - 100);
    const first = recent[0] ?? t.last.at(-1)!;
    const end = t.last.at(-1)!;
    const dt = Math.max(16, at - first.t);
    const speed = Math.hypot(end.x - first.x, end.y - first.y) / dt;
    if (isGhost(ring)) {
      const vy = (end.y - first.y) / dt;
      // Below the scene is the lane: back where it came from.
      const down = ring.y > 1;
      if (t.lifting) {
        if (down) throwGhost();
        else {
          const spot = clampTo(ring.x * area.w, ring.y * area.h, orbSize(ring) / 2);
          moveTo(ring, spot.x, spot.y);
          showAll();
        }
      } else if (down || (speed > FLICK && vy > 0)) throwGhost();
      else {
        // Kept where it lands; a flick carries it on a little.
        const carry = speed > FLICK ? 120 : 0;
        keepGhost({ x: ring.x * area.w + ((end.x - first.x) / dt) * carry, y: ring.y * area.h + vy * carry });
      }
      return;
    }
    const off = ring.x < 0 || ring.x > 1 || ring.y < 0 || ring.y > 1;
    if (speed > FLICK || off) {
      flickAway(ring, (end.x - first.x) / dt, (end.y - first.y) / dt);
      return;
    }
    const spot = clampTo(ring.x * area.w, ring.y * area.h, orbSize(ring) / 2);
    moveTo(ring, spot.x, spot.y);
    showAll();
  };
  window.addEventListener("pointerup", lift, { capture: true });
  window.addEventListener("pointercancel", lift, { capture: true });
  const pinchMove = () => {
    const t = touch;
    if (t?.pinch === undefined || t.pinch.done !== undefined) return;
    const finger = t.last.at(-1)!;
    const ratio = Math.hypot(t.pinch.at.x - finger.x, t.pinch.at.y - finger.y) / t.pinch.from;
    const factor = ratio >= PINCH_OUT ? 2 : ratio <= PINCH_IN ? 0.5 : undefined;
    if (factor === undefined) return;
    const undo = resizeRing(t.ring, factor);
    if (undo === undefined) return;
    t.pinch.done = { undo, at: performance.now() };
    t.ring.element.classList.add("pinched");
    window.setTimeout(() => t.ring.element.classList.remove("pinched"), 300);
    showAll();
  };
  /** Let go of a pinch: at once, what it did stays; held, it goes back (momentary or latched). */
  const pinchEnd = (t: Touch) => {
    const done = t.pinch?.done;
    if (done !== undefined && !isGhost(t.ring) && performance.now() - done.at >= PINCH_HELD) done.undo();
    showAll();
  };

  // ---- Flicked away: echoes out, with Undo for a while ----
  let undoTimer: number | undefined;
  let undoing: (() => void) | undefined;
  undoButton.addEventListener("click", () => {
    undoing?.();
    undoing = undefined;
    undoButton.hidden = true;
  });
  const flickAway = (ring: Ring, vx: number, vy: number) => {
    const before = { loop: rolled.get(ring) ?? ring.play.loop, x: Math.min(1, Math.max(0, ring.x)), y: Math.min(1, Math.max(0, ring.y)), decay: ring.play.decay, conditions: new Map(ring.play.conditions), silenced: new Set(ring.play.silenced) };
    // It flies on the way it was going, and fades.
    const speed = Math.hypot(vx, vy) || 1;
    ring.element.style.setProperty("--fly-x", `${(vx / speed) * 160}px`);
    ring.element.style.setProperty("--fly-y", `${(vy / speed) * 160}px`);
    ring.element.classList.add("flown");
    echoOutRing(ring);
    window.clearTimeout(undoTimer);
    undoButton.textContent = `Loop ${ring.n} gone · Undo`;
    undoButton.setAttribute("aria-label", `Loop ${ring.n} echoed out: undo to bring it back`);
    undoButton.hidden = false;
    undoing = () => {
      if (alive(ring)) removeRing(ring);
      const again = play(before.loop, ++count, now());
      setDecay(again, before.decay);
      for (const [mark, condition] of before.conditions) again.conditions.set(mark, condition);
      for (const key of before.silenced) again.silenced.add(key);
      measure();
      addRing(again, { x: before.x * area.w, y: before.y * area.h });
    };
    undoTimer = window.setTimeout(() => {
      undoButton.hidden = true;
      undoing = undefined;
    }, UNDO_FOR * 1000);
  };
  /** A ring's marks and length, drawn again when what it plays changes; its playhead stays on top. */
  const drawRing = (ring: Ring) => {
    const { loop } = ring.play;
    const marks = ringMarks(loop.acts, loop.length, false, loop.grids);
    ring.svg.innerHTML = marks;
    ring.svg.append(ring.trail, ring.head);
    ring.cardSvg.innerHTML = marks;
    ring.cardSvg.append(ring.cardHead);
    ring.length.textContent = `${beatsText(loop.length)}♩`;
  };
  /** Take a ring away: what it holds is let go. */
  const removeRing = (ring: Ring) => {
    for (const act of letGo(ring.play)) acts.apply(act);
    ring.element.remove();
    ring.card.remove();
    rings.splice(rings.indexOf(ring), 1);
    rolled.delete(ring);
    xyKept.delete(ring);
    if (chosen === ring) choose(undefined);
    showAll();
  };
  /** Play `loop` on a ring in step with the clock; what it held is let go. */
  const reshapeRing = (ring: Ring, loop: Loop) => {
    for (const act of reshape(ring.play, loop, now())) acts.apply(act);
    drawRing(ring);
    show();
  };
  const fadeOf = (ring: Ring | undefined) => (ring === undefined ? FADES[0] : (FADES.find((f) => Math.abs(f.decay - ring.play.decay) < 1e-9) ?? FADES[0]));

  // The chosen loop's tools. Each is momentary or latched (./momentary.ts):
  // a tap keeps it; held, it lasts until the finger lifts, and the loop is
  // as it was. Each returns how to undo itself, on the loop it changed.
  const resizeRing = (ring: Ring, factor: number): Undo | undefined => {
    if (isGhost(ring)) return resizeGhost(factor);
    // A rolling loop is resized when it slips back: what it rolled from changes.
    const from = rolled.get(ring);
    if (from !== undefined) {
      const loop = resize(from, factor);
      if (loop === undefined) return undefined;
      rolled.set(ring, loop);
      return () => alive(ring) && rolled.has(ring) && rolled.set(ring, from);
    }
    const loop = resize(ring.play.loop, factor);
    if (loop === undefined) return undefined;
    const before = ring.play.loop;
    reshapeRing(ring, loop);
    return () => alive(ring) && reshapeRing(ring, before);
  };
  const fadeRing = (ring: Ring, decay: number): Undo => {
    const was = { decay: ring.play.decay, pass: ring.play.pass };
    setDecay(ring.play, decay);
    return () => {
      if (!alive(ring)) return;
      ring.play.decay = was.decay;
      ring.play.pass = was.pass;
    };
  };
  const nextFade = (ring: Ring | undefined) => FADES[(FADES.indexOf(fadeOf(ring)) + 1) % FADES.length]!.decay;
  momentary(halve, () => (chosen === undefined ? undefined : resizeRing(chosen, 0.5)));
  momentary(double, () => (chosen === undefined ? undefined : resizeRing(chosen, 2)));
  momentary(fade, () => {
    if (chosen === undefined) return undefined;
    const undo = fadeRing(chosen, nextFade(chosen));
    showAll();
    return () => {
      undo();
      showAll();
    };
  });
  /** Echo Out: it stops now; its echoes carry on, and the loop goes when they are gone. */
  function echoOutRing(ring: Ring) {
    if (!ring.play.muted) echoOut(fx, lastActs(ring.play, 1, now()));
    setMuted(ring, true);
    ring.echoing = true;
    ring.element.classList.add("echoing");
    ring.card.classList.add("echoing");
    ring.element.setAttribute("aria-disabled", "true");
    if (chosen === ring) choose(undefined);
    if (!pending(fx, ring.play.owner)) removeRing(ring);
  }
  echoOutButton.addEventListener("click", () => {
    if (chosen !== undefined) echoOutRing(chosen);
  });
  remove.addEventListener("click", () => {
    if (chosen !== undefined) removeRing(chosen);
  });

  /** A stem's name and colour: an input's glyph and plain name, or a sound's name. */
  const stemLabel = (target: Target) => {
    if ("entity" in target) {
      const shape = wordOf(target.input)?.shape ?? "moment";
      return { text: `${SHAPE_GLYPHS[shape]} ${plainName(target.input)}`, colour: SHAPE_COLOURS[shape] };
    }
    return { text: `● ${hooks.sourceName?.(target.source) ?? target.source}`, colour: SOURCE_COLOUR };
  };
  /**
   * Chips for the stems of `among` into `into`: tapped, a stem is muted in
   * every one of them that plays it (a mute group when there are several),
   * or played again if all had it muted.
   */
  const showStems = (into: HTMLElement, among: readonly Ring[]) => {
    const found = new Map<string, Target>();
    for (const ring of among) for (const target of stemsOf(ring.play.loop)) found.set(targetKey(target), target);
    const look = [...found.keys()].map((key) => `${key}${among.every((r) => !stemsOf(r.play.loop).some((t) => targetKey(t) === key) || r.play.silenced.has(key)) ? "-" : "+"}`).join("|") + among.map((r) => r.n).join();
    if (into.dataset.look === look) return;
    into.dataset.look = look;
    into.replaceChildren();
    into.hidden = found.size === 0;
    for (const [key, target] of found) {
      const having = among.filter((r) => stemsOf(r.play.loop).some((t) => targetKey(t) === key));
      const off = having.every((r) => r.play.silenced.has(key));
      const { text, colour } = stemLabel(target);
      const chip = el("button", "stem", text);
      chip.style.setProperty("--stem", colour);
      chip.classList.toggle("off", off);
      chip.setAttribute("aria-pressed", String(!off));
      chip.setAttribute("aria-label", `${text.slice(2)}: ${off ? "muted, tap to play it" : "playing, tap to mute just this part"}${among.length > 1 ? " in every loop" : ""}`);
      chip.addEventListener("click", () => {
        for (const ring of having) for (const act of silence(ring.play, target, !off)) acts.apply(act);
        stems.dataset.look = "";
        fxStems.dataset.look = "";
        showAll();
      });
      into.append(chip);
    }
  };

  // ---- Trigs ----
  /** The mark chosen in Trigs. */
  let trigMark: number | undefined;
  const conditionName = (c: Condition) => CONDITIONS.find((x) => x.condition === c)!.name;
  /** Trigs for `ring`: its starts as dots to touch, with its playhead; the chosen one's conditions as chips. */
  const showTrigs = (ring: Ring) => {
    const { loop, conditions } = ring.play;
    const starts = loop.acts.filter((act) => act.down && act.mark !== undefined);
    const marks = [...new Set(starts.map((act) => act.mark!))];
    if (trigMark === undefined || !marks.includes(trigMark)) trigMark = marks[0];
    trigsBack.textContent = `‹ Loop ${ring.n}`;
    trigsBack.setAttribute("aria-label", `Back to the loops`);
    trigsPass.textContent = `pass ${(ring.play.count % 4) + 1} of 4`;
    let svg = `<circle cx="32" cy="32" r="${R}" stroke="#2e3250" stroke-width="2" fill="#12131c"/>`;
    const seen = new Set<number>();
    for (const act of starts) {
      const mark = act.mark!;
      const [x, y] = point(act.at / loop.length, R);
      const colour = "entity" in act.target ? SHAPE_COLOURS[wordOf(act.target.input)?.shape ?? "moment"] : SOURCE_COLOUR;
      const condition = conditions.get(mark) ?? "always";
      const chosenHere = mark === trigMark;
      svg += `<g data-mark="${mark}" class="trig${chosenHere ? " chosen" : ""}">`;
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="7" fill="transparent"/>`;
      if (chosenHere) svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5.5" fill="none" stroke="#fff" stroke-width="1"/>`;
      svg += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.4" fill="${condition === "always" ? colour : "#12131c"}" stroke="${colour}" stroke-width="1.4"${condition === "always" ? "" : ` stroke-dasharray="1.6 1"`}/>`;
      if (condition !== "always" && !seen.has(mark)) {
        const [lx, ly] = point(act.at / loop.length, R - 13);
        svg += `<text x="${lx.toFixed(2)}" y="${(ly + 1.2).toFixed(2)}" font-size="3.4" fill="#c8ccff" text-anchor="middle">${conditionName(condition)}</text>`;
      }
      seen.add(mark);
      svg += `</g>`;
    }
    // The playhead, a hand from the middle.
    const [hx, hy] = point(ring.play.position / loop.length, R - 4);
    svg += `<line x1="32" y1="32" x2="${hx.toFixed(2)}" y2="${hy.toFixed(2)}" stroke="#ffffff55" stroke-width="1" pointer-events="none"/>`;
    trigsRing.innerHTML = svg;
    const chosenCondition = trigMark === undefined ? undefined : (conditions.get(trigMark) ?? "always");
    trigsSay.textContent = trigMark === undefined ? "No marks to set." : "Touch a mark, then when it plays:";
    if (trigsChips.dataset.look !== `${ring.n} ${trigMark} ${chosenCondition}`) {
      trigsChips.dataset.look = `${ring.n} ${trigMark} ${chosenCondition}`;
      trigsChips.replaceChildren(
        ...CONDITIONS.map(({ condition, name }) => {
          const chip = el("button", "trig-chip", name);
          chip.disabled = trigMark === undefined;
          chip.setAttribute("aria-pressed", String(condition === chosenCondition));
          chip.addEventListener("click", () => {
            if (trigMark === undefined) return;
            if (condition === "always") ring.play.conditions.delete(trigMark);
            else ring.play.conditions.set(trigMark, condition);
            showTrigs(ring);
          });
          return chip;
        }),
      );
    }
  };
  // The mark is chosen as the finger comes down: the ring redraws each frame, under it.
  trigsRing.addEventListener("pointerdown", (event) => {
    const mark = (event.target as Element).closest?.("[data-mark]")?.getAttribute("data-mark");
    if (mark == null || chosen === undefined) return;
    trigMark = Number(mark);
    showTrigs(chosen);
  });
  trigsLink.addEventListener("click", () => {
    trigsOpen = true;
    setTab("loops");
  });
  trigsBack.addEventListener("click", () => {
    trigsOpen = false;
    setTab("loops");
  });

  // ---- Rehearsal: the phrase lifted as a ghost, heard before it is kept ----
  interface Rehearsal {
    ring: Ring;
    phrase: Phrase;
    /** Where it starts and ends, in beats on the shared clock: the lane's handles. */
    start: number;
    end: number;
    /** Halved or doubled since: what its loop is resized by. */
    factor: number;
  }
  let rehearsal: Rehearsal | undefined;
  /** A swipe begun on the ribbon, not yet up far enough to lift. */
  let swipe: { id: number; y: number } | undefined;
  const isGhost = (ring: Ring) => rehearsal?.ring === ring;
  /** The ghost's loop as its handles and pinches say. None: no start between the handles. */
  const ghostLoop = (r: Rehearsal) => {
    const base = loopOf(r.phrase, r.start, r.end, alignNow());
    return base === undefined || r.factor === 1 ? base : (resize(base, r.factor) ?? base);
  };
  /**
   * The first loop sets the tempo (as Ableton's Capture does): with nothing
   * else looping and the grid on, the beat follows the phrase's own pulse, so
   * its length lands on whole beats, with no gap at the end and no overlap.
   * What was heard is re-timed to the new beat; the clock keeps its place.
   */
  const followTempo = (at: number): number => {
    if (!aligned || rings.length > 0) return at;
    const phrase = phraseOf(listening, at);
    const pulse = phrase === undefined ? undefined : pulseOf(phrase);
    if (phrase === undefined || pulse === undefined) return at;
    const old = hooks.period();
    const found = periodFor(pulse, old);
    // Close enough: the tempo stays, but the beat still moves onto the phrase.
    const next = Math.abs(found / old - 1) < 0.02 ? old : found;
    // Nothing else plays to stay in step with: the beat may also move, so the phrase begins on one.
    const shift = ontoBeat(at - (at - phrase.from) / (next / old));
    retime(listening, at, next / old, shift);
    for (const t of touches) t.at = at - (at - t.at) / (next / old) + shift;
    beats = at + shift;
    wallAt = seconds();
    if (next !== old) hooks.setPeriod(next);
    return at + shift;
  };
  const startRehearsal = (asked: number, where?: { x: number; y: number }): Ring | undefined => {
    const at = followTempo(asked);
    const phrase = phraseOf(listening, at);
    const loop = phrase === undefined ? undefined : loopOf(phrase, phrase.from, phrase.end, alignNow());
    if (phrase === undefined || loop === undefined) return undefined;
    if (rehearsal !== undefined) throwGhost();
    // Taken: the ribbon starts again from here.
    listening.acts.length = 0;
    // A loop's owner, so nothing listens to it as the person's, and it is heard as any loop is.
    const { ring, rim } = makeOrb(play(loop, 0, at));
    ring.element.classList.add("ghost");
    rehearsal = { ring, phrase, start: phrase.from, end: phrase.end, factor: 1 };
    measure();
    const spot = where ?? playedAt(phrase.from) ?? { x: area.w / 2, y: area.h / 2 };
    moveTo(ring, spot.x / area.w, spot.y / area.h);
    layer.append(ring.element);
    orbGestures(ring, rim);
    laneLook = "";
    showAll();
    return ring;
  };
  /** End the rehearsal: what the ghost holds is let go, and it leaves the scene. */
  const endRehearsal = () => {
    const r = rehearsal;
    if (r === undefined) return undefined;
    rehearsal = undefined;
    for (const act of letGo(r.ring.play)) acts.apply(act);
    r.ring.element.remove();
    if (touch?.ring === r.ring) touch = undefined;
    showAll();
    return r;
  };
  /** Keep the ghost: an orb where it is (or `at`, in the layer's pixels), playing on in step. */
  const keepGhost = (at?: { x: number; y: number }) => {
    const r = endRehearsal();
    if (r === undefined) return;
    addRing(play(r.ring.play.loop, ++count, now()), at ?? { x: r.ring.x * area.w, y: r.ring.y * area.h });
  };
  /** Throw the ghost away: nothing is kept. */
  const throwGhost = () => {
    const r = endRehearsal();
    r?.ring.element.remove();
  };
  const resizeGhost = (factor: number): Undo | undefined => {
    const r = rehearsal;
    if (r === undefined) return undefined;
    const was = r.factor;
    r.factor = was * factor;
    const loop = ghostLoop(r);
    if (loop === undefined || (r.factor !== 1 && resize(loopOf(r.phrase, r.start, r.end, alignNow())!, r.factor) === undefined)) {
      r.factor = was;
      return undefined;
    }
    reshapeRing(r.ring, loop);
    return () => {
      if (rehearsal !== r) return;
      r.factor = was;
      const back = ghostLoop(r);
      if (back !== undefined) reshapeRing(r.ring, back);
    };
  };
  /** A tap on the ghost: say what it wants. */
  const nudgeSay = () => {
    laneSay.classList.remove("nudge");
    void laneSay.offsetWidth;
    laneSay.classList.add("nudge");
  };
  // The ribbon: swiped up, the phrase lifts; Enter lifts it to where it was played.
  ribbonBox.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || rehearsal !== undefined) return;
    event.preventDefault();
    swipe = { id: event.pointerId, y: local(event).y };
  });
  window.addEventListener("pointerup", (event) => {
    if (swipe?.id !== event.pointerId) return;
    swipe = undefined;
    // A tap: a swipe was wanted.
    ribbonBox.classList.remove("nudge");
    void ribbonBox.offsetWidth;
    ribbonBox.classList.add("nudge");
  }, { capture: true });
  ribbonBox.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    startRehearsal(now())?.element.focus();
  });
  // The lane's handles: where the loop starts and ends, a quarter beat at a time.
  const handleDrag = (handle: HTMLButtonElement, which: "start" | "end") => {
    const setTo = (t: number) => {
      const r = rehearsal;
      if (r === undefined) return;
      const was = r[which];
      const snapped = r.phrase.from + Math.round((t - r.phrase.from) * 4) / 4;
      r[which] = which === "start" ? Math.min(Math.max(snapped, r.phrase.from), r.end - 0.25) : Math.max(snapped, r.start + 0.25);
      if (r[which] === was) return;
      const loop = ghostLoop(r);
      if (loop === undefined) {
        r[which] = was;
        return;
      }
      reshapeRing(r.ring, loop);
      laneLook = "";
      showAll();
    };
    const timeAt = (event: PointerEvent) => {
      const box = laneTrack.getBoundingClientRect();
      return laneFrom + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * laneSpan;
    };
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (handle.hasPointerCapture(event.pointerId)) setTo(timeAt(event));
    });
    handle.addEventListener("keydown", (event) => {
      const r = rehearsal;
      if (r === undefined || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      setTo(r[which] + (event.key === "ArrowLeft" ? -0.25 : 0.25));
    });
  };
  handleDrag(startHandle, "start");
  handleDrag(endHandle, "end");
  laneHalve.addEventListener("click", () => {
    resizeGhost(0.5);
    showAll();
  });
  laneDouble.addEventListener("click", () => {
    resizeGhost(2);
    showAll();
  });
  laneGrid.addEventListener("click", () => {
    aligned = !aligned;
    const r = rehearsal;
    const loop = r === undefined ? undefined : ghostLoop(r);
    if (r !== undefined && loop !== undefined) reshapeRing(r.ring, loop);
    laneLook = "";
    showAll();
  });
  /** What the lane shows: from where, over how many beats. */
  let laneFrom = 0;
  let laneSpan = 4;
  let laneLook = "";
  const showLane = () => {
    const r = rehearsal;
    lane.hidden = r === undefined;
    ribbonBox.hidden = r !== undefined;
    if (r === undefined) return;
    const { phrase } = r;
    const kept = phrase.end - phrase.from;
    laneFrom = phrase.from;
    laneSpan = Math.min(16, Math.max(2, kept * 1.5, kept + 2, r.end - phrase.from + 1));
    const pct = (t: number) => `${(((t - laneFrom) / laneSpan) * 100).toFixed(2)}%`;
    const loop = r.ring.play.loop;
    const look = `${r.start} ${r.end} ${r.factor} ${loop.length} ${aligned} ${laneSpan}`;
    if (look !== laneLook) {
      laneLook = look;
      laneMarks.replaceChildren();
      phrase.acts.forEach(({ act, at }, i) => {
        if (!act.down) return;
        const mark = el("span", "lane-mark");
        const colour = "entity" in act.target ? SHAPE_COLOURS[wordOf(act.target.input)?.shape ?? "moment"] : SOURCE_COLOUR;
        mark.style.left = pct(at);
        mark.style.background = colour;
        // A hold: as long as it was held.
        const target = act.target;
        if ("entity" in target && (wordOf(target.input)?.shape ?? "moment") === "span") {
          const stop = phrase.acts.slice(i + 1).find((it) => !it.act.down && it.act.owner === act.owner && "entity" in it.act.target && it.act.target.entity === target.entity && it.act.target.input === target.input);
          if (stop !== undefined) mark.style.width = `calc(${pct(stop.at)} - ${pct(at)})`;
        }
        mark.classList.toggle("out", at < r.start || at > r.end);
        laneMarks.append(mark);
      });
      outBefore.style.left = "0";
      outBefore.style.width = pct(r.start);
      outAfter.style.left = pct(r.end);
      outAfter.style.right = "0";
      startHandle.style.left = pct(r.start);
      endHandle.style.left = pct(r.end);
      laneTitle.textContent = `Rehearsing · ${beatsText(loop.length)}♩`;
      laneLength.textContent = `${beatsText(loop.length)}♩`;
      laneHalve.disabled = resize(loop, 0.5) === undefined;
      laneDouble.disabled = resize(loop, 2) === undefined;
      laneGrid.textContent = aligned ? "grid auto" : "grid off";
      laneGrid.classList.toggle("on", aligned);
    }
    // The playhead: where the ghost is, from its first start.
    const first = phrase.acts.find((it) => it.act.down && it.at >= r.start)?.at ?? r.start;
    laneHead.style.left = pct(Math.min(laneFrom + laneSpan, first + r.ring.play.position));
  };

  // ---- Effects (web/sources/fx.ts): they hear every act, the person's and
  // the loops', and give theirs back on the shared clock. ----
  const fx = createFx();
  acts.listen((act) => hear(fx, act, now()));
  acts.gate((act) => passes(fx, act));
  /** Rings rolling, with the loop each rolled from, to slip back to. */
  const rolled = new Map<Ring, Loop>();
  const rollOn = () => {
    for (const act of setRoll(fx, ROLL)) acts.apply(act);
    for (const ring of targets()) {
      if (rolled.has(ring)) continue;
      rolled.set(ring, ring.play.loop);
      reshapeRing(ring, rollOf(ring.play, ROLL, now()));
    }
    showAll();
  };
  const rollOff = () => {
    for (const act of setRoll(fx, undefined)) acts.apply(act);
    for (const [ring, loop] of rolled) if (alive(ring)) reshapeRing(ring, loop);
    rolled.clear();
    showAll();
  };
  momentary(rollFx, () => {
    if (fx.roll === undefined) {
      rollOn();
      return rollOff;
    }
    rollOff();
    return rollOn;
  });
  momentary(echoFx, () => {
    const was = fx.echo;
    fx.echo = !was;
    showAll();
    return () => {
      fx.echo = was;
      showAll();
    };
  });
  /** A fill held: marks whose trig is "fill" play. Loops made meanwhile join it. */
  let filling = false;
  const setFill = (on: boolean) => {
    filling = on;
    for (const ring of rings) ring.play.fill = on;
    showAll();
  };
  momentary(fillFx, () => {
    const was = filling;
    setFill(!was);
    return () => setFill(was);
  });
  /** Do `change` to each loop the effects act on; the undo puts each back as it was. */
  const eachLoop = (change: (ring: Ring) => Undo | undefined): Undo | undefined => {
    const undos = targets().map(change).filter((undo): undo is Undo => undo !== undefined);
    showAll();
    if (undos.length === 0) return undefined;
    return () => {
      for (const undo of undos) undo();
      showAll();
    };
  };
  momentary(halveFx, () => eachLoop((ring) => resizeRing(ring, 0.5)));
  momentary(doubleFx, () => eachLoop((ring) => resizeRing(ring, 2)));
  momentary(fadeFx, () => {
    const next = nextFade(targets()[0]);
    return eachLoop((ring) => fadeRing(ring, next));
  });
  momentary(muteFx, () => {
    const muting = targets().some((ring) => !ring.play.muted);
    return eachLoop((ring) => {
      const was = ring.play.muted;
      if (was === muting) return undefined;
      setMuted(ring, muting);
      return () => alive(ring) && setMuted(ring, was);
    });
  });

  // ---- XY (Kaoss-style): the tab is the pad, for the loops the effects act
  // on. Across sets the speed in steps from half to double; up sets how fast
  // they fade. Lifting puts each back as it was, in step with the clock;
  // 🔒 Keep leaves them where the finger left them. ----
  const XY_FADE = 0.3;
  let xyKeep = false;
  /** Each loop as it was before the finger came down, to put back on lifting. */
  let xyBefore: Map<Ring, { decay: number; pass: number; rate: number }> | undefined;
  let xyPointer: number | undefined;
  /** Kept: each loop as it was before the pad first moved it, to put back when no longer kept. */
  const xyKept = new Map<Ring, { decay: number; pass: number; rate: number }>();
  const xyShow = () => {
    const first = targets()[0];
    xyReadout.textContent = first === undefined ? "Record a loop: the pad plays with it" : `speed ×${+first.play.rate.toFixed(2)} · fade ${Math.round(first.play.decay * 100)}%`;
  };
  const xyAt = (event: PointerEvent) => {
    const box = xy.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    xyPuck.hidden = false;
    xyPuck.style.left = `${x * 100}%`;
    xyPuck.style.top = `${y * 100}%`;
    const rate = rateAt(x);
    // The bottom fifth is steady: no fade.
    const decay = Math.max(0, (0.8 - y) / 0.8) * XY_FADE;
    for (const ring of xyBefore?.keys() ?? []) {
      if (!alive(ring)) continue;
      ring.play.rate = rate;
      if (Math.abs(ring.play.decay - decay) > 0.005) setDecay(ring.play, decay);
    }
    xyShow();
  };
  xy.addEventListener("pointerdown", (event) => {
    if (xyPointer !== undefined || event.button !== 0) return;
    xyPointer = event.pointerId;
    xy.setPointerCapture(event.pointerId);
    xyBefore = new Map(targets().map((ring) => [ring, { decay: ring.play.decay, pass: ring.play.pass, rate: ring.play.rate }]));
    xyAt(event);
  });
  xy.addEventListener("pointermove", (event) => {
    if (event.pointerId === xyPointer) xyAt(event);
  });
  const xyLift = (event: PointerEvent) => {
    if (event.pointerId !== xyPointer) return;
    xyPointer = undefined;
    xyPuck.hidden = true;
    if (xyKeep && xyBefore !== undefined) for (const [ring, was] of xyBefore) if (!xyKept.has(ring)) xyKept.set(ring, was);
    if (!xyKeep && xyBefore !== undefined) {
      for (const [ring, was] of xyBefore) {
        if (!alive(ring)) continue;
        ring.play.decay = was.decay;
        ring.play.pass = was.pass;
        ring.play.rate = was.rate;
        // Back in step: where the shared clock says it would be.
        if (was.rate === 1) reshapeRing(ring, ring.play.loop);
      }
    }
    xyBefore = undefined;
    xyShow();
    showAll();
  };
  xy.addEventListener("pointerup", xyLift);
  xy.addEventListener("pointercancel", xyLift);
  keep.addEventListener("click", () => {
    xyKeep = !xyKeep;
    keep.setAttribute("aria-pressed", String(xyKeep));
    // No longer kept: each loop as it was before the pad moved it, in step again.
    if (!xyKeep) {
      for (const [ring, was] of xyKept) {
        if (!alive(ring)) continue;
        ring.play.decay = was.decay;
        ring.play.pass = was.pass;
        ring.play.rate = was.rate;
        reshapeRing(ring, ring.play.loop);
      }
      xyKept.clear();
    }
    showAll();
  });

  // ---- Slices: each sound with beats as its waveform, cut at its beats;
  // each piece a pad, playing to the next beat (web/sources/slices.ts). ----
  const showSlices = () => {
    if (sheet.hidden || tab !== "slices") return;
    const sounds = hooks.sliceable?.() ?? [];
    const look = sounds.map((sound) => `${sound.id}:${sound.name}:${sound.peaks.length}:${sound.slices.map((x) => x.start.toFixed(3)).join(",")}`).join("|");
    if (slicesPanel.dataset.look === look) return;
    slicesPanel.dataset.look = look;
    slicesPanel.replaceChildren();
    if (sounds.length === 0) {
      slicesPanel.append(el("p", "mix-empty", "No sound has beats yet. Mark beats on a sound in Edit, and each becomes a slice."));
      return;
    }
    for (const sound of sounds) {
      const group = el("div", "slice-sound");
      group.append(el("p", "slice-name", sound.name));
      const wave = el("div", "slice-wave");
      // The part the slices span, drawn as its waveform.
      const from = sound.slices[0]!.start;
      const to = sound.slices.at(-1)!.end;
      const span = Math.max(to - from, 1e-6);
      const bars = 60;
      let path = "";
      for (let i = 0; i < bars; i++) {
        const a = Math.floor(((from + (i / bars) * span) / sound.length) * sound.peaks.length);
        const b = Math.max(a + 1, Math.floor(((from + ((i + 1) / bars) * span) / sound.length) * sound.peaks.length));
        let top = 0;
        for (let k = a; k < b; k++) top = Math.max(top, sound.peaks[k] ?? 0);
        const h = Math.max(1, top * 40);
        path += `M${i * 5 + 2.5} ${46 - h}V${46 + h}`;
      }
      wave.innerHTML = `<svg viewBox="0 0 300 92" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" stroke="#ffd35a66" stroke-width="3"/></svg>`;
      sound.slices.forEach((slice, n) => {
        const pad = el("button", "slice-pad");
        pad.style.left = `${((slice.start - from) / span) * 100}%`;
        pad.style.width = `${((slice.end - slice.start) / span) * 100}%`;
        pad.textContent = String(n + 1);
        pad.setAttribute("aria-label", `${sound.name}, slice ${n + 1}: from ${slice.start.toFixed(2)} to ${slice.end.toFixed(2)} seconds`);
        const fire = () => {
          acts.apply({ target: { source: `sound:${sound.id}#${n}` }, down: true, owner: "pad" });
          pad.classList.add("lit");
          window.setTimeout(() => pad.classList.remove("lit"), Math.max(150, (slice.end - slice.start) * 1000));
        };
        // Played as the finger comes down, as a pad is; a key's click has no press.
        pad.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          fire();
        });
        pad.addEventListener("click", (event) => {
          if (event.detail === 0) fire();
        });
        wave.append(pad);
      });
      group.append(wave);
      slicesPanel.append(group);
    }
    slicesPanel.append(el("p", "mix-hint", "Each beat you marked starts a slice. Tap one to play it to the next beat."));
  };

  // ---- Drawing ----
  let drawn = "";
  /** The ribbon: what was heard over the last RIBBON beats, now at the right; the phrase Keep would take brighter. */
  const showRibbon = () => {
    const at = now();
    forget(listening, at);
    const from = phraseStart(listening, at);
    const look = `${Math.round(at * 40)} ${listening.acts.length} ${from}`;
    if (look === drawn) return;
    drawn = look;
    const xOf = (t: number) => Math.max(0, 160 - ((at - t) / RIBBON) * 160);
    let svg = "";
    listening.acts.forEach(({ act, at: t }, i) => {
      if (!act.down || at - t > RIBBON) return;
      const bright = from !== undefined && t >= from - 1e-9;
      const opacity = (bright ? 1 : 0.3) * (1 - ((at - t) / RIBBON) * 0.5);
      if (!("entity" in act.target)) {
        svg += `<rect x="${(xOf(t) - 1.6).toFixed(2)}" y="8" width="3.2" height="8" rx="1.6" fill="${SOURCE_COLOUR}" opacity="${opacity.toFixed(2)}"/>`;
        return;
      }
      const target = act.target;
      const shape = wordOf(target.input)?.shape ?? "moment";
      const colour = SHAPE_COLOURS[shape];
      if (shape === "span") {
        // A hold: from its start to its stop, or to now while still down.
        const stop = listening.acts.slice(i + 1).find((it) => !it.act.down && it.act.owner === act.owner && "entity" in it.act.target && it.act.target.entity === target.entity && it.act.target.input === target.input);
        const x1 = xOf(t);
        const x2 = xOf(stop?.at ?? at);
        if (x2 - x1 > 1.2) {
          svg += `<rect x="${x1.toFixed(2)}" y="7" width="${(x2 - x1).toFixed(2)}" height="10" rx="2" fill="${colour}" opacity="${opacity.toFixed(2)}"/>`;
          return;
        }
      }
      svg += `<rect x="${(xOf(t) - 0.8).toFixed(2)}" y="5" width="1.6" height="14" rx="0.8" fill="${colour}" opacity="${opacity.toFixed(2)}"/>`;
    });
    ribbon.innerHTML = svg;
    const any = canKeep(listening, at);
    ribbonBox.classList.toggle("ready", any);
    ribbonBox.setAttribute("aria-label", any ? "What you just played: swipe up (or press Enter) to rehearse it as a loop" : "What you just played: play something, then swipe up here to loop it");
    ribbonHint.hidden = any || rings.length > 0;
  };
  const show = () => {
    if (!container.hidden) showRibbon();
    showLane();
    const { w, h } = measure();
    for (const ring of rehearsal === undefined ? rings : [...rings, rehearsal.ring]) {
      const { position, loop, muted, decay } = ring.play;
      ring.element.classList.toggle("muted", muted);
      ring.card.classList.toggle("muted", muted);
      // A fading loop fades on screen as it does in the scene.
      const level = levelOf(ring.play);
      ring.element.style.setProperty("--level", level.toFixed(3));
      ring.element.classList.toggle("fading", decay > 0);
      ring.element.setAttribute("aria-label", `Loop ${ring.n}, ${+loop.length.toFixed(3)} beats, at ${Math.round(ring.play.gain * 100)}%${muted ? ", muted" : ""}${decay > 0 ? `, fading, at ${Math.round(level * 100)}%` : ""}: tap its rim to ${muted ? "unmute" : "mute"}, drag to place it (quieter towards the edge), pinch to halve or double, flick away to echo it out, hold for Mix`);
      // Where it sits, how big, and how loud it looks.
      const size = orbSize(ring);
      const place = `${(ring.x * w - size / 2).toFixed(1)}px,${(ring.y * h - size / 2).toFixed(1)}px,${size}`;
      if (ring.element.dataset.place !== place) {
        ring.element.dataset.place = place;
        ring.element.style.setProperty("--x", `${(ring.x * w - size / 2).toFixed(1)}px`);
        ring.element.style.setProperty("--y", `${(ring.y * h - size / 2).toFixed(1)}px`);
        ring.element.style.setProperty("--size", `${size}px`);
      }
      ring.element.style.setProperty("--gain", ring.play.gain.toFixed(3));
      const f = position / loop.length;
      const [x, y] = point(f, R);
      ring.head.setAttribute("cx", x.toFixed(2));
      ring.head.setAttribute("cy", y.toFixed(2));
      ring.trail.setAttribute("d", f > 0.01 ? arc(Math.max(0, f - 0.15), f, R) : "");
      if (isGhost(ring)) {
        ring.element.setAttribute("aria-label", `Rehearsing a ${+loop.length.toFixed(3)}-beat loop, not kept yet: flick it up into the scene (or press Enter) to keep it, drag it back down (or press Escape) to throw it away, pinch to halve or double`);
        continue;
      }
      if (sheet.hidden) continue;
      ring.cardHead.setAttribute("cx", x.toFixed(2));
      ring.cardHead.setAttribute("cy", y.toFixed(2));
      const what = stemsOf(loop).map((t) => stemLabel(t).text.slice(2)).join(", ");
      const state = ring.echoing ? "echoing out" : [decay > 0 ? `fading ${fadeOf(ring).name}` : "", ring.play.rate !== 1 ? `speed ×${+ring.play.rate.toFixed(2)}` : ""].filter(Boolean).join(" · ");
      const info = `Loop ${ring.n} · ${beatsText(loop.length)}♩|${what}${state ? ` · ${state}` : ""}`;
      if (ring.cardInfo.dataset.info !== info) {
        ring.cardInfo.dataset.info = info;
        const [top, under] = info.split("|");
        ring.cardInfo.innerHTML = "";
        ring.cardInfo.append(top!, el("small", "", under));
      }
      const mute = muted ? "🔇" : "🔊";
      if (ring.cardMute.textContent !== mute) ring.cardMute.textContent = mute;
      ring.cardMute.setAttribute("aria-label", muted ? `Loop ${ring.n} is muted: tap to play it` : `Mute loop ${ring.n}`);
      ring.cardMute.setAttribute("aria-pressed", String(muted));
      ring.card.setAttribute("aria-label", `Loop ${ring.n}: ${chosen === ring ? "chosen, the effects act on it alone; tap to let it go" : "tap to choose it"}`);
    }
    if (!sheet.hidden && trigsOpen && chosen !== undefined && trigsPanel.dataset.at !== `${chosen.play.count} ${Math.floor((chosen.play.position / chosen.play.loop.length) * 48)}`) {
      trigsPanel.dataset.at = `${chosen.play.count} ${Math.floor((chosen.play.position / chosen.play.loop.length) * 48)}`;
      showTrigs(chosen);
    }
  };
  /** Mix's controls as things are: what is on, what there is to act on. */
  let mixDrawn = "";
  const showMix = () => {
    const effectsOn = fx.roll !== undefined || fx.echo || filling || xyKept.size > 0;
    mixButton.classList.toggle("on", effectsOn);
    mixButton.setAttribute("aria-label", `Mix: the loops and the effects${effectsOn ? " (an effect is on)" : ""}`);
    if (sheet.hidden) return;
    const tapping = taps.length > 0 && seconds() - taps.at(-1)! <= TAP_RESET;
    const tempoNow = Math.round(bpm(hooks.period()));
    const among = targets();
    const first = among[0];
    const look = [tempoNow, tapping, aligned, fx.roll, fx.echo, filling, xyKeep, rings.length, chosen?.n, fadeOf(chosen).name, fadeOf(first).name, among.every((r) => r.play.muted), among.map((r) => `${r.play.loop.length}:${rolled.get(r)?.length}`).join()].join(" ");
    showStems(fxStems, playing());
    if (chosen !== undefined) showStems(stems, [chosen]);
    showSlices();
    if (tab === "xy" && xyPointer === undefined) xyShow();
    noLoops.hidden = rings.length > 0;
    if (look === mixDrawn) return;
    mixDrawn = look;
    tempo.textContent = tapping ? "tap…" : `${tempoNow} BPM`;
    tempo.classList.toggle("tapping", tapping);
    tempo.setAttribute("aria-label", `Tempo ${tempoNow} beats a minute: tap three times or more to set it`);
    grid.textContent = aligned ? "grid auto" : "grid off";
    grid.classList.toggle("on", aligned);
    grid.setAttribute("aria-label", aligned ? "Loops land on the grid that fits each beat: eighths, sixteenths or triplets. Tap to turn off" : "Loops keep your timing: tap to land them on a grid");
    rollFx.setAttribute("aria-pressed", String(fx.roll !== undefined));
    echoFx.setAttribute("aria-pressed", String(fx.echo));
    fillFx.setAttribute("aria-pressed", String(filling));
    // The chosen loop's tools.
    if (chosen !== undefined) {
      const from = rolled.get(chosen) ?? chosen.play.loop;
      halve.disabled = resize(from, 0.5) === undefined;
      double.disabled = resize(from, 2) === undefined;
      const current = fadeOf(chosen);
      fade.textContent = `Fade ${current.name}`;
      fade.setAttribute("aria-label", `Fade ${current.name}: tap for ${FADES[(FADES.indexOf(current) + 1) % FADES.length]!.name}. A fading loop is weaker each pass and ends by itself. Hold for only while held`);
    }
    // What acts on the chosen loop, or on every loop.
    everyLabel.textContent = chosen === undefined ? "Every loop" : `Loop ${chosen.n} (chosen in Loops)`;
    const none = among.length === 0;
    halveFx.disabled = none || among.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 0.5) === undefined);
    doubleFx.disabled = none || among.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 2) === undefined);
    fadeFx.disabled = none;
    muteFx.disabled = none;
    fadeFx.textContent = `Fade ${fadeOf(first).name}`;
    muteFx.textContent = !none && among.every((ring) => ring.play.muted) ? "Unmute" : "Mute";
    const what = chosen === undefined ? "every loop" : `loop ${chosen.n}`;
    halveFx.setAttribute("aria-label", `Halve ${what}. Tap to keep, hold for only while held`);
    doubleFx.setAttribute("aria-label", `Double ${what}. Tap to keep, hold for only while held`);
    fadeFx.setAttribute("aria-label", `Fade ${what}: off, slow, fast. Tap to keep, hold for only while held`);
    muteFx.setAttribute("aria-label", `Mute ${what}. Tap to keep, hold for only while held`);
  };
  const showAll = () => {
    show();
    showMix();
  };
  setTab("loops");
  showAll();

  return {
    step(dt) {
      const d = dt / hooks.period();
      beats += d;
      for (const ring of [...rings]) {
        for (const act of advance(ring.play, d)) acts.apply(act);
        // Faded out by its decay: it ends by itself.
        if (ring.play.faded) removeRing(ring);
      }
      if (rehearsal !== undefined) for (const act of advance(rehearsal.ring.play, d)) acts.apply(act);
      for (const act of due(fx, beats)) acts.apply(act);
      for (const ring of [...rings]) if (ring.echoing && !pending(fx, ring.play.owner)) removeRing(ring);
    },
    update() {
      // Steps have caught up with this frame: the clock is read from here.
      wallAt = seconds();
      showAll();
    },
    // Heard lately counts: the ribbon moves on, and the clock must run under what Keep may take. A muted loop keeps its time, so it counts too.
    active: () => rings.length > 0 || busy(fx) || heardLately() || rehearsal !== undefined,
    // Leaving Play: a rehearsal is thrown away, as nothing was kept.
    leave() {
      throwGhost();
      closeMix();
      showAll();
    },
  };
}
