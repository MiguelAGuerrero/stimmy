// The looper: the performance pad in Play, loops of what the person does
// played back over and over, and the effects on them and on what is played
// now (docs/loops-plan.md, "The performance pad"; mockup
// docs/mockups/perform-pad-review.html; Mix after docs/mockups/mix.html).
//
// The pad sits under the scene, the scene live above it. Three rules:
//   a zone       one for each thing the scene can be played with: each shape
//                (a group of copies, such as tiles ×61, is one) and each
//                sound. A finger on it plays it: a short press a tap, a long
//                one a hold, as on the scene itself
//   a modifier   held, it acts on the zones played meanwhile; tapped, it
//                stays on until tapped again (latched)
//                  ● Loop  what is played is caught; let go, each zone played
//                          loops on its own, fitted to the beat. The first
//                          loop sets the tempo from its own pulse
//                  Roll    what is played and those zones' loops repeat
//                          every quarter beat
//                  Echo    what is played and those zones' loops echo
//                with no zone played, Roll and Echo act on everything
//   a ring       a looping zone's loop, its playhead going round. Dragged
//                across, it plays slower or faster (½ to ×2); up and down,
//                stronger or softer; down off its zone, it echoes out, with
//                Undo in the zone. Tapped, it is muted or played again. Held
//                still, it opens the loop editor (./loop-editor.ts). Its
//                ⋯ opens Mix on it
//   ⋯            at the end of the modifiers: Mix, on every loop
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
// between steps. With the grid on, every hit a loop records lands on the
// nearest line of the grid its beat chose (eighths, sixteenths or triplets,
// the plainest that fits), however far off it was played, and its length on
// whole bars (a loop of 1 or 2 beats repeats to fill one); a live tap is
// never held back.
// Loops are live only.

import { soundSource, type Acts, type Target } from "../acts.ts";
import { advance, CONDITIONS, RATES, rateAt, lastActs, type Condition, letGo, levelOf, marksOf, play, reshape, resize, rollOf, setDecay, silence, stemsOf, targetKey, type Loop, type LoopPlay, type TimedAct } from "../sources/loop.ts";
import { catchAct, caught, ontoBar, periodFor, pulseOf, retime, startCatch, type Catch } from "../sources/catch.ts";
import { momentary, type Undo } from "./momentary.ts";
import { createLoopEditor, LONG_PRESS } from "./loop-editor.ts";
import { busy, createFx, dueTimed, echoOut, endRepeat, hear, passes, pending, ROLL, setRoll } from "../sources/fx.ts";
import { alignAdaptive, BEATS_PER_BAR, bpm, tapTempo, TAP_RESET, toleranceAt } from "../sources/tempo.ts";
import { plainName, SHAPE_COLOURS, SHAPE_GLYPHS, wordOf } from "../vocabulary.ts";

/** Each grid's colour on a ring's beat dots: eighths plain, sixteenths and triplets told apart. */
const GRID_COLOURS: Readonly<Record<string, string>> = { "1/8": "#8a9aff", "1/16": "#6bdfb0", "1/3": "#ffc46b" };
/** Milliseconds a press on a zone lasts before it is a hold (web/ui/gestures.ts, HOLD_AFTER). */
const HOLD_FOR = 250;
/** Milliseconds a modifier is pressed for, at most, to latch it: longer, it lasts only while held. */
const LATCH_WITHIN = 350;
/** CSS pixels a ring moves before it is a drag, not a tap. */
const DRAG_FROM = 8;
/** CSS pixels across for one step of speed, and down for the whole of strength. */
const SPEED_STEP = 36;
const STRENGTH_SPAN = 140;
/** The softest a ring is dragged down to: below, it would be silent and look gone. */
const SOFTEST = 0.1;
/** CSS pixels below its zone a ring is dragged to let its loop go. */
const LET_GO_BELOW = 14;
/** Seconds Undo stays in a zone after its loop was let go. */
const UNDO_FOR = 6;
/** How fast a loop can fade: the share of strength each pass loses. Slow ends after about 28 passes, fast after about 8. */
const FADES = [
  { name: "off", decay: 0 },
  { name: "slow", decay: 0.1 },
  { name: "fast", decay: 0.3 },
] as const;
/** A length in beats, plainly: "4", "1.5", ".25". */
const beatsText = (beats: number) => (Number.isInteger(beats) ? String(beats) : beats < 1 ? `${+beats.toFixed(3)}`.replace(/^0/, "") : beats.toFixed(2).replace(/0$/, ""));
/** Sounds' marks on a ring are dots, in the sounds' colour. */
const SOURCE_COLOUR = "#ffd35a";
const SVG = "http://www.w3.org/2000/svg";
const R = 27;

/** A thing the pad plays: a shape (one entity, or a group's copies) or a sound. */
export type Thing =
  | { readonly key: string; readonly name: string; readonly entities: readonly string[] }
  | { readonly key: string; readonly name: string; readonly sound: string };

export interface LooperHooks {
  /** What the pad plays, in order: each shape the scene can be played with, and each sound. */
  readonly things: () => readonly Thing[];
  /** The inputs a tap and a hold give a shape (web/bindings.ts). */
  readonly touch: { readonly tap: string; readonly hold: string };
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
  /** A control put first in the modifiers' row: the loaded kit's chip (web/ui/kits.ts). */
  readonly lead?: HTMLElement;
  /** Controls put last in the modifiers' row: the way back to Edit (main.ts). */
  readonly trail?: readonly HTMLElement[];
  /** The pad folded or opened by its grip: the scene fills what it leaves. */
  readonly folded?: (folded: boolean) => void;
  /** Set it, from tap tempo. */
  readonly setPeriod: (period: number) => void;
}

export interface Looper {
  /**
   * Move every loop on by one engine step, doing its acts. `behind`: how long
   * before now this step's time was, for measuring how late generated acts land.
   */
  step(dt: number, behind?: number): void;
  /** How late the effects' acts were done, in milliseconds, over the last ones (docs/generators-research.md, §3.4). */
  lateness(): { readonly count: number; readonly average: number; readonly worst: number; readonly spread: number };
  /** Draw the pad and its rings again. Cheap: call every frame. */
  update(): void;
  /** Whether anything is playing or being caught, so the page does not rest. */
  active(): boolean;
  /** Play mode ended: what is caught is dropped, what is pressed let go, and Mix closes. */
  leave(): void;
  /** How many loops play (not echoing out). */
  loops(): number;
  /** Every loop stopped at once, what it held let go, and what is caught dropped: another kit was loaded (web/ui/kits.ts). */
  clear(): void;
}

const seconds = () => performance.now() / 1000;
/** How many of the effects' acts the lateness is measured over. */
const LATE_KEPT = 200;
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
  let count = 0;
  interface Ring {
    play: LoopPlay;
    /** The zone it loops: its key. */
    zone: string;
    /** As people call it: its zone's name. */
    name: string;
    /** Its picture in the zone. */
    svg: SVGSVGElement;
    head: SVGCircleElement;
    trail: SVGPathElement;
    /** Its card in Mix's Loops. */
    card: HTMLDivElement;
    cardSvg: SVGSVGElement;
    cardHead: SVGCircleElement;
    cardInfo: HTMLElement;
    cardMute: HTMLButtonElement;
    /** Its number: its owner's ("loop 2 "). */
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

  // ---- Play: the pad, its zones and its modifiers ----
  const zonesBox = el("div", "pad-zones");
  const emptyPad = el("p", "pad-empty", "Nothing to play yet: add a shape that hears a tap, or a sound, in Edit.");
  const mods = el("div", "pad-mods");
  /** While Roll or Echo is armed: what a tap on a zone does now. */
  const armHint = el("div", "pad-arm");
  armHint.hidden = true;
  armHint.setAttribute("role", "status");
  const armText = el("span", "pad-arm-text");
  const allButton = el("button", "pad-arm-all", "All");
  const doneButton = el("button", "pad-arm-done", "Done");
  armHint.append(armText, allButton, doneButton);
  const modButton = (name: string, text: string, small: string, label: string) => {
    const it = el("button", `pad-mod ${name}`);
    it.innerHTML = `<span>${text}</span><small>${small}</small>`;
    it.setAttribute("aria-label", label);
    it.setAttribute("aria-pressed", "false");
    mods.append(it);
    return it;
  };
  const loopMod = modButton("loop", "● Loop", "hold, play", "Loop: hold it and play zones; let go and each zone played loops on its own. Tap to keep catching until tapped again");
  const rollMod = modButton("roll", "Roll", "tap/hold", "Roll: tap it, then tap sounds to keep them rolling every quarter beat. Or hold it and play: what you play rolls, or with nothing played, everything");
  const echoMod = modButton("echo", "Echo", "tap/hold", "Echo: tap it, then tap sounds to keep them echoing. Or hold it and play: what you play echoes, or with nothing played, everything");
  const mixButton = el("button", "pad-mix", "⋯");
  mixButton.setAttribute("aria-label", "Mix: every loop, the tempo, the grid and the effects");
  mods.append(mixButton);
  container.classList.add("sheet");
  zonesBox.classList.add("sheet-scroll");
  if (hooks.lead !== undefined) mods.prepend(hooks.lead);
  if (hooks.trail !== undefined) mods.append(...hooks.trail);
  // The grip: the zones fold away and back, the row of modifiers staying, so the scene can fill the screen.
  const FOLD_KEY = "stimmy.padFolded";
  const grip = el("button", "pad-grip");
  grip.type = "button";
  const fold = (folded: boolean) => {
    container.classList.toggle("folded", folded);
    grip.setAttribute("aria-expanded", String(!folded));
    grip.setAttribute("aria-label", folded ? "Open the pad" : "Fold the pad away");
    grip.title = folded ? "Open the pad" : "Fold the pad away";
    try {
      localStorage.setItem(FOLD_KEY, folded ? "1" : "");
    } catch {
      // Private browsing: the fold is kept for this visit only.
    }
    hooks.folded?.(folded);
  };
  grip.addEventListener("click", () => fold(!container.classList.contains("folded")));
  let foldedBefore = false;
  try {
    foldedBefore = localStorage.getItem(FOLD_KEY) === "1";
  } catch {
    foldedBefore = false;
  }
  container.append(grip, emptyPad, armHint, zonesBox, mods);
  fold(foldedBefore);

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
  const noLoops = el("p", "mix-empty", "No loops yet. Hold ● Loop on the pad and play zones: let go, and each loops.");
  loopsPanel.append(noLoops, cards);
  /** The chosen loop's tools, under its card. */
  const tools = el("div", "loop-tools");
  const halve = el("button", "halve", "½");
  const double = el("button", "double", "×2");
  const fade = el("button", "fade");
  const echoOutButton = el("button", "echo-out", "Echo out");
  const remove = el("button", "remove", "✕");
  const editButton = el("button", "edit", "Edit");
  editButton.setAttribute("aria-label", "Edit: its hits on a grid, to move, stretch, quantize and set its length");
  halve.setAttribute("aria-label", "Halve: play its first half, twice as often. Hold for only while held");
  double.setAttribute("aria-label", "Double: play twice as much, half as often. Hold for only while held");
  echoOutButton.setAttribute("aria-label", "Echo out: stop it softly, its last beat echoing a beat apart, weaker each time, until it is gone");
  remove.setAttribute("aria-label", "Remove this loop");
  const toolRow = el("div", "tool-row");
  toolRow.append(editButton, halve, double, fade, echoOutButton, remove);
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
  closeButton.addEventListener("click", closeMix);

  // ---- The loop editor: a sheet of its own, as Mix is ----
  const editor = createLoopEditor({
    rows: () => playing().map((ring) => ({ id: ring.n, name: ring.name, play: ring.play, locked: rolled.has(ring) })),
    set: (row, loop, conditions) => {
      const ring = rings.find((r) => r.n === row.id);
      if (ring === undefined) return;
      reshapeRing(ring, loop);
      ring.play.conditions.clear();
      for (const [mark, condition] of conditions) ring.play.conditions.set(mark, condition);
      showAll();
    },
    holds: (target) => "entity" in target && wordOf(target.input)?.shape === "span",
    colour: (target) => stemLabel(target).colour,
    closed: () => {
      container.hidden = false;
      showAll();
    },
  });
  editor.element.hidden = true;
  container.before(editor.element);
  const openEditor = (ring: Ring) => {
    if (!sheet.hidden) closeMix();
    container.hidden = true;
    editor.open(ring.n);
  };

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

  /** The grid the loops land on, if it is on. */
  const alignNow = () => {
    const tolerance = toleranceAt(hooks.period());
    // Strict, and whole bars (the owner, step 147): every hit on a line, every loop whole bars.
    return aligned ? { place: (times: readonly number[], votes: readonly boolean[]) => alignAdaptive(times, votes, tolerance, true), beat: 1, bar: BEATS_PER_BAR } : undefined;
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
  // ---- Zones: one for each thing, played by a finger ----
  interface Zone {
    thing: Thing;
    element: HTMLDivElement;
    label: HTMLElement;
    badge: HTMLElement;
    /** The loop's ring, its handle: shown while it loops. */
    ringButton: HTMLButtonElement;
    mix: HTMLButtonElement;
    undo: HTMLButtonElement;
    ring?: Ring;
    /** Fingers (or a key) down on it now, by owner, each with its pending hold. */
    readonly presses: Map<string, number | undefined>;
    /** After its loop was let go: how to bring it back, for a while. */
    undoing?: { run: () => void; timer: number };
  }
  const zones = new Map<string, Zone>();
  /** The zone each target is played on: a shape's entity, or a sound and its slices. */
  let zoneByEntity = new Map<string, string>();
  const zoneOf = (target: Target): string | undefined => {
    if ("entity" in target) return zoneByEntity.get(target.entity);
    const sound = /^sound:([^#]*)/.exec(target.source)?.[1];
    return sound === undefined ? undefined : zones.has(`sound:${sound}`) ? `sound:${sound}` : undefined;
  };
  /** A press on a zone, under `owner`: a sound starts; a shape is tapped, then held after HOLD_FOR. */
  const pressZone = (zone: Zone, owner: string) => {
    if (zone.presses.has(owner)) return;
    // Roll or Echo armed: a tap puts it on this zone, or takes it off, and plays nothing.
    if (arming !== undefined) {
      toggleOn(arming, zone.thing.key);
      return;
    }
    const thing = zone.thing;
    touchedWhileHeld(zone);
    zone.element.classList.add("live");
    if ("sound" in thing) {
      acts.apply({ target: { source: soundSource(thing.sound) }, down: true, owner: "pad" });
      zone.presses.set(owner, undefined);
      return;
    }
    const { tap, hold } = hooks.touch;
    for (const entity of thing.entities) acts.hand.set(entity, tap, owner, true, 1);
    zone.presses.set(owner, window.setTimeout(() => {
      if (!zone.presses.has(owner)) return;
      zone.presses.set(owner, undefined);
      for (const entity of thing.entities) {
        acts.hand.set(entity, tap, owner, false);
        acts.hand.set(entity, hold, owner, true, 1);
      }
    }, HOLD_FOR));
  };
  const liftZone = (zone: Zone, owner: string) => {
    if (!zone.presses.has(owner)) return;
    window.clearTimeout(zone.presses.get(owner));
    zone.presses.delete(owner);
    if (zone.presses.size === 0) zone.element.classList.remove("live");
    const thing = zone.thing;
    // A sound plays out, as a pad's does. On a zone kept rolling, it rolls only while the finger is down (unless Roll is held).
    if ("sound" in thing) {
      if (kept.roll.has(thing.key) && !rollHeld.on && zone.presses.size === 0) endRepeat(fx, { source: soundSource(thing.sound) }, "pad");
      return;
    }
    const { tap, hold } = hooks.touch;
    for (const entity of thing.entities) {
      acts.hand.set(entity, tap, owner, false);
      acts.hand.set(entity, hold, owner, false);
    }
  };
  const makeZone = (thing: Thing): Zone => {
    const element = el("div", "pad-zone");
    element.tabIndex = 0;
    element.setAttribute("role", "button");
    const label = el("span", "zone-name");
    const badge = el("span", "zone-badge");
    badge.hidden = true;
    const ringButton = el("button", "zone-ring");
    ringButton.hidden = true;
    const mix = el("button", "zone-mix", "⋯");
    mix.hidden = true;
    const undo = el("button", "zone-undo", "↶ Undo");
    undo.hidden = true;
    element.append(label, badge, ringButton, mix, undo);
    const zone: Zone = { thing, element, label, badge, ringButton, mix, undo, presses: new Map() };
    // A finger anywhere on it but its buttons plays it, as the finger comes down.
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || (event.target as Element).closest("button") !== null) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      pressZone(zone, `pad ${event.pointerId}`);
    });
    const lift = (event: PointerEvent) => liftZone(zone, `pad ${event.pointerId}`);
    element.addEventListener("pointerup", lift);
    element.addEventListener("pointercancel", lift);
    element.addEventListener("lostpointercapture", lift);
    element.addEventListener("contextmenu", (event) => event.preventDefault());
    // Enter or Space: pressed while the key is down.
    element.addEventListener("keydown", (event) => {
      if (event.target !== element || (event.key !== "Enter" && event.key !== " ") || event.repeat) return;
      event.preventDefault();
      pressZone(zone, "pad key");
    });
    element.addEventListener("keyup", (event) => {
      if (event.key === "Enter" || event.key === " ") liftZone(zone, "pad key");
    });
    mix.addEventListener("click", () => {
      if (zone.ring !== undefined) openOn(zone.ring);
    });
    undo.addEventListener("click", () => zone.undoing?.run());
    bendGestures(zone);
    return zone;
  };
  /** The zones as the things are now: made, kept or taken away, in order. */
  let thingsLook = "";
  const showZones = () => {
    const things = hooks.things();
    const look = things.map((t) => `${t.key}\u0000${t.name}\u0000${"sound" in t ? t.sound : t.entities.length}`).join("\u0001");
    if (look === thingsLook) return;
    thingsLook = look;
    const wanted = new Set(things.map((t) => t.key));
    for (const [key, zone] of zones) {
      if (wanted.has(key)) continue;
      for (const owner of [...zone.presses.keys()]) liftZone(zone, owner);
      if (zone.ring !== undefined) removeRing(zone.ring);
      zone.element.remove();
      zones.delete(key);
    }
    zoneByEntity = new Map();
    for (const thing of things) {
      const zone = zones.get(thing.key) ?? makeZone(thing);
      zone.thing = thing;
      zones.set(thing.key, zone);
      zone.label.innerHTML = "";
      zone.label.append(thing.name, el("small", "", "sound" in thing ? "sound" : "tap or hold"));
      if ("entities" in thing) for (const entity of thing.entities) zoneByEntity.set(entity, thing.key);
      zonesBox.append(zone.element);
    }
    // Two across, three for many: as large as they can be.
    zonesBox.dataset.count = String(things.length);
    container.style.setProperty("--zone-columns", String(things.length > 6 ? 3 : things.length <= 1 ? 1 : 2));
    emptyPad.hidden = things.length > 0;
  };

  // ---- Rings: each zone's loop ----
  const addRing = (playing: LoopPlay, zone: Zone) => {
    if (zone.ring !== undefined) removeRing(zone.ring);
    // A loop made on a zone that rolls rolls too, once it is placed (below).
    if (kept.roll.has(zone.thing.key)) queueMicrotask(applyRoll);
    clearUndo(zone);
    const svg = ringSvg();
    svg.setAttribute("class", "ring-marks");
    const trail = document.createElementNS(SVG, "path");
    trail.setAttribute("stroke", "#ffffff40");
    trail.setAttribute("stroke-width", "3");
    trail.setAttribute("fill", "none");
    const head = playhead();
    zone.ringButton.replaceChildren(svg);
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
    const ring: Ring = { play: playing, zone: zone.thing.key, name: zone.thing.name, svg, head, trail, card, cardSvg, cardHead, cardInfo, cardMute, n: count };
    zone.ring = ring;
    drawRing(ring);
    rings.push(ring);
    zone.element.classList.add("born");
    window.setTimeout(() => zone.element.classList.remove("born"), 600);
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
    showAll();
    return ring;
  };
  /** Mix, opened on a loop. */
  const openOn = (ring: Ring) => {
    choose(ring);
    openMix("loops");
  };

  // ---- ● Loop: what is played while it is held is caught; let go, each zone loops ----
  let catching: (Catch & { zones: Set<string> }) | undefined;
  acts.listen((act) => {
    if (catching === undefined) return;
    catchAct(catching, act, now());
    const zone = act.down ? zoneOf(act.target) : undefined;
    if (zone !== undefined && catching.acts.at(-1)?.act === act) catching.zones.add(zone);
  });
  const startCatching = () => {
    // The clock may have rested with the page: it carries on from here.
    if (rings.length === 0 && !busy(fx)) wallAt = seconds();
    catching = { ...startCatch(now()), zones: new Set() };
    showAll();
  };
  /**
   * The first loop sets the tempo (as Ableton's Capture does): with nothing
   * else looping and the grid on, the beat follows the presses' own pulse, so
   * the loop's length lands on whole beats, with no gap at the end and no
   * overlap, and then on whole bars. What was caught is re-timed to the new beat, and the clock moved
   * so its first press is on a bar's 1.
   */
  const followTempo = (c: Catch, at: number): number => {
    const pulse = pulseOf(c);
    const first = c.acts.find((it) => it.act.down);
    if (!aligned || rings.length > 0 || pulse === undefined || first === undefined) return at;
    const old = hooks.period();
    const found = periodFor(pulse, old);
    // Close enough: the tempo stays, but the beat still moves onto the first press.
    const next = Math.abs(found / old - 1) < 0.02 ? old : found;
    // Onto a bar line (step 150), so its first hit is the bar's 1, as loops are whole bars.
    const shift = ontoBar(at - (at - first.at) / (next / old), BEATS_PER_BAR);
    retime(c, at, next / old, shift);
    beats = at + shift;
    wallAt = seconds();
    if (next !== old) hooks.setPeriod(next);
    return at + shift;
  };
  /** Let go of ● Loop: each zone played loops on its own, from now. */
  const stopCatching = () => {
    const c = catching;
    if (c === undefined) return;
    catching = undefined;
    const at = followTempo(c, now());
    for (const [key, loop] of caught(c, at, zoneOf, alignNow())) {
      const zone = zones.get(key);
      if (zone !== undefined) addRing(play(loop, ++count, at), zone);
    }
    showAll();
  };

  // ---- Modifiers: held, they act on the zones played meanwhile; tapped, they stay on ----
  interface Held {
    on: boolean;
    latched: boolean;
    /** The zones played while it is on: none, it acts on everything. */
    readonly zones: Set<string>;
    pointer?: number;
    downAt: number;
  }
  const held = (): Held => ({ on: false, latched: false, zones: new Set(), downAt: 0 });
  const loopHeld = held();
  const rollHeld = held();
  const echoHeld = held();
  /** A zone played while a modifier is on joins what it acts on. */
  const touchedWhileHeld = (zone: Zone) => {
    const key = zone.thing.key;
    if (rollHeld.on && !rollHeld.zones.has(key)) {
      rollHeld.zones.add(key);
      applyRoll();
    }
    if (echoHeld.on && !echoHeld.zones.has(key)) {
      echoHeld.zones.add(key);
      applyEcho();
    }
  };
  /**
   * Roll and Echo kept on single zones (the owner's request, step 151): a tap
   * on Roll or Echo arms it, and each zone tapped then has it until tapped
   * again while armed, as an insert on one channel of a desk.
   */
  const kept: Record<"roll" | "echo", Set<string>> = { roll: new Set(), echo: new Set() };
  let arming: "roll" | "echo" | undefined;
  /**
   * What an effect acts on: everything, while it is held with no zone played;
   * else the zones played while it is held and those it is kept on. None: it is off.
   */
  const scope = (h: Held, on: Set<string>): Set<string> | "all" | undefined => {
    if (h.on && h.zones.size === 0) return "all";
    const zones = new Set([...(h.on ? h.zones : []), ...on]);
    return zones.size === 0 ? undefined : zones;
  };
  const only = (zones: Set<string> | "all") => (zones === "all" ? undefined : (target: Target) => zones.has(zoneOf(target) ?? ""));
  const applyRoll = () => {
    rollOff();
    const zones = scope(rollHeld, kept.roll);
    if (zones === undefined) return;
    fx.rollOnly = only(zones);
    rollOn(zones === "all" ? playing() : playing().filter((ring) => zones.has(ring.zone)));
  };
  const applyEcho = () => {
    const zones = scope(echoHeld, kept.echo);
    fx.echo = zones !== undefined;
    fx.echoOnly = zones === undefined ? undefined : only(zones);
    showAll();
  };
  const apply = (kind: "roll" | "echo") => (kind === "roll" ? applyRoll() : applyEcho());
  /** Put an effect on a zone, or take it off. */
  const toggleOn = (kind: "roll" | "echo", key: string) => {
    if (kept[kind].has(key)) kept[kind].delete(key);
    else kept[kind].add(key);
    apply(kind);
    showAll();
  };
  /** Arm an effect, so zones tapped take it or lose it; or stop. */
  const arm = (kind: "roll" | "echo" | undefined) => {
    arming = kind;
    showAll();
  };
  /** `button` as a modifier: down, it is on; let go soon with nothing played, it stays on until tapped again. */
  const modifier = (button: HTMLButtonElement, h: Held, start: () => void, stop: () => void, kind?: "roll" | "echo") => {
    const end = () => {
      h.on = false;
      h.latched = false;
      h.zones.clear();
      stop();
      showAll();
    };
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || h.pointer !== undefined) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      if (h.latched) {
        // Tapped again: off.
        end();
        return;
      }
      // Armed, tapped again: done choosing zones.
      if (kind !== undefined && arming === kind) {
        arm(undefined);
        return;
      }
      h.pointer = event.pointerId;
      h.downAt = performance.now();
      h.on = true;
      h.zones.clear();
      start();
      showAll();
    });
    const up = (event: PointerEvent) => {
      if (event.pointerId !== h.pointer) return;
      h.pointer = undefined;
      // A quick tap with nothing played: it stays on.
      if (event.type === "pointerup" && performance.now() - h.downAt < LATCH_WITHIN && h.zones.size === 0 && (h !== loopHeld || catching?.zones.size === 0)) {
        // Roll and Echo arm: the zones tapped next take them. ● Loop keeps catching.
        if (kind !== undefined) {
          end();
          arm(kind);
          return;
        }
        h.latched = true;
        showAll();
        return;
      }
      end();
    };
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    // A key's Enter or Space arrives as a click with no pointer: on, then off.
    button.addEventListener("click", (event) => {
      if (event.detail !== 0) return;
      if (kind !== undefined) return arm(arming === kind ? undefined : kind);
      if (h.on) end();
      else {
        h.on = true;
        h.latched = true;
        h.zones.clear();
        start();
        showAll();
      }
    });
    return end;
  };
  const endLoop = modifier(loopMod, loopHeld, startCatching, stopCatching);
  const endRoll = modifier(rollMod, rollHeld, applyRoll, applyRoll, "roll");
  const endEcho = modifier(echoMod, echoHeld, applyEcho, applyEcho, "echo");
  // The hint while armed: what a tap does, All, and Done.
  allButton.addEventListener("click", () => {
    if (arming === undefined) return;
    const kind = arming;
    const keys = [...zones.keys()];
    const every = keys.every((key) => kept[kind].has(key));
    kept[kind].clear();
    if (!every) for (const key of keys) kept[kind].add(key);
    apply(kind);
    showAll();
  });
  doneButton.addEventListener("click", () => arm(undefined));
  mixButton.addEventListener("click", () => {
    choose(undefined);
    openMix();
  });

  // ---- A ring dragged: across for speed, up and down for strength, off its zone to let it go ----
  function bendGestures(zone: Zone) {
    const button = zone.ringButton;
    let bend: { id: number; x: number; y: number; rate: number; gain: number; dragged: boolean; leaving: boolean } | undefined;
    button.addEventListener("pointerdown", (event) => {
      const ring = zone.ring;
      if (event.button !== 0 || bend !== undefined || ring === undefined || ring.echoing) return;
      event.preventDefault();
      event.stopPropagation();
      button.setPointerCapture(event.pointerId);
      const id = event.pointerId;
      bend = { id, x: event.clientX, y: event.clientY, rate: ring.play.rate, gain: ring.play.gain, dragged: false, leaving: false };
      // Held still: the loop editor opens, and lifting does nothing more.
      window.setTimeout(() => {
        if (bend === undefined || bend.id !== id || bend.dragged || zone.ring !== ring || !alive(ring) || ring.echoing) return;
        bend = undefined;
        if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
        openEditor(ring);
      }, LONG_PRESS);
    });
    button.addEventListener("pointermove", (event) => {
      const ring = zone.ring;
      if (bend === undefined || event.pointerId !== bend.id || ring === undefined) return;
      const dx = event.clientX - bend.x;
      const dy = event.clientY - bend.y;
      if (!bend.dragged && Math.hypot(dx, dy) < DRAG_FROM) return;
      bend.dragged = true;
      zone.element.classList.add("bending");
      bend.leaving = event.clientY > zone.element.getBoundingClientRect().bottom + LET_GO_BELOW;
      zone.element.classList.toggle("leaving", bend.leaving);
      const from = Math.max(0, RATES.indexOf(bend.rate as (typeof RATES)[number]));
      ring.play.rate = RATES[Math.min(RATES.length - 1, Math.max(0, from + Math.round(dx / SPEED_STEP)))]!;
      if (!bend.leaving) ring.play.gain = Math.min(1, Math.max(SOFTEST, bend.gain - dy / STRENGTH_SPAN));
      showAll();
    });
    const up = (event: PointerEvent) => {
      const ring = zone.ring;
      const b = bend;
      if (b === undefined || event.pointerId !== b.id) return;
      bend = undefined;
      zone.element.classList.remove("bending", "leaving");
      if (ring === undefined || !alive(ring)) return;
      if (!b.dragged) {
        if (event.type === "pointerup") setMuted(ring, !ring.play.muted);
        return;
      }
      if (b.leaving) {
        ring.play.rate = b.rate;
        ring.play.gain = b.gain;
        letGoRing(ring);
        return;
      }
      // Back to its own speed: in step with the clock again.
      if (ring.play.rate === 1 && b.rate !== 1) reshapeRing(ring, ring.play.loop);
      showAll();
    };
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    // Keys: Enter mutes; arrows bend; Delete lets it go.
    button.addEventListener("keydown", (event) => {
      const ring = zone.ring;
      if (ring === undefined || ring.echoing) return;
      const step = RATES.indexOf(ring.play.rate as (typeof RATES)[number]);
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") ring.play.rate = RATES[Math.min(RATES.length - 1, Math.max(0, step + (event.key === "ArrowRight" ? 1 : -1)))]!;
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") ring.play.gain = Math.min(1, Math.max(SOFTEST, ring.play.gain + (event.key === "ArrowUp" ? 0.1 : -0.1)));
      else if (event.key === "Delete" || event.key === "Backspace") letGoRing(ring);
      else return;
      event.preventDefault();
      if (ring.play.rate === 1 && step !== RATES.indexOf(1)) reshapeRing(ring, ring.play.loop);
      showAll();
    });
    button.addEventListener("click", (event) => {
      if (event.detail === 0 && zone.ring !== undefined && !zone.ring.echoing) setMuted(zone.ring, !zone.ring.play.muted);
    });
  }
  const clearUndo = (zone: Zone) => {
    if (zone.undoing !== undefined) window.clearTimeout(zone.undoing.timer);
    zone.undoing = undefined;
    zone.undo.hidden = true;
  };
  /** Let a ring's loop go: it echoes out, and its zone offers Undo for a while. */
  const letGoRing = (ring: Ring) => {
    const zone = zones.get(ring.zone);
    const before = { loop: rolled.get(ring) ?? ring.play.loop, decay: ring.play.decay, rate: ring.play.rate, gain: ring.play.gain, conditions: new Map(ring.play.conditions), silenced: new Set(ring.play.silenced) };
    echoOutRing(ring);
    if (zone === undefined) return;
    clearUndo(zone);
    zone.undo.hidden = false;
    zone.undo.setAttribute("aria-label", `${zone.thing.name}'s loop echoed out: undo to bring it back`);
    zone.undoing = {
      run: () => {
        clearUndo(zone);
        if (zone.ring !== undefined && zone.ring.echoing) removeRing(zone.ring);
        const again = play(before.loop, ++count, now());
        setDecay(again, before.decay);
        again.rate = before.rate;
        again.gain = before.gain;
        for (const [mark, condition] of before.conditions) again.conditions.set(mark, condition);
        for (const key of before.silenced) again.silenced.add(key);
        addRing(again, zone);
      },
      timer: window.setTimeout(() => clearUndo(zone), UNDO_FOR * 1000),
    };
    showAll();
  };
  /** A ring's marks and length, drawn again when what it plays changes; its playhead stays on top. */
  const drawRing = (ring: Ring) => {
    const { loop } = ring.play;
    const marks = ringMarks(loop.acts, loop.length, false, loop.grids);
    ring.svg.innerHTML = marks;
    ring.svg.append(ring.trail, ring.head);
    ring.cardSvg.innerHTML = marks;
    ring.cardSvg.append(ring.cardHead);
  };
  /** Take a ring away: what it holds is let go, and its zone plays on its own. */
  const removeRing = (ring: Ring) => {
    for (const act of letGo(ring.play)) acts.apply(act);
    const zone = zones.get(ring.zone);
    if (zone?.ring === ring) {
      zone.ring = undefined;
      zone.ringButton.replaceChildren();
    }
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
    zones.get(ring.zone)?.element.classList.add("echoing");
    ring.card.classList.add("echoing");
    if (chosen === ring) choose(undefined);
    if (!pending(fx, ring.play.owner)) removeRing(ring);
  }
  echoOutButton.addEventListener("click", () => {
    if (chosen !== undefined) echoOutRing(chosen);
  });
  remove.addEventListener("click", () => {
    if (chosen !== undefined) removeRing(chosen);
  });
  editButton.addEventListener("click", () => {
    if (chosen !== undefined && !chosen.echoing) openEditor(chosen);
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
    trigsBack.textContent = `‹ ${ring.name}`;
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

  // ---- Effects (web/sources/fx.ts): they hear every act, the person's and
  // the loops', and give theirs back on the shared clock. ----
  const fx = createFx();
  /** How late each of the effects' last acts was done, in milliseconds. */
  const late: number[] = [];
  acts.listen((act) => hear(fx, act, now()));
  acts.gate((act) => passes(fx, act));
  /** Rings rolling, with the loop each rolled from, to slip back to. */
  const rolled = new Map<Ring, Loop>();
  const rollOn = (among: readonly Ring[] = targets()) => {
    for (const act of setRoll(fx, ROLL)) acts.apply(act);
    for (const ring of among) {
      if (rolled.has(ring)) continue;
      rolled.set(ring, ring.play.loop);
      reshapeRing(ring, rollOf(ring.play, ROLL, now()));
    }
    showAll();
  };
  const rollOff = () => {
    fx.rollOnly = undefined;
    for (const act of setRoll(fx, undefined)) acts.apply(act);
    for (const [ring, loop] of rolled) if (alive(ring)) reshapeRing(ring, loop);
    rolled.clear();
    showAll();
  };
  momentary(rollFx, () => {
    if (fx.roll === undefined) {
      rollOn(targets());
      return rollOff;
    }
    rollOff();
    return rollOn;
  });
  momentary(echoFx, () => {
    const was = fx.echo;
    fx.echo = !was;
    fx.echoOnly = undefined;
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
  const show = () => {
    // The things are read only in Play, where the pad shows: in Edit a scene of thousands of copies is not walked each frame.
    if (document.body.dataset.mode === "play") showZones();
    for (const zone of zones.values()) {
      const ring = zone.ring;
      const key = zone.thing.key;
      zone.element.classList.toggle("rec", catching?.zones.has(key) === true);
      zone.element.classList.toggle("looping", ring !== undefined && !ring.echoing);
      zone.element.classList.toggle("muted", ring?.play.muted === true);
      zone.element.classList.toggle("rolling", rollHeld.on && (rollHeld.zones.size === 0 ? ring !== undefined : rollHeld.zones.has(key)));
      zone.element.classList.toggle("echoed", echoHeld.on && (echoHeld.zones.size === 0 ? ring !== undefined : echoHeld.zones.has(key)));
      // Kept on it: a mark each, and while armed, whether a tap takes it off or puts it on.
      zone.element.classList.toggle("kept-roll", kept.roll.has(key));
      zone.element.classList.toggle("kept-echo", kept.echo.has(key));
      zone.element.classList.toggle("arming", arming !== undefined);
      const marks = `${kept.roll.has(key) ? "⟳" : ""}${kept.echo.has(key) ? "◌" : ""}`;
      if (zone.element.dataset.fx !== marks) {
        zone.element.dataset.fx = marks;
        zone.element.setAttribute("aria-label", `${zone.thing.name}${kept.roll.has(key) ? ", rolling" : ""}${kept.echo.has(key) ? ", echoing" : ""}`);
      }
      zone.ringButton.hidden = ring === undefined;
      zone.mix.hidden = ring === undefined || ring.echoing === true;
      zone.mix.setAttribute("aria-label", `Mix on ${zone.thing.name}'s loop: halve, double, fade, trigs, stems`);
      if (ring === undefined) {
        zone.badge.hidden = !(catching?.zones.has(key) ?? false);
        zone.badge.textContent = "● caught";
        zone.element.setAttribute("aria-label", `${zone.thing.name}: press to play${"sound" in zone.thing ? "" : ", hold to hold"}`);
        continue;
      }
      const { position, loop, muted, decay, rate, gain } = ring.play;
      const level = levelOf(ring.play);
      zone.element.style.setProperty("--level", level.toFixed(3));
      zone.element.style.setProperty("--gain", gain.toFixed(3));
      // The badge says how it plays: its length, then what is bent.
      const bent = [rate !== 1 ? `×${+rate.toFixed(2)}` : "", gain < 0.995 ? `${Math.round(gain * 100)}%` : ""].filter(Boolean).join(" · ");
      const state = ring.echoing ? "echoing out" : muted ? "muted" : catching?.zones.has(key) ? "● caught" : bent || `${beatsText(loop.length)}♩`;
      zone.badge.hidden = false;
      if (zone.badge.textContent !== state) zone.badge.textContent = state;
      zone.badge.classList.toggle("bent", bent !== "" && !muted && !ring.echoing);
      const f = position / loop.length;
      const [x, y] = point(f, R);
      ring.head.setAttribute("cx", x.toFixed(2));
      ring.head.setAttribute("cy", y.toFixed(2));
      ring.trail.setAttribute("d", f > 0.01 ? arc(Math.max(0, f - 0.15), f, R) : "");
      zone.ringButton.setAttribute("aria-label", `${zone.thing.name}'s loop, ${beatsText(loop.length)} beats, speed ×${+rate.toFixed(2)}, at ${Math.round(gain * 100)}%${muted ? ", muted" : ""}${decay > 0 ? `, fading, at ${Math.round(level * 100)}%` : ""}: tap to ${muted ? "unmute" : "mute"}, hold still to edit it, drag across for speed, up and down for strength, down off the zone to let it go`);
      zone.element.setAttribute("aria-label", `${zone.thing.name}, looping: press to play over it`);
      if (sheet.hidden) continue;
      ring.cardHead.setAttribute("cx", x.toFixed(2));
      ring.cardHead.setAttribute("cy", y.toFixed(2));
      const what = stemsOf(loop).map((t) => stemLabel(t).text.slice(2)).join(", ");
      const cardState = ring.echoing ? "echoing out" : [decay > 0 ? `fading ${fadeOf(ring).name}` : "", rate !== 1 ? `speed ×${+rate.toFixed(2)}` : "", gain < 0.995 ? `${Math.round(gain * 100)}%` : ""].filter(Boolean).join(" · ");
      const info = `${ring.name} · ${beatsText(loop.length)}♩|${what}${cardState ? ` · ${cardState}` : ""}`;
      if (ring.cardInfo.dataset.info !== info) {
        ring.cardInfo.dataset.info = info;
        const [top, under] = info.split("|");
        ring.cardInfo.innerHTML = "";
        ring.cardInfo.append(top!, el("small", "", under));
      }
      const mute = muted ? "🔇" : "🔊";
      if (ring.cardMute.textContent !== mute) ring.cardMute.textContent = mute;
      ring.cardMute.setAttribute("aria-label", muted ? `${ring.name}'s loop is muted: tap to play it` : `Mute ${ring.name}'s loop`);
      ring.cardMute.setAttribute("aria-pressed", String(muted));
      ring.card.setAttribute("aria-label", `${ring.name}'s loop: ${chosen === ring ? "chosen, the effects act on it alone; tap to let it go" : "tap to choose it"}`);
    }
    for (const [button, h] of [[loopMod, loopHeld], [rollMod, rollHeld], [echoMod, echoHeld]] as const) {
      button.classList.toggle("held", h.on);
      button.classList.toggle("latched", h.latched);
      button.setAttribute("aria-pressed", String(h.on));
    }
    // Roll and Echo say where they are kept, and glow while armed.
    for (const [button, kind] of [[rollMod, "roll"], [echoMod, "echo"]] as const) {
      const count = [...kept[kind]].filter((key) => zones.has(key)).length;
      const small = arming === kind ? "pick" : count > 0 ? `on ${count}` : "tap/hold";
      const label = button.querySelector("small")!;
      if (label.textContent !== small) label.textContent = small;
      button.classList.toggle("arming", arming === kind);
      button.classList.toggle("kept", count > 0);
    }
    armHint.hidden = arming === undefined;
    if (arming !== undefined) {
      const text = `Tap sounds to ${arming === "roll" ? "roll" : "echo"} them; tap again to stop`;
      if (armText.textContent !== text) armText.textContent = text;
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
    mixButton.setAttribute("aria-label", `Mix: every loop, the tempo, the grid and the effects${effectsOn ? " (an effect is on)" : ""}`);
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
    grid.textContent = aligned ? "grid on" : "grid off";
    grid.classList.toggle("on", aligned);
    grid.setAttribute("aria-label", aligned ? "Loops land every hit on the grid that fits its beat (eighths, sixteenths or triplets) and last whole bars. Tap to turn off" : "Loops keep your timing: tap to land them on a grid");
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
    everyLabel.textContent = chosen === undefined ? "Every loop" : `${chosen.name} (chosen in Loops)`;
    const none = among.length === 0;
    halveFx.disabled = none || among.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 0.5) === undefined);
    doubleFx.disabled = none || among.every((ring) => resize(rolled.get(ring) ?? ring.play.loop, 2) === undefined);
    fadeFx.disabled = none;
    muteFx.disabled = none;
    fadeFx.textContent = `Fade ${fadeOf(first).name}`;
    muteFx.textContent = !none && among.every((ring) => ring.play.muted) ? "Unmute" : "Mute";
    const what = chosen === undefined ? "every loop" : `${chosen.name}'s loop`;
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
    step(dt, behind = 0) {
      const d = dt / hooks.period();
      beats += d;
      for (const ring of [...rings]) {
        for (const act of advance(ring.play, d)) acts.apply(act);
        // Faded out by its decay: it ends by itself.
        if (ring.play.faded) removeRing(ring);
      }
      for (const { act, at } of dueTimed(fx, beats)) {
        // Done now, at the end of this step, `behind` before the frame: how late, from when it was due.
        late.push(((beats - at) * hooks.period() + behind) * 1000);
        if (late.length > LATE_KEPT) late.shift();
        acts.apply(act);
      }
      for (const ring of [...rings]) if (ring.echoing && !pending(fx, ring.play.owner)) removeRing(ring);
    },
    lateness() {
      const count = late.length;
      if (count === 0) return { count, average: 0, worst: 0, spread: 0 };
      const average = late.reduce((a, b) => a + b, 0) / count;
      return { count, average, worst: Math.max(...late), spread: Math.max(...late) - Math.min(...late) };
    },
    update() {
      // Steps have caught up with this frame: the clock is read from here.
      wallAt = seconds();
      showAll();
      editor.update();
    },
    // While catching, the clock must run under what is caught. A muted loop keeps its time, so it counts too.
    active: () => rings.length > 0 || busy(fx) || catching !== undefined,
    // Leaving Play: nothing caught is kept, and nothing stays pressed or on.
    leave() {
      catching = undefined;
      endLoop();
      endRoll();
      endEcho();
      for (const zone of zones.values()) for (const owner of [...zone.presses.keys()]) liftZone(zone, owner);
      arming = undefined;
      editor.close();
      closeMix();
      showAll();
    },
    loops: () => playing().length,
    clear() {
      catching = undefined;
      endLoop();
      endRoll();
      endEcho();
      for (const zone of zones.values()) {
        for (const owner of [...zone.presses.keys()]) liftZone(zone, owner);
        clearUndo(zone);
      }
      for (const ring of [...rings]) removeRing(ring);
      // Another kit: its sounds are other zones; what was kept on the old goes.
      arming = undefined;
      kept.roll.clear();
      kept.echo.clear();
      applyRoll();
      applyEcho();
      editor.close();
      showAll();
    },
  };
}
